import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  Landmark,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  BookingRecord,
  BusService,
  CharterStatusEntry,
  GatewaySessionResponse,
  GatewayVerificationResponse,
  PaymentMethod,
  RouteDirection,
  SeatFareBreakdown,
} from '../types/travel';
import { ROUTE_DESTINATION, ROUTE_ORIGIN } from '../data/routes';
import {
  buildCharterKey,
  buildScheduleId,
  formatInr,
  validateLuhn,
  validatePassengerDetails,
  validateUpiId,
} from '../utils/travelRules';

export type CheckoutIntent =
  | {
      kind: 'bus_booking';
      bus: BusService;
      travelDate: string;
      direction: RouteDirection;
      departureTime: string;
      selectedSeats: string[];
      boardingPoint: string;
      droppingPoint: string;
      fare: SeatFareBreakdown;
    }
  | {
      kind: 'whole_bus_charter';
      bus: BusService;
      travelDate: string;
      occasion: string;
      pickupLocation: string;
      destinationNote: string;
    }
  | {
      kind: 'budget_split';
      label: string;
      amount: number;
      memberId?: string;
      payAllPending?: boolean;
    };

interface PaymentGatewayModalProps {
  intent: CheckoutIntent | null;
  defaultName: string;
  defaultEmail: string;
  onClose: (didConfirm?: boolean) => void;
  onBusBookingConfirmed: (
    booking: BookingRecord,
    updatedBookedSeats: string[],
    charterEntry?: CharterStatusEntry,
  ) => void;
  onSplitPaymentConfirmed: (params: {
    memberId?: string;
    payAllPending?: boolean;
    amount: number;
    receiptRef: string;
    gatewaySignature: string;
  }) => void;
}

export function PaymentGatewayModal({
  intent,
  defaultName,
  defaultEmail,
  onClose,
  onBusBookingConfirmed,
  onSplitPaymentConfirmed,
}: PaymentGatewayModalProps) {
  const [step, setStep] = useState<'details' | 'challenge' | 'confirmed'>('details');
  const [passengerName, setPassengerName] = useState(defaultName);
  const [passengerEmail, setPassengerEmail] = useState(defaultEmail);
  const [passengerPhone, setPassengerPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [bankName, setBankName] = useState('State Bank of India');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [session, setSession] = useState<GatewaySessionResponse | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [receipt, setReceipt] = useState<GatewayVerificationResponse | null>(null);

  const totalAmount = intent
    ? intent.kind === 'whole_bus_charter'
      ? intent.bus.charterPricePerDay
      : intent.kind === 'bus_booking'
        ? intent.fare.totalPayable
        : intent.amount
    : 0;

  useEffect(() => {
    if (!intent) return;
    setStep('details');
    setPassengerName(defaultName);
    setPassengerEmail(defaultEmail);
    setFieldErrors({});
    setGatewayError(null);
    setSession(null);
    setOtpInput('');
    setReceipt(null);
    setPaymentMethod('upi');
  }, [intent, defaultName, defaultEmail]);

  useEffect(() => {
    if (!intent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose(step === 'confirmed');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [intent, loading, onClose, step]);

  if (!intent) return null;

  const handleInitiatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setGatewayError(null);

    const passengerCheck = validatePassengerDetails({
      name: passengerName,
      email: passengerEmail,
      phone: passengerPhone,
    });
    const nextErrors: Record<string, string> = { ...passengerCheck.errors };

    if (paymentMethod === 'upi' && !validateUpiId(upiId)) {
      nextErrors.upiId = 'Enter a valid UPI ID such as name@okhdfcbank.';
    }
    if (paymentMethod === 'card') {
      if (!validateLuhn(cardNumber)) {
        nextErrors.cardNumber = 'Card number failed Luhn check. Verify the 16 digits.';
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        nextErrors.cardExpiry = 'Use MM/YY format (e.g., 08/29).';
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        nextErrors.cardCvv = 'Enter a valid 3 or 4 digit CVV.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const commonPayment = {
        paymentMethod,
        upiId: paymentMethod === 'upi' ? upiId.trim() : undefined,
        cardNumber: paymentMethod === 'card' ? cardNumber.replace(/\s+/g, '') : undefined,
        cardExpiry: paymentMethod === 'card' ? cardExpiry.trim() : undefined,
        cardCvv: paymentMethod === 'card' ? cardCvv.trim() : undefined,
        bankName: paymentMethod === 'netbanking' ? bankName : undefined,
      };

      const payload =
        intent.kind === 'whole_bus_charter'
          ? {
              kind: 'whole_bus_charter',
              busId: intent.bus.id,
              travelDate: intent.travelDate,
              occasion: intent.occasion,
              pickupLocation: intent.pickupLocation,
              ...commonPayment,
            }
          : intent.kind === 'bus_booking'
            ? {
                kind: 'bus_booking',
                busId: intent.bus.id,
                travelDate: intent.travelDate,
                direction: intent.direction,
                seats: intent.selectedSeats,
                ...commonPayment,
              }
            : {
                kind: 'budget_split',
                splitAmount: intent.amount,
                ...commonPayment,
              };

      const res = await fetch('/api/payment/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayError(data.error || 'Security gateway declined initialization.');
        return;
      }

      // Immediately discard raw card fields from React state once tokenized
      setCardNumber('');
      setCardCvv('');
      setSession(data as GatewaySessionResponse);
      setStep('challenge');
    } catch {
      setGatewayError('Unable to reach Thakur Travels Security Gateway. Check connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setGatewayError(null);

    if (!/^\d{6}$/.test(otpInput.trim())) {
      setGatewayError('Enter the exact 6-digit 3-D Secure verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/payment/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.sessionId,
          otp: otpInput.trim(),
          hmacChallengeDigest: session.hmacChallengeDigest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayError(data.error || 'Verification failed.');
        return;
      }

      const verified = data as GatewayVerificationResponse;
      setReceipt(verified);
      setStep('confirmed');

      if (intent.kind === 'whole_bus_charter') {
        const booking: BookingRecord = {
          bookingId: verified.bookingId,
          pnr: verified.pnr,
          bookingType: 'whole_bus',
          scheduleId: buildCharterKey(intent.bus.id, intent.travelDate),
          busId: intent.bus.id,
          busName: intent.bus.name,
          routeLabel: `${intent.bus.name} · Whole-Bus Charter (${intent.occasion})`,
          travelDate: intent.travelDate,
          departureTime: 'Full Day (24h)',
          boardingPoint: intent.pickupLocation,
          droppingPoint: intent.destinationNote,
          occasion: intent.occasion,
          seats: ['WHOLE_BUS'],
          passengerName: passengerName.trim(),
          passengerEmail: passengerEmail.trim(),
          passengerPhone: passengerPhone.trim(),
          baseFare: intent.bus.charterPricePerDay,
          taxes: 0,
          totalPaid: session.serverCalculatedTotal,
          paymentMethod,
          paymentToken: verified.paymentToken,
          gatewaySignature: verified.gatewaySignature,
          maskedInstrument: verified.maskedInstrument,
          status: 'confirmed',
          createdAtIso: verified.verifiedAtIso,
        };
        onBusBookingConfirmed(booking, [], verified.charterEntry);
      } else if (intent.kind === 'bus_booking') {
        const fromCity = intent.direction === 'up' ? ROUTE_ORIGIN : ROUTE_DESTINATION;
        const toCity = intent.direction === 'up' ? ROUTE_DESTINATION : ROUTE_ORIGIN;
        const booking: BookingRecord = {
          bookingId: verified.bookingId,
          pnr: verified.pnr,
          bookingType: 'seat',
          scheduleId: buildScheduleId(intent.bus.id, intent.travelDate, intent.direction),
          busId: intent.bus.id,
          busName: intent.bus.name,
          routeLabel: `${intent.bus.name} · ${fromCity} to ${toCity}`,
          travelDate: intent.travelDate,
          direction: intent.direction,
          departureTime: intent.departureTime,
          boardingPoint: intent.boardingPoint,
          droppingPoint: intent.droppingPoint,
          seats: intent.selectedSeats,
          passengerName: passengerName.trim(),
          passengerEmail: passengerEmail.trim(),
          passengerPhone: passengerPhone.trim(),
          baseFare: intent.fare.baseFare,
          taxes: intent.fare.taxes,
          totalPaid: session.serverCalculatedTotal,
          paymentMethod,
          paymentToken: verified.paymentToken,
          gatewaySignature: verified.gatewaySignature,
          maskedInstrument: verified.maskedInstrument,
          status: 'confirmed',
          createdAtIso: verified.verifiedAtIso,
        };
        onBusBookingConfirmed(booking, verified.bookedSeats);
      } else {
        onSplitPaymentConfirmed({
          memberId: intent.memberId,
          payAllPending: intent.payAllPending,
          amount: session.serverCalculatedTotal,
          receiptRef: verified.pnr,
          gatewaySignature: verified.gatewaySignature,
        });
      }
    } catch {
      setGatewayError('Network interruption during 3-D Secure handshake. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gateway-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 id="gateway-modal-title" className="font-display text-lg font-bold leading-tight">
                Thakur Travels Secure Payment Gateway
              </h2>
              <p className="text-xs text-slate-300">
                HMAC-SHA256 Signed · 3-D Secure Verification · Zero Raw Card Storage
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(step === 'confirmed')}
            aria-label="Close payment gateway"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Order Summary Header */}
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-500">
                {intent.kind === 'whole_bus_charter'
                  ? 'Whole-Bus Personal Charter (1 Full Day)'
                  : intent.kind === 'bus_booking'
                    ? 'Bihiya Chaurasta ⇄ Nauranga Route Seats'
                    : 'In-App Group Budget Split Settlement'}
              </p>
              <p className="text-sm font-bold text-slate-950">
                {intent.kind === 'whole_bus_charter'
                  ? `${intent.bus.name} · ${intent.occasion} · ${intent.travelDate}`
                  : intent.kind === 'bus_booking'
                    ? `${intent.bus.name} · Seats ${intent.selectedSeats.join(', ')} · ${intent.travelDate}`
                    : intent.label}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Verified Total</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                {formatInr(totalAmount)}
              </p>
            </div>
          </div>

          {gatewayError && (
            <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {gatewayError}
            </div>
          )}

          {/* STEP 1: Contact + Payment Instrument */}
          {step === 'details' && (
            <form onSubmit={handleInitiatePayment} noValidate className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-950">01. Booking Contact &amp; Receipt Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="gw-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      id="gw-name"
                      type="text"
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                      placeholder="e.g., Rajesh Thakur"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                    {fieldErrors.name && <p className="text-xs text-rose-700 mt-1">{fieldErrors.name}</p>}
                  </div>

                  <div>
                    <label htmlFor="gw-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      id="gw-email"
                      type="email"
                      value={passengerEmail}
                      onChange={(e) => setPassengerEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                    {fieldErrors.email && <p className="text-xs text-rose-700 mt-1">{fieldErrors.email}</p>}
                  </div>

                  <div>
                    <label htmlFor="gw-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number (for SMS OTP &amp; Dispatch Alert)
                    </label>
                    <input
                      id="gw-phone"
                      type="tel"
                      value={passengerPhone}
                      onChange={(e) => setPassengerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                    {fieldErrors.phone && <p className="text-xs text-rose-700 mt-1">{fieldErrors.phone}</p>}
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h3 className="text-sm font-bold text-slate-950">02. Payment Security Method</h3>

                <div role="group" aria-label="Payment method" className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'upi', label: 'UPI Collect', icon: Smartphone },
                      { id: 'card', label: 'Debit / Credit Card', icon: CreditCard },
                      { id: 'netbanking', label: 'NetBanking', icon: Landmark },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-slate-950 bg-slate-950 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'upi' && (
                  <div>
                    <label htmlFor="gw-upi" className="block text-xs font-semibold text-slate-700 mb-1">
                      UPI Virtual Payment Address (VPA)
                    </label>
                    <input
                      id="gw-upi"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="rajesh.thakur@okhdfcbank"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                    {fieldErrors.upiId && <p className="text-xs text-rose-700 mt-1">{fieldErrors.upiId}</p>}
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-12">
                      <label htmlFor="gw-card" className="block text-xs font-semibold text-slate-700 mb-1">
                        Card Number (Tokenized &amp; Discarded After Luhn Check)
                      </label>
                      <input
                        id="gw-card"
                        type="text"
                        inputMode="numeric"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="4242 4242 4242 4242"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                      {fieldErrors.cardNumber && (
                        <p className="text-xs text-rose-700 mt-1">{fieldErrors.cardNumber}</p>
                      )}
                    </div>
                    <div className="sm:col-span-6">
                      <label htmlFor="gw-expiry" className="block text-xs font-semibold text-slate-700 mb-1">
                        Expiry (MM/YY)
                      </label>
                      <input
                        id="gw-expiry"
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="08/29"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                      {fieldErrors.cardExpiry && (
                        <p className="text-xs text-rose-700 mt-1">{fieldErrors.cardExpiry}</p>
                      )}
                    </div>
                    <div className="sm:col-span-6">
                      <label htmlFor="gw-cvv" className="block text-xs font-semibold text-slate-700 mb-1">
                        CVV / Security Code
                      </label>
                      <input
                        id="gw-cvv"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="•••"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                      {fieldErrors.cardCvv && (
                        <p className="text-xs text-rose-700 mt-1">{fieldErrors.cardCvv}</p>
                      )}
                    </div>
                  </div>
                )}

                {paymentMethod === 'netbanking' && (
                  <div>
                    <label htmlFor="gw-bank" className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Participating Bank
                    </label>
                    <select
                      id="gw-bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                    >
                      <option value="State Bank of India">State Bank of India (SBI)</option>
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="Punjab National Bank">Punjab National Bank (PNB)</option>
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="Axis Bank">Axis Bank</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loading
                  ? 'Creating Encrypted Gateway Session…'
                  : `Continue to 3-D Secure Verification (${formatInr(totalAmount)})`}
              </button>
            </form>
          )}

          {/* STEP 2: 3-D Secure Cryptographic OTP Challenge */}
          {step === 'challenge' && session && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-950 text-white space-y-2.5">
                <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" />
                    3-D Secure Cryptographic Challenge Active
                  </span>
                  <span className="font-mono">Verified Fare: {formatInr(session.serverCalculatedTotal)}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300 font-mono">
                  <div>Token: {session.paymentToken}</div>
                  <div>Instrument: {session.maskedInstrument}</div>
                  <div className="sm:col-span-2 truncate">
                    HMAC-SHA256 Digest: {session.hmacChallengeDigest.slice(0, 32)}…
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-1">
                <p className="text-xs font-semibold text-amber-950">
                  Simulated Banking SMS / Authenticator Code (Preview Environment)
                </p>
                <p className="text-sm text-amber-900">
                  Your one-time 3-D Secure code is{' '}
                  <strong className="font-mono text-base tracking-widest bg-white px-2 py-0.5 rounded border border-amber-300">
                    {session.otpChallengePreview}
                  </strong>
                </p>
              </div>

              <div>
                <label htmlFor="gw-otp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Enter 6-Digit 3-D Secure Verification Code
                </label>
                <input
                  id="gw-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full h-12 px-4 rounded-lg border border-slate-300 text-lg font-mono tracking-[0.25em] text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="px-4 py-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading ? 'Verifying Cryptographic Signature…' : 'Verify & Confirm Payment'}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Confirmed Receipt */}
          {step === 'confirmed' && receipt && (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                  <CheckCircle2 className="w-5 h-5" />
                  {intent.kind === 'whole_bus_charter'
                    ? 'Whole Bus Booked — Taken Off Route for Selected Date'
                    : intent.kind === 'bus_booking'
                      ? 'Route Seats Confirmed — Live Occupancy Updated'
                      : 'Budget Split Share Settled via Gateway'}
                </div>
                <p className="text-xs text-emerald-900">
                  {intent.kind === 'whole_bus_charter'
                    ? `${intent.bus.name} is now locked for your ${intent.occasion} on ${intent.travelDate} and will display "Bus Booked" on the Bihiya Chaurasta ⇄ Nauranga route.`
                    : 'Transaction verified with server-signed HMAC-SHA256 digest. Your confirmation is available in My Tickets.'}
                </p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border border-slate-200 rounded-xl p-4">
                <div>
                  <dt className="text-xs text-slate-500">PNR / Receipt Reference</dt>
                  <dd className="font-mono font-bold text-slate-950 mt-0.5">{receipt.pnr}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Payment Instrument</dt>
                  <dd className="font-medium text-slate-950 mt-0.5">{receipt.maskedInstrument}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Gateway Token</dt>
                  <dd className="font-mono text-xs text-slate-700 mt-0.5">{receipt.paymentToken}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">HMAC Signature</dt>
                  <dd className="font-mono text-xs text-slate-700 mt-0.5 truncate">{receipt.gatewaySignature}</dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => onClose(true)}
                className="w-full py-3 px-4 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Done &amp; View Confirmation
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
