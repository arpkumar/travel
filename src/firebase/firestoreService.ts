import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './config';
import type { BookingRecord, TripPlanState } from '../types/travel';

function sanitizeId(raw: string, maxLen = 64): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function upsertUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampString(user.displayName || 'Thakur Guest', 80),
        email: clampString(user.email || 'guest@thakurtravels.in', 160),
        phone: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampString(user.displayName || 'Thakur Guest', 80),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToScheduleDoc(
  scheduleId: string,
  onUpdate: (data: { bookedSeats: string[]; charterBooked: boolean }) => void,
): Unsubscribe {
  const cleanId = sanitizeId(scheduleId, 64);
  const path = `schedules/${cleanId}`;
  const ref = doc(db, 'schedules', cleanId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const seats = Array.isArray(data.bookedSeats)
          ? data.bookedSeats.filter((s): s is string => typeof s === 'string')
          : [];
        onUpdate({
          bookedSeats: seats,
          charterBooked: Boolean(data.charterBooked),
        });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function persistBookingAtomic(params: {
  booking: BookingRecord;
  existingScheduleSeats: string[];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const { booking, existingScheduleSeats } = params;
  const scheduleId = sanitizeId(booking.scheduleId, 64);
  const bookingId = sanitizeId(booking.bookingId, 64);
  const isWholeBus = booking.bookingType === 'whole_bus';
  const mergedSeats = isWholeBus
    ? existingScheduleSeats.slice(0, 56)
    : Array.from(new Set([...existingScheduleSeats, ...booking.seats])).slice(0, 56);

  const scheduleRef = doc(db, 'schedules', scheduleId);
  const bookingRef = doc(db, 'bookings', bookingId);

  try {
    const existingSnap = await getDoc(scheduleRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(scheduleRef, {
        scheduleId,
        busId: sanitizeId(booking.busId, 40),
        travelDate: booking.travelDate,
        bookedSeats: mergedSeats,
        charterBooked: isWholeBus,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      const currentSeats = Array.isArray(existingSnap.data().bookedSeats)
        ? (existingSnap.data().bookedSeats as string[])
        : [];
      const unionSeats = isWholeBus
        ? currentSeats.slice(0, 56)
        : Array.from(new Set([...currentSeats, ...booking.seats])).slice(0, 56);
      batch.update(scheduleRef, {
        bookedSeats: unionSeats,
        charterBooked: isWholeBus || Boolean(existingSnap.data().charterBooked),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(bookingRef, {
      bookingId,
      pnr: booking.pnr.replace(/[^A-Z0-9-]/g, '').slice(0, 20),
      bookingType: booking.bookingType,
      ownerId: user.uid,
      scheduleId,
      busId: sanitizeId(booking.busId, 40),
      routeLabel: clampString(booking.routeLabel, 120),
      travelDate: booking.travelDate,
      boardingPoint: clampString(booking.boardingPoint, 100),
      droppingPoint: clampString(booking.droppingPoint, 100),
      occasion: clampString(booking.occasion || '', 60),
      seats: booking.seats.slice(0, 6),
      passengerName: clampString(booking.passengerName, 80),
      passengerEmail: clampString(booking.passengerEmail, 160),
      passengerPhone: clampString(booking.passengerPhone, 20),
      baseFare: booking.baseFare,
      taxes: booking.taxes,
      totalPaid: booking.totalPaid,
      paymentMethod: booking.paymentMethod,
      paymentToken: clampString(booking.paymentToken, 64),
      gatewaySignature: clampString(booking.gatewaySignature, 128),
      status: 'confirmed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

export async function cancelBookingInFirestore(bookingId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const cleanId = sanitizeId(bookingId, 64);
  const ref = doc(db, 'bookings', cleanId);
  try {
    await updateDoc(ref, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${cleanId}`);
  }
}

export function subscribeToUserBookings(
  uid: string,
  onBookings: (items: BookingRecord[]) => void,
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const records: BookingRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const createdIso =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          bookingId: String(data.bookingId || d.id),
          pnr: String(data.pnr || ''),
          bookingType: data.bookingType === 'whole_bus' ? 'whole_bus' : 'seat',
          scheduleId: String(data.scheduleId || ''),
          busId: String(data.busId || ''),
          busName: String(data.routeLabel || '').split('·')[0]?.trim() || 'Thakur Travels Bus',
          routeLabel: String(data.routeLabel || ''),
          travelDate: String(data.travelDate || ''),
          departureTime: '06:00',
          boardingPoint: String(data.boardingPoint || ''),
          droppingPoint: String(data.droppingPoint || ''),
          occasion: String(data.occasion || ''),
          seats: Array.isArray(data.seats) ? data.seats : [],
          passengerName: String(data.passengerName || ''),
          passengerEmail: String(data.passengerEmail || ''),
          passengerPhone: String(data.passengerPhone || ''),
          baseFare: Number(data.baseFare || 0),
          taxes: Number(data.taxes || 0),
          totalPaid: Number(data.totalPaid || 0),
          paymentMethod: data.paymentMethod || 'upi',
          paymentToken: String(data.paymentToken || ''),
          gatewaySignature: String(data.gatewaySignature || ''),
          maskedInstrument: 'Verified Gateway',
          status: data.status === 'cancelled' ? 'cancelled' : 'confirmed',
          createdAtIso: createdIso,
        };
      });
      onBookings(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveTripPlanInFirestore(plan: TripPlanState, totalBudget: number): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const planId = sanitizeId(plan.id, 64);
  const ref = doc(db, 'tripPlans', planId);
  try {
    const snap = await getDoc(ref);
    const payload = {
      planId,
      ownerId: user.uid,
      title: clampString(plan.title || 'Thakur Group Event Trip', 100),
      origin: clampString(plan.origin, 60),
      destination: clampString(plan.destination, 60),
      startDate: plan.startDate,
      returnDate: plan.returnDate,
      splitMode: plan.splitMode,
      totalBudget: Math.max(0, Math.min(1000000, Math.round(totalBudget))),
      travelerCount: Math.max(1, Math.min(12, plan.members.length)),
      expenseCount: Math.min(30, plan.expenses.length),
      expenses: plan.expenses.slice(0, 30).map((e) => ({
        id: e.id,
        title: clampString(e.title, 80),
        category: e.category,
        dayNumber: e.dayNumber,
        amount: Math.max(0, Math.round(e.amount)),
      })),
      members: plan.members.slice(0, 12).map((m) => ({
        id: m.id,
        name: clampString(m.name, 60),
        percentage: m.percentage,
        exactAmount: Math.max(0, Math.round(m.exactAmount)),
        computedShare: Math.max(0, Math.round(m.computedShare)),
        paidAmount: Math.max(0, Math.round(m.paidAmount)),
        paymentStatus: m.paymentStatus,
      })),
      status: plan.status,
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else if (snap.data().status !== 'settled') {
      await updateDoc(ref, {
        title: payload.title,
        origin: payload.origin,
        destination: payload.destination,
        startDate: payload.startDate,
        returnDate: payload.returnDate,
        splitMode: payload.splitMode,
        totalBudget: payload.totalBudget,
        travelerCount: payload.travelerCount,
        expenseCount: payload.expenseCount,
        expenses: payload.expenses,
        members: payload.members,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tripPlans/${planId}`);
  }
}

export function subscribeToUserTripPlans(
  uid: string,
  onPlans: (plans: TripPlanState[]) => void,
): Unsubscribe {
  const path = 'tripPlans';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(15));
  return onSnapshot(
    q,
    (snap) => {
      const plans: TripPlanState[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.planId || d.id),
          title: String(data.title || 'Saved Trip'),
          origin: String(data.origin || 'Bihiya Chaurasta'),
          destination: String(data.destination || 'Nauranga'),
          startDate: String(data.startDate || ''),
          returnDate: String(data.returnDate || ''),
          splitMode: data.splitMode || 'equal',
          expenses: Array.isArray(data.expenses) ? data.expenses : [],
          members: Array.isArray(data.members) ? data.members : [],
          status: data.status === 'settled' ? 'settled' : 'planning',
        };
      });
      onPlans(plans);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
