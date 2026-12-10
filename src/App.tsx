import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  getSeedBookedSeats,
  getSeedCharterMap,
  ROUTE_DESTINATION,
  ROUTE_ORIGIN,
  THAKUR_FLEET,
} from './data/routes';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase/config';
import {
  cancelBookingInFirestore,
  persistBookingAtomic,
  saveTripPlanInFirestore,
  subscribeToScheduleDoc,
  subscribeToUserBookings,
  subscribeToUserTripPlans,
  upsertUserProfile,
} from './firebase/firestoreService';
import type {
  BookingRecord,
  BusService,
  CharterStatusEntry,
  RouteDirection,
  SeatFareBreakdown,
  TripPlanState,
} from './types/travel';
import {
  addDaysIso,
  buildCharterKey,
  buildScheduleId,
  getFreeDateCalendar,
  getTodayIso,
} from './utils/travelRules';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNav, type ActiveTab } from './components/TopNav';
import { HeroBooking } from './components/HeroBooking';
import { BusResultsList } from './components/BusResultsList';
import { FreeDayGuideView } from './components/FreeDayGuideView';
import { LiveSeatDrawer } from './components/LiveSeatDrawer';
import { WholeBusCharterModal } from './components/WholeBusCharterModal';
import { TripPlannerSplit } from './components/TripPlannerSplit';
import { PaymentGatewayModal, type CheckoutIntent } from './components/PaymentGatewayModal';
import { MyTicketsView } from './components/MyTicketsView';

function createInitialTripPlan(startDate: string): TripPlanState {
  const returnDate = addDaysIso(startDate, 1);
  return {
    id: 'plan_thakur_wedding',
    title: 'Wedding Baraat Whole-Bus Charter',
    origin: ROUTE_ORIGIN,
    destination: ROUTE_DESTINATION,
    startDate,
    returnDate,
    splitMode: 'equal',
    status: 'planning',
    expenses: [
      {
        id: 'exp_bus_charter_seed',
        title: 'Thakur Maharaja 52-Seater (Whole Bus · 1 Day)',
        category: 'Bus Charter',
        dayNumber: 1,
        amount: 10000,
        isLinkedBusFare: true,
      },
      {
        id: 'exp_decor_seed',
        title: 'Bus Flower Garland & Baraat Banner',
        category: 'Decoration & Event',
        dayNumber: 1,
        amount: 1500,
      },
      {
        id: 'exp_snacks_seed',
        title: 'Water Bottles & Baraat Refreshments',
        category: 'Meals',
        dayNumber: 1,
        amount: 2500,
      },
    ],
    members: [
      {
        id: 'mem_1',
        name: 'Rajesh Thakur',
        percentage: 33.4,
        exactAmount: 4667,
        computedShare: 4667,
        paidAmount: 0,
        paymentStatus: 'pending',
      },
      {
        id: 'mem_2',
        name: 'Sunil Singh',
        percentage: 33.3,
        exactAmount: 4667,
        computedShare: 4667,
        paidAmount: 0,
        paymentStatus: 'pending',
      },
      {
        id: 'mem_3',
        name: 'Vikram Rai',
        percentage: 33.3,
        exactAmount: 4666,
        computedShare: 4666,
        paidAmount: 0,
        paymentStatus: 'pending',
      },
    ],
  };
}

function ThakurTravelsApp() {
  const todayIso = useMemo(() => getTodayIso(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('book');
  const [direction, setDirection] = useState<RouteDirection>('up');
  const [travelDate, setTravelDate] = useState<string>(todayIso);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Real-time Whole-Bus Charter Ledger (busId_YYYY-MM-DD -> CharterStatusEntry)
  const [charterMap, setCharterMap] = useState<Record<string, CharterStatusEntry>>(() =>
    getSeedCharterMap(todayIso),
  );

  // Real-time Route Seat Occupancy (busId_YYYY-MM-DD_direction -> booked/held seats)
  const [liveBookedMap, setLiveBookedMap] = useState<Record<string, string[]>>({});
  const [liveHeldMap, setLiveHeldMap] = useState<Record<string, string[]>>({});
  const [streamConnected, setStreamConnected] = useState(false);

  // Interactive modals & workflows
  const [selectedBusForSeats, setSelectedBusForSeats] = useState<BusService | null>(null);
  const [selectedBusForCharter, setSelectedBusForCharter] = useState<{
    bus: BusService;
    date: string;
  } | null>(null);
  const [checkoutIntent, setCheckoutIntent] = useState<CheckoutIntent | null>(null);

  // Customer bookings & trip plan state
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [tripPlan, setTripPlan] = useState<TripPlanState>(() => createInitialTripPlan(todayIso));
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const calendarDays = useMemo(
    () => getFreeDateCalendar(todayIso, THAKUR_FLEET, charterMap, 14),
    [todayIso, charterMap],
  );

  // Scroll to top cleanly when switching primary tabs
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  // Boot Firestore connectivity check & Auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        upsertUserProfile(u).catch(() => {});
      }
    });
    return unsub;
  }, []);

  // Subscribe to Firestore user bookings & trip plans when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubBookings = subscribeToUserBookings(user.uid, (cloudBookings) => {
      setBookings((prev) => {
        const map = new Map<string, BookingRecord>();
        for (const b of prev) map.set(b.bookingId, b);
        for (const b of cloudBookings) map.set(b.bookingId, b);
        return Array.from(map.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      });
    });
    const unsubPlans = subscribeToUserTripPlans(user.uid, (plans) => {
      if (plans.length > 0) {
        setTripPlan(plans[0]);
      }
    });
    return () => {
      unsubBookings();
      unsubPlans();
    };
  }, [authReady, user]);

  // Fetch initial whole-bus charter bookings from server
  useEffect(() => {
    fetch('/api/charters')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.charters && typeof data.charters === 'object') {
          setCharterMap(data.charters as Record<string, CharterStatusEntry>);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch live seat & charter occupancy for the selected date & direction
  const fetchDateOccupancy = useCallback(async (dateIso: string, dir: RouteDirection) => {
    const initialBooked: Record<string, string[]> = {};
    for (const bus of THAKUR_FLEET) {
      const sid = buildScheduleId(bus.id, dateIso, dir);
      initialBooked[sid] = getSeedBookedSeats(bus.id, dateIso, dir);
    }
    setLiveBookedMap((prev) => ({ ...initialBooked, ...prev }));

    try {
      const responses = await Promise.all(
        THAKUR_FLEET.map((bus) =>
          fetch(`/api/schedules/${bus.id}/${dateIso}/seats?direction=${dir}`).then((r) =>
            r.ok ? r.json() : null,
          ),
        ),
      );
      setLiveBookedMap((prev) => {
        const next = { ...prev };
        for (const item of responses) {
          if (item && item.scheduleId && Array.isArray(item.bookedSeats)) {
            next[item.scheduleId] = item.bookedSeats;
          }
        }
        return next;
      });
      setLiveHeldMap((prev) => {
        const next = { ...prev };
        for (const item of responses) {
          if (item && item.scheduleId && Array.isArray(item.heldSeats)) {
            next[item.scheduleId] = item.heldSeats;
          }
        }
        return next;
      });
      setCharterMap((prev) => {
        const next = { ...prev };
        for (const item of responses) {
          if (!item || !item.busId || !item.travelDate) continue;
          const cKey = buildCharterKey(item.busId, item.travelDate);
          if (item.charterBooked && item.charterEntry) {
            next[cKey] = item.charterEntry;
          }
        }
        return next;
      });
    } catch {
      // Deterministic seed remains visible if offline
    }
  }, []);

  useEffect(() => {
    fetchDateOccupancy(travelDate, direction);
  }, [travelDate, direction, fetchDateOccupancy]);

  // Live Server-Sent Events (SSE) subscription for real-time seats + whole-bus charter updates
  useEffect(() => {
    const es = new EventSource('/api/seats/stream');
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'connected') {
          setStreamConnected(true);
        } else if (msg.type === 'seat_update' && typeof msg.scheduleId === 'string') {
          if (Array.isArray(msg.bookedSeats)) {
            setLiveBookedMap((prev) => ({ ...prev, [msg.scheduleId]: msg.bookedSeats }));
          }
          if (Array.isArray(msg.heldSeats)) {
            setLiveHeldMap((prev) => ({ ...prev, [msg.scheduleId]: msg.heldSeats }));
          }
        } else if (
          msg.type === 'charter_update' &&
          typeof msg.busId === 'string' &&
          typeof msg.travelDate === 'string'
        ) {
          const cKey = buildCharterKey(msg.busId, msg.travelDate);
          setCharterMap((prev) => {
            const next = { ...prev };
            if (msg.chartered && msg.charterEntry) {
              next[cKey] = msg.charterEntry;
            } else {
              delete next[cKey];
            }
            return next;
          });
        }
      } catch {
        // Ignore keepalives
      }
    };
    es.onerror = () => setStreamConnected(false);
    return () => es.close();
  }, []);

  // Firestore real-time schedule sync when seat drawer is open & user is authenticated
  useEffect(() => {
    if (!authReady || !user || !selectedBusForSeats) return;
    const scheduleId = buildScheduleId(selectedBusForSeats.id, travelDate, direction);
    return subscribeToScheduleDoc(scheduleId, ({ bookedSeats }) => {
      setLiveBookedMap((prev) => {
        const merged = Array.from(new Set([...(prev[scheduleId] ?? []), ...bookedSeats]));
        return { ...prev, [scheduleId]: merged };
      });
    });
  }, [authReady, user, selectedBusForSeats, travelDate, direction]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      setBannerNotice('Signed in with Google. Your tickets, whole-bus bookings, and budget splits sync to Firestore.');
    } catch {
      setBannerNotice('Sign-in popup was closed. You can continue booking in real time as a guest.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setBannerNotice('Signed out cleanly.');
  };

  const handleProceedSeatCheckout = async (payload: {
    bus: BusService;
    travelDate: string;
    direction: RouteDirection;
    departureTime: string;
    selectedSeats: string[];
    boardingPoint: string;
    droppingPoint: string;
    fare: SeatFareBreakdown;
  }) => {
    try {
      const holdRes = await fetch(`/api/schedules/${payload.bus.id}/${payload.travelDate}/hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seats: payload.selectedSeats,
          direction: payload.direction,
          holderId: user?.uid || 'guest_session',
        }),
      });
      if (!holdRes.ok) {
        const err = await holdRes.json().catch(() => ({}));
        setBannerNotice(err.error || 'Selected bus or seats are no longer available.');
        setSelectedBusForSeats(null);
        return;
      }
    } catch {
      // Gateway initiation still performs authoritative conflict check
    }
    setSelectedBusForSeats(null);
    setCheckoutIntent({
      kind: 'bus_booking',
      ...payload,
    });
  };

  const handleProceedCharterCheckout = (payload: {
    bus: BusService;
    travelDate: string;
    occasion: string;
    pickupLocation: string;
    destinationNote: string;
  }) => {
    setSelectedBusForCharter(null);
    setCheckoutIntent({
      kind: 'whole_bus_charter',
      ...payload,
    });
  };

  const handleAddSeatsToPlanner = (payload: {
    bus: BusService;
    travelDate: string;
    selectedSeats: string[];
    fare: SeatFareBreakdown;
  }) => {
    const label = `${payload.bus.name} (${payload.selectedSeats.join(', ')}) · ${payload.travelDate}`;
    setTripPlan((prev) => {
      const others = prev.expenses.filter((e) => !e.isLinkedBusFare);
      return {
        ...prev,
        startDate: payload.travelDate,
        returnDate: payload.travelDate,
        expenses: [
          {
            id: `exp_bus_${Date.now()}`,
            title: label,
            category: 'Bus Tickets',
            dayNumber: 1,
            amount: payload.fare.totalPayable,
            isLinkedBusFare: true,
          },
          ...others,
        ],
      };
    });
    setSelectedBusForSeats(null);
    setActiveTab('planner');
    setBannerNotice(`Added ${payload.selectedSeats.length} route seat(s) to your Trip Budget Splitter.`);
  };

  const handleSendCharterToPlanner = (payload: {
    bus: BusService;
    travelDate: string;
    occasion: string;
    pickupLocation: string;
  }) => {
    const label = `${payload.bus.name} (Whole Bus · ${payload.occasion} · ${payload.travelDate})`;
    setTripPlan((prev) => {
      const others = prev.expenses.filter((e) => !e.isLinkedBusFare);
      return {
        ...prev,
        title: `${payload.occasion} Bus Charter`,
        startDate: payload.travelDate,
        returnDate: payload.travelDate,
        expenses: [
          {
            id: `exp_charter_${Date.now()}`,
            title: label,
            category: 'Bus Charter',
            dayNumber: 1,
            amount: payload.bus.charterPricePerDay,
            isLinkedBusFare: true,
          },
          ...others,
        ],
      };
    });
    setSelectedBusForCharter(null);
    setActiveTab('planner');
    setBannerNotice(`Added ${payload.bus.name} (₹${payload.bus.charterPricePerDay.toLocaleString('en-IN')}/day) to your Budget Splitter.`);
  };

  const handleBusBookingConfirmed = (
    booking: BookingRecord,
    updatedBookedSeats: string[],
    charterEntry?: CharterStatusEntry,
  ) => {
    setBookings((prev) => [booking, ...prev.filter((b) => b.bookingId !== booking.bookingId)]);
    if (booking.bookingType === 'whole_bus') {
      const cKey = buildCharterKey(booking.busId, booking.travelDate);
      setCharterMap((prev) => ({
        ...prev,
        [cKey]: charterEntry ?? {
          busId: booking.busId,
          travelDate: booking.travelDate,
          occasion: booking.occasion || 'Wedding / Personal Function',
          pickupLocation: booking.boardingPoint,
          bookedAtIso: booking.createdAtIso,
        },
      }));
      setTravelDate(booking.travelDate);
    } else if (updatedBookedSeats.length > 0) {
      setLiveBookedMap((prev) => ({
        ...prev,
        [booking.scheduleId]: updatedBookedSeats,
      }));
    }
    if (user && user.emailVerified) {
      persistBookingAtomic({
        booking,
        existingScheduleSeats: updatedBookedSeats,
      }).catch(() => {});
    }
  };

  const handleSplitPaymentConfirmed = (params: {
    memberId?: string;
    payAllPending?: boolean;
    amount: number;
    receiptRef: string;
    gatewaySignature: string;
  }) => {
    setTripPlan((prev) => {
      const nextMembers = prev.members.map((m) => {
        if (params.payAllPending) {
          return {
            ...m,
            paidAmount: m.computedShare || m.exactAmount,
            paymentStatus: 'paid' as const,
            receiptRef: params.receiptRef,
          };
        }
        if (params.memberId && m.id === params.memberId) {
          const nextPaid = m.paidAmount + params.amount;
          return {
            ...m,
            paidAmount: nextPaid,
            paymentStatus: 'paid' as const,
            receiptRef: params.receiptRef,
          };
        }
        return m;
      });
      const allPaid = nextMembers.every((m) => m.paymentStatus === 'paid');
      return {
        ...prev,
        members: nextMembers,
        status: allPaid ? 'settled' : 'planning',
      };
    });
    setBannerNotice(`Budget split share settled via gateway (Receipt ${params.receiptRef}).`);
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    try {
      await fetch('/api/bookings/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.bookingId,
          gatewaySignature: booking.gatewaySignature,
        }),
      });
    } catch {
      // Local state still updates
    }
    setBookings((prev) =>
      prev.map((b) => (b.bookingId === booking.bookingId ? { ...b, status: 'cancelled' } : b)),
    );

    if (booking.bookingType === 'whole_bus') {
      const cKey = buildCharterKey(booking.busId, booking.travelDate);
      setCharterMap((prev) => {
        const next = { ...prev };
        delete next[cKey];
        return next;
      });
      setBannerNotice(
        `Whole-bus charter ${booking.pnr} cancelled. ${booking.busName} is now Free on ${booking.travelDate} and restored to the ${ROUTE_ORIGIN} ⇄ ${ROUTE_DESTINATION} route.`,
      );
    } else {
      setLiveBookedMap((prev) => {
        const cur = prev[booking.scheduleId] ?? [];
        return {
          ...prev,
          [booking.scheduleId]: cur.filter((s) => !booking.seats.includes(s)),
        };
      });
      setBannerNotice(`Ticket ${booking.pnr} cancelled and seats ${booking.seats.join(', ')} returned to live inventory.`);
    }

    if (user && user.emailVerified) {
      cancelBookingInFirestore(booking.bookingId).catch(() => {});
    }
  };

  const handleSaveTripPlan = async () => {
    const total = tripPlan.expenses.reduce((s, e) => s + Math.max(0, Math.round(e.amount)), 0);
    if (user && user.emailVerified) {
      await saveTripPlanInFirestore(tripPlan, total);
      setSaveFeedback('Event & travel budget plan synced to your Firestore account.');
    } else {
      setSaveFeedback('Saved for this session. Sign in with Google to sync across devices.');
    }
    setTimeout(() => setSaveFeedback(null), 4500);
  };

  const selectedScheduleId = selectedBusForSeats
    ? buildScheduleId(selectedBusForSeats.id, travelDate, direction)
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-slate-950">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        ticketCount={bookings.filter((b) => b.status === 'confirmed').length}
      />

      {bannerNotice && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-slate-300 hover:text-white underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'book' && (
          <>
            <HeroBooking
              direction={direction}
              travelDate={travelDate}
              calendarDays={calendarDays}
              onDirectionChange={setDirection}
              onDateChange={setTravelDate}
              onSearchSubmit={() => {
                document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onOpenFreeDates={() => setActiveTab('freedates')}
              onOpenPlanner={() => setActiveTab('planner')}
            />

            <BusResultsList
              buses={THAKUR_FLEET}
              travelDate={travelDate}
              direction={direction}
              charterMap={charterMap}
              liveBookedMap={liveBookedMap}
              liveHeldMap={liveHeldMap}
              streamConnected={streamConnected}
              onDirectionChange={setDirection}
              onSelectBusSeats={setSelectedBusForSeats}
              onBookWholeBus={(bus) => setSelectedBusForCharter({ bus, date: travelDate })}
              onOpenFreeDates={() => setActiveTab('freedates')}
            />
          </>
        )}

        {activeTab === 'freedates' && (
          <FreeDayGuideView
            todayIso={todayIso}
            selectedDate={travelDate}
            buses={THAKUR_FLEET}
            charterMap={charterMap}
            onSelectDateOnRoute={(isoDate) => {
              setTravelDate(isoDate);
              setActiveTab('book');
            }}
            onBookWholeBusOnDate={(bus, isoDate) => setSelectedBusForCharter({ bus, date: isoDate })}
          />
        )}

        {activeTab === 'planner' && (
          <TripPlannerSplit
            plan={tripPlan}
            onUpdatePlan={setTripPlan}
            onPaySplitShare={(params) =>
              setCheckoutIntent({
                kind: 'budget_split',
                ...params,
              })
            }
            onSaveToCloud={handleSaveTripPlan}
            isSignedIn={Boolean(user)}
            saveFeedback={saveFeedback}
          />
        )}

        {activeTab === 'tickets' && (
          <MyTicketsView
            bookings={bookings}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onCancelBooking={handleCancelBooking}
            onStartNewBooking={() => setActiveTab('book')}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <p className="font-display text-sm font-bold text-slate-950">Thakur Travels</p>
            <p>
              {ROUTE_ORIGIN} ⇄ {ROUTE_DESTINATION} Up-Down Service · 3-Bus Fleet · Whole-Bus Wedding &amp; Event Charter
              (₹10,000 / ₹6,000)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => setActiveTab('book')} className="hover:text-slate-900 cursor-pointer">
              Route &amp; Seats
            </button>
            <button type="button" onClick={() => setActiveTab('freedates')} className="hover:text-slate-900 cursor-pointer">
              Free Dates &amp; Charter
            </button>
            <button type="button" onClick={() => setActiveTab('planner')} className="hover:text-slate-900 cursor-pointer">
              Trip Budget Split
            </button>
            <button type="button" onClick={() => setActiveTab('tickets')} className="hover:text-slate-900 cursor-pointer">
              My Tickets
            </button>
            <span>© 2026 Thakur Travels</span>
          </div>
        </div>
      </footer>

      {/* Interactive Live Seat Map Modal (Regular Up-Down Route) */}
      <LiveSeatDrawer
        bus={selectedBusForSeats}
        travelDate={travelDate}
        direction={direction}
        bookedSeats={liveBookedMap[selectedScheduleId] ?? []}
        heldSeats={liveHeldMap[selectedScheduleId] ?? []}
        onClose={() => setSelectedBusForSeats(null)}
        onProceedCheckout={handleProceedSeatCheckout}
        onSwitchToWholeBus={(bus) => {
          setSelectedBusForSeats(null);
          setSelectedBusForCharter({ bus, date: travelDate });
        }}
        onAddToTripPlanner={handleAddSeatsToPlanner}
      />

      {/* Whole-Bus Personal / Wedding Charter Modal */}
      <WholeBusCharterModal
        bus={selectedBusForCharter?.bus ?? null}
        travelDate={selectedBusForCharter?.date ?? travelDate}
        onClose={() => setSelectedBusForCharter(null)}
        onProceedCharterCheckout={handleProceedCharterCheckout}
        onSendCharterToPlanner={handleSendCharterToPlanner}
      />

      {/* Secure Payment Gateway Modal */}
      <PaymentGatewayModal
        intent={checkoutIntent}
        defaultName={user?.displayName || ''}
        defaultEmail={user?.email || ''}
        onClose={(didConfirm) => {
          const wasBooking =
            checkoutIntent?.kind === 'bus_booking' || checkoutIntent?.kind === 'whole_bus_charter';
          setCheckoutIntent(null);
          if (didConfirm && wasBooking) {
            setActiveTab('tickets');
          }
        }}
        onBusBookingConfirmed={handleBusBookingConfirmed}
        onSplitPaymentConfirmed={handleSplitPaymentConfirmed}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThakurTravelsApp />
    </ErrorBoundary>
  );
}
