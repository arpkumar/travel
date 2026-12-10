import { useEffect, useState } from 'react';
import { CalendarCheck, Lock, ShieldCheck, Wallet, X } from 'lucide-react';
import type { BusService } from '../types/travel';
import { CHARTER_OCCASIONS, ROUTE_DESTINATION, ROUTE_ORIGIN } from '../data/routes';
import { formatInr } from '../utils/travelRules';

interface WholeBusCharterModalProps {
  bus: BusService | null;
  travelDate: string;
  onClose: () => void;
  onProceedCharterCheckout: (payload: {
    bus: BusService;
    travelDate: string;
    occasion: string;
    pickupLocation: string;
    destinationNote: string;
  }) => void;
  onSendCharterToPlanner: (payload: {
    bus: BusService;
    travelDate: string;
    occasion: string;
    pickupLocation: string;
  }) => void;
}

export function WholeBusCharterModal({
  bus,
  travelDate,
  onClose,
  onProceedCharterCheckout,
  onSendCharterToPlanner,
}: WholeBusCharterModalProps) {
  const [occasion, setOccasion] = useState<string>(CHARTER_OCCASIONS[0]);
  const [pickupLocation, setPickupLocation] = useState('Bihiya Chaurasta Main Stand');
  const [destinationNote, setDestinationNote] = useState('Wedding Venue / Event Destination');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bus) return;
    setOccasion(CHARTER_OCCASIONS[0]);
    setPickupLocation('Bihiya Chaurasta Main Stand');
    setDestinationNote('Wedding Venue / Event Destination');
    setError(null);
  }, [bus, travelDate]);

  useEffect(() => {
    if (!bus) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bus, onClose]);

  if (!bus) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pickupLocation.trim().length < 3) {
      setError('Enter a valid pickup location (at least 3 characters).');
      return;
    }
    if (destinationNote.trim().length < 3) {
      setError('Enter the event venue or destination name.');
      return;
    }
    setError(null);
    onProceedCharterCheckout({
      bus,
      travelDate,
      occasion,
      pickupLocation: pickupLocation.trim(),
      destinationNote: destinationNote.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="charter-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <p className="text-xs font-semibold text-amber-800">
              Whole-Bus Personal Charter · Free Date Available
            </p>
            <h2 id="charter-modal-title" className="font-display text-xl font-bold text-slate-950">
              Book {bus.name} ({bus.code})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close whole-bus booking modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Charter Summary */}
          <div className="p-4 rounded-xl bg-[#F7F8FA] border border-slate-200 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-500">{bus.tierLabel}</p>
              <p className="text-sm font-bold text-slate-950 inline-flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4 text-emerald-700" />
                Full-Day Date: <span className="font-mono tabular-nums">{travelDate}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">1-Day Charter Rate</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                {formatInr(bus.charterPricePerDay)}
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed">
            <strong>Route Notice:</strong> Once booked, <strong>{bus.name}</strong> will be marked as{' '}
            <strong>&ldquo;Bus Booked for {travelDate}&rdquo;</strong> and will not run on the{' '}
            {ROUTE_ORIGIN} ⇄ {ROUTE_DESTINATION} route on that date.
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="charter-occasion" className="block text-xs font-semibold text-slate-700 mb-1">
                Personal Occasion / Event Type
              </label>
              <select
                id="charter-occasion"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
              >
                {CHARTER_OCCASIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="charter-pickup" className="block text-xs font-semibold text-slate-700 mb-1">
                Pickup Address / Stand
              </label>
              <input
                id="charter-pickup"
                type="text"
                maxLength={100}
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                placeholder="e.g., Bihiya Chaurasta Main Stand"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label htmlFor="charter-venue" className="block text-xs font-semibold text-slate-700 mb-1">
                Wedding Venue / Destination
              </label>
              <input
                id="charter-venue"
                type="text"
                maxLength={100}
                value={destinationNote}
                onChange={(e) => setDestinationNote(e.target.value)}
                placeholder="e.g., Ara Marriage Hall / Village Baraat"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <div className="space-y-2.5 pt-2">
            <button
              type="submit"
              className="w-full py-3 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              Proceed to Secure Payment ({formatInr(bus.charterPricePerDay)})
            </button>

            <button
              type="button"
              onClick={() =>
                onSendCharterToPlanner({
                  bus,
                  travelDate,
                  occasion,
                  pickupLocation: pickupLocation.trim() || 'Bihiya Chaurasta Main Stand',
                })
              }
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Split {formatInr(bus.charterPricePerDay)} Charter Cost in Trip Planner
            </button>

            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              Verified server-side charter rate · Instant date lock upon 3-D Secure payment.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
