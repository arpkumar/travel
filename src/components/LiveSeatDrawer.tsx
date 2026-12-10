import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Lock,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { BusService, RouteDirection, SeatFareBreakdown } from '../types/travel';
import { generateBusSeatLayout, ROUTE_DESTINATION, ROUTE_ORIGIN } from '../data/routes';
import { calculateSeatFareBreakdown, formatInr } from '../utils/travelRules';

interface LiveSeatDrawerProps {
  bus: BusService | null;
  travelDate: string;
  direction: RouteDirection;
  bookedSeats: string[];
  heldSeats: string[];
  onClose: () => void;
  onProceedCheckout: (payload: {
    bus: BusService;
    travelDate: string;
    direction: RouteDirection;
    departureTime: string;
    selectedSeats: string[];
    boardingPoint: string;
    droppingPoint: string;
    fare: SeatFareBreakdown;
  }) => void;
  onSwitchToWholeBus: (bus: BusService) => void;
  onAddToTripPlanner: (payload: {
    bus: BusService;
    travelDate: string;
    selectedSeats: string[];
    fare: SeatFareBreakdown;
  }) => void;
}

export function LiveSeatDrawer({
  bus,
  travelDate,
  direction,
  bookedSeats,
  heldSeats,
  onClose,
  onProceedCheckout,
  onSwitchToWholeBus,
  onAddToTripPlanner,
}: LiveSeatDrawerProps) {
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [departureTime, setDepartureTime] = useState('');
  const [boardingPoint, setBoardingPoint] = useState('');
  const [droppingPoint, setDroppingPoint] = useState('');
  const [seatWarning, setSeatWarning] = useState<string | null>(null);

  const stops = useMemo(() => {
    if (!bus) return [];
    return direction === 'up' ? bus.upStops : bus.downStops;
  }, [bus, direction]);

  const departures = useMemo(() => {
    if (!bus) return [];
    return direction === 'up' ? bus.upDepartures : bus.downDepartures;
  }, [bus, direction]);

  useEffect(() => {
    if (!bus) return;
    setSelectedSeats([]);
    setDepartureTime(departures[0] || '06:00');
    setBoardingPoint(stops[0]?.location || ROUTE_ORIGIN);
    setDroppingPoint(stops[stops.length - 1]?.location || ROUTE_DESTINATION);
    setSeatWarning(null);
  }, [bus, travelDate, direction, departures, stops]);

  useEffect(() => {
    if (!bus) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bus, onClose]);

  useEffect(() => {
    if (!bus || selectedSeats.length === 0) return;
    const conflict = selectedSeats.filter((s) => bookedSeats.includes(s));
    if (conflict.length > 0) {
      setSelectedSeats((prev) => prev.filter((s) => !bookedSeats.includes(s)));
      setSeatWarning(`Live update: Seat ${conflict.join(', ')} was just reserved by another passenger.`);
    }
  }, [bookedSeats, bus, selectedSeats]);

  const layout = useMemo(() => (bus ? generateBusSeatLayout(bus.totalSeats) : []), [bus]);
  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const heldSet = useMemo(() => new Set(heldSeats), [heldSeats]);

  const fare = useMemo(() => {
    if (!bus) return calculateSeatFareBreakdown([]);
    return calculateSeatFareBreakdown(selectedSeats.map(() => bus.regularSeatFare));
  }, [bus, selectedSeats]);

  if (!bus) return null;

  const fromLabel = direction === 'up' ? ROUTE_ORIGIN : ROUTE_DESTINATION;
  const toLabel = direction === 'up' ? ROUTE_DESTINATION : ROUTE_ORIGIN;
  const rows = Array.from({ length: Math.ceil(bus.totalSeats / 4) }, (_, idx) => idx);
  const openCount = Math.max(0, bus.totalSeats - bookedSeats.length);

  const toggleSeat = (code: string) => {
    setSeatWarning(null);
    if (bookedSet.has(code)) return;
    if (heldSet.has(code) && !selectedSeats.includes(code)) {
      setSeatWarning(`Seat ${code} is currently held in another customer's checkout.`);
      return;
    }
    setSelectedSeats((prev) => {
      if (prev.includes(code)) {
        return prev.filter((s) => s !== code);
      }
      if (prev.length >= 6) {
        setSeatWarning('Maximum 6 seats per regular ticket. Need the entire bus? Book Whole Bus below.');
        return prev;
      }
      return [...prev, code];
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seat-drawer-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <p className="text-xs text-slate-500">
              {bus.code} · {bus.tierLabel} · <span className="font-mono tabular-nums">{travelDate}</span>
            </p>
            <h2 id="seat-drawer-title" className="font-display text-xl font-bold text-slate-950">
              {bus.name} ({fromLabel} → {toLabel})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close seat selection"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Interactive 2+2 Bus Seat Grid */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  Live availability: <span className="font-mono tabular-nums">{openCount}</span> of {bus.totalSeats} seats open
                </span>
                <span>Select up to 6 seats · {formatInr(bus.regularSeatFare)}/seat</span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 py-2 border-y border-slate-100">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded border border-slate-300 bg-white inline-block" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-amber-600 text-white text-[10px] flex items-center justify-center">✓</span>
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-slate-200 border border-slate-300 text-slate-500 text-[10px] flex items-center justify-center">×</span>
                  Booked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded border border-rose-300 bg-white inline-block" />
                  Ladies Front
                </span>
              </div>

              {seatWarning && (
                <div role="alert" className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs font-medium text-amber-900">
                  {seatWarning}
                </div>
              )}

              <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    2+2 Coach Cabin ({bus.totalSeats} Seats)
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">Front · Driver</span>
                </div>

                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {rows.map((rowIdx) => {
                    const rowSeats = layout.filter((s) => s.row === rowIdx);
                    const c0 = rowSeats.find((s) => s.col === 0);
                    const c1 = rowSeats.find((s) => s.col === 1);
                    const c3 = rowSeats.find((s) => s.col === 3);
                    const c4 = rowSeats.find((s) => s.col === 4);

                    const renderBtn = (seat: typeof c0) => {
                      if (!seat) return null;
                      const isBooked = bookedSet.has(seat.code);
                      const isSelected = selectedSeats.includes(seat.code);
                      const isHeld = !isSelected && heldSet.has(seat.code);

                      return (
                        <button
                          key={seat.code}
                          type="button"
                          disabled={isBooked}
                          onClick={() => toggleSeat(seat.code)}
                          aria-pressed={isSelected}
                          aria-label={`Seat ${seat.code}, ${
                            isBooked
                              ? 'booked'
                              : isHeld
                                ? 'held in checkout'
                                : isSelected
                                  ? 'selected'
                                  : `available, ${formatInr(bus.regularSeatFare)}`
                          }`}
                          className={`relative w-full h-12 rounded-lg border text-xs font-mono font-semibold flex flex-col items-center justify-center transition-colors ${
                            isBooked
                              ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed'
                              : isSelected
                                ? 'bg-amber-600 border-amber-700 text-white cursor-pointer'
                                : isHeld
                                  ? 'bg-slate-100 border-dashed border-slate-400 text-slate-500 cursor-pointer'
                                  : seat.ladiesPreferred
                                    ? 'bg-white border-rose-300 text-slate-900 hover:border-amber-600 cursor-pointer'
                                    : 'bg-white border-slate-300 text-slate-900 hover:border-amber-600 hover:bg-amber-50/40 cursor-pointer'
                          }`}
                        >
                          <span className="leading-none">{seat.code}</span>
                          <span className="text-[10px] mt-1 font-sans font-medium leading-none">
                            {isBooked ? (
                              '× Sold'
                            ) : isSelected ? (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" /> Pick
                              </span>
                            ) : isHeld ? (
                              'Held'
                            ) : (
                              formatInr(bus.regularSeatFare)
                            )}
                          </span>
                        </button>
                      );
                    };

                    return (
                      <div key={rowIdx} className="grid grid-cols-9 gap-2 items-center">
                        <div className="col-span-2">{renderBtn(c0)}</div>
                        <div className="col-span-2">{renderBtn(c1)}</div>
                        <div className="col-span-1 text-center text-[10px] text-slate-400 select-none">
                          {rowIdx === 2 ? 'Aisle' : ''}
                        </div>
                        <div className="col-span-2">{renderBtn(c3)}</div>
                        <div className="col-span-2">{renderBtn(c4)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Trip Timing, Stops & Fare Summary */}
            <div className="lg:col-span-5 space-y-5">
              {/* Whole-Bus Charter Callout */}
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-amber-950">Need the whole bus for a wedding or function?</p>
                  <p className="text-xs text-amber-900">
                    Reserve all {bus.totalSeats} seats on {travelDate} for {formatInr(bus.charterPricePerDay)}/day.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSwitchToWholeBus(bus)}
                  className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Whole Bus
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="departure-slot-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    {direction === 'up' ? 'Up' : 'Down'} Trip Departure ({fromLabel})
                  </label>
                  <select
                    id="departure-slot-select"
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  >
                    {departures.map((time) => (
                      <option key={time} value={time}>
                        {time} · {fromLabel} → {toLabel} ({bus.duration})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="boarding-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Boarding Stop
                  </label>
                  <select
                    id="boarding-select"
                    value={boardingPoint}
                    onChange={(e) => setBoardingPoint(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  >
                    {stops.slice(0, -1).map((pt) => (
                      <option key={pt.location} value={pt.location}>
                        {pt.location}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="dropping-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Dropping Stop
                  </label>
                  <select
                    id="dropping-select"
                    value={droppingPoint}
                    onChange={(e) => setDroppingPoint(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  >
                    {stops.slice(1).map((pt) => (
                      <option key={pt.location} value={pt.location}>
                        {pt.location}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fare Summary Panel */}
              <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Selected Seats</span>
                  <span className="font-mono font-bold text-slate-950">
                    {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None selected'}
                  </span>
                </div>

                <div className="space-y-1.5 text-sm border-t border-slate-200 pt-3">
                  <div className="flex justify-between text-slate-600">
                    <span>Route Seat Fare ({fare.seatCount})</span>
                    <span className="font-mono tabular-nums">{formatInr(fare.baseFare)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST (5%)</span>
                    <span className="font-mono tabular-nums">{formatInr(fare.taxes)}</span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between border-t border-slate-300 pt-3">
                  <span className="text-sm font-bold text-slate-950">Total Payable</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                    {formatInr(fare.totalPayable)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={selectedSeats.length === 0}
                  onClick={() =>
                    onProceedCheckout({
                      bus,
                      travelDate,
                      direction,
                      departureTime,
                      selectedSeats,
                      boardingPoint,
                      droppingPoint,
                      fare,
                    })
                  }
                  className="w-full py-3 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Lock className="w-4 h-4" />
                  Proceed to Secure Payment ({formatInr(fare.totalPayable)})
                </button>

                <button
                  type="button"
                  disabled={selectedSeats.length === 0}
                  onClick={() =>
                    onAddToTripPlanner({
                      bus,
                      travelDate,
                      selectedSeats,
                      fare,
                    })
                  }
                  className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Wallet className="w-4 h-4" />
                  Add Seats to Trip Budget Splitter
                </button>

                <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Seats lock for 5 minutes once you enter the security gateway.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
