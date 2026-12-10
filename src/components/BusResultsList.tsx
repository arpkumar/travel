import { useState } from 'react';
import {
  ArrowRight,
  Ban,
  CalendarCheck,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import type { BusService, CharterStatusEntry, RouteDirection } from '../types/travel';
import {
  CABIN_INTERIOR_IMAGE,
  ROUTE_CORRIDOR_IMAGE_1,
  ROUTE_CORRIDOR_IMAGE_2,
  ROUTE_DESTINATION,
  ROUTE_ORIGIN,
} from '../data/routes';
import { buildCharterKey, buildScheduleId, formatInr } from '../utils/travelRules';

interface BusResultsListProps {
  buses: BusService[];
  travelDate: string;
  direction: RouteDirection;
  charterMap: Record<string, CharterStatusEntry>;
  liveBookedMap: Record<string, string[]>;
  liveHeldMap: Record<string, string[]>;
  streamConnected: boolean;
  onDirectionChange: (dir: RouteDirection) => void;
  onSelectBusSeats: (bus: BusService) => void;
  onBookWholeBus: (bus: BusService) => void;
  onOpenFreeDates: () => void;
}

type StatusFilter = 'all' | 'running' | 'booked';

export function BusResultsList({
  buses,
  travelDate,
  direction,
  charterMap,
  liveBookedMap,
  liveHeldMap,
  streamConnected,
  onDirectionChange,
  onSelectBusSeats,
  onBookWholeBus,
  onOpenFreeDates,
}: BusResultsListProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const fromCity = direction === 'up' ? ROUTE_ORIGIN : ROUTE_DESTINATION;
  const toCity = direction === 'up' ? ROUTE_DESTINATION : ROUTE_ORIGIN;

  const runningCount = buses.filter((b) => !charterMap[buildCharterKey(b.id, travelDate)]).length;
  const bookedCount = buses.length - runningCount;

  const filtered = buses.filter((bus) => {
    const isBooked = Boolean(charterMap[buildCharterKey(bus.id, travelDate)]);
    if (statusFilter === 'running') return !isBooked;
    if (statusFilter === 'booked') return isBooked;
    return true;
  });

  const filterOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: `All ${buses.length} Buses` },
    { value: 'running', label: `Running on Route (${runningCount})` },
    { value: 'booked', label: `Booked for Event (${bookedCount})` },
  ];

  return (
    <section id="results" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Header + Direction Toggle + Status Filter Bar */}
      <div className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
              Thakur Travels 3-Bus Fleet for <span className="font-mono tabular-nums">{travelDate}</span>
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {runningCount} running {fromCity} → {toCity}
              <span className="mx-2" aria-hidden="true">·</span>
              {bookedCount} whole-bus booked
              <span className="mx-2" aria-hidden="true">·</span>
              {streamConnected ? 'Real-time seat & charter sync active' : 'Synchronizing live status'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 max-w-full shrink-0">
            <div
              role="group"
              aria-label="Route direction"
              className="inline-flex items-center p-1 bg-slate-200/75 rounded-lg max-w-full overflow-x-auto"
            >
              <button
                type="button"
                onClick={() => onDirectionChange('up')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  direction === 'up' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Up: Bihiya Chaurasta → Nauranga
              </button>
              <button
                type="button"
                onClick={() => onDirectionChange('down')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  direction === 'down' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Down: Nauranga → Bihiya Chaurasta
              </button>
            </div>

            <div
              role="group"
              aria-label="Filter fleet by availability"
              className="inline-flex items-center p-1 bg-slate-200/75 rounded-lg max-w-full overflow-x-auto"
            >
              {filterOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === opt.value
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3-Bus Live Fleet Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h3 className="font-display text-lg font-bold text-slate-900">
            No buses match this status filter on {travelDate}
          </h3>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Show All 3 Buses
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((bus) => {
            const charterKey = buildCharterKey(bus.id, travelDate);
            const charterEntry = charterMap[charterKey];
            const isChartered = Boolean(charterEntry);

            const scheduleId = buildScheduleId(bus.id, travelDate, direction);
            const booked = liveBookedMap[scheduleId] ?? [];
            const held = liveHeldMap[scheduleId] ?? [];
            const availableCount = isChartered ? 0 : Math.max(0, bus.totalSeats - booked.length);
            const occupancyPct = isChartered ? 100 : Math.round((booked.length / bus.totalSeats) * 100);
            const departures = direction === 'up' ? bus.upDepartures : bus.downDepartures;

            return (
              <article
                key={bus.id}
                data-testid={`bus-card-${bus.id}`}
                data-chartered={isChartered ? 'true' : 'false'}
                className={`rounded-xl border p-5 sm:p-6 transition-colors ${
                  isChartered
                    ? 'bg-slate-50 border-rose-200'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  {/* Column 1: Bus Identity & Fleet Tier */}
                  <div className="lg:col-span-5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">{bus.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">{bus.tierLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span className="font-mono tabular-nums">{bus.rating}</span>
                        <span>({bus.reviewCount})</span>
                      </span>
                    </div>

                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                      {bus.name}
                    </h3>

                    {isChartered ? (
                      <p className="text-sm font-semibold text-rose-700 inline-flex items-center gap-1.5">
                        <Ban className="w-4 h-4 shrink-0" />
                        <span>Bus Booked for {travelDate} · Not Running on Route</span>
                      </p>
                    ) : (
                      <p className="text-sm text-slate-600 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>
                          {fromCity} to {toCity} (Up-Down Daily Service)
                        </span>
                      </p>
                    )}

                    <p className="text-xs text-slate-500 pt-1">
                      {bus.amenities.join(' · ')}
                    </p>
                  </div>

                  {/* Column 2: Timetable & Real-Time Occupancy OR Booked Off-Route Notice */}
                  <div className="lg:col-span-4 space-y-3">
                    {isChartered ? (
                      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                          Bus Booked for {travelDate}
                        </p>
                        <p className="text-sm font-semibold text-slate-950">
                          Reserved for {charterEntry.occasion}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          This bus is chartered for private whole-bus use and will not operate on the{' '}
                          {ROUTE_ORIGIN} ⇄ {ROUTE_DESTINATION} route on this date.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {direction === 'up' ? 'Up' : 'Down'} Trips ({bus.duration})
                            </span>
                            <span>{fromCity} → {toCity}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-sm font-bold text-slate-950">
                            {departures.map((dep, idx) => (
                              <span key={dep} className="inline-flex items-center gap-2">
                                {idx > 0 && <span className="text-slate-300 font-normal">·</span>}
                                <span>{dep}</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Real-Time Seat Availability Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={`font-semibold inline-flex items-center gap-1.5 ${
                                availableCount <= 8 ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span className="font-mono tabular-nums">{availableCount}</span> of {bus.totalSeats} seats open live
                            </span>
                            <span className="text-slate-500 font-mono tabular-nums">
                              {held.length > 0 ? `${held.length} in checkout` : `${occupancyPct}% filled`}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                availableCount <= 8 ? 'bg-amber-600' : 'bg-emerald-600'
                              }`}
                              style={{ width: `${occupancyPct}%` }}
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Column 3: Pricing & Actions */}
                  <div className="lg:col-span-3 lg:border-l lg:border-slate-200/80 lg:pl-6 flex flex-col items-stretch sm:items-end justify-between gap-3">
                    {isChartered ? (
                      <div className="w-full space-y-2.5 lg:text-right">
                        <div>
                          <p className="text-sm font-bold text-rose-700">Off Route Today</p>
                          <p className="text-xs text-slate-500">
                            Whole-bus rate: {formatInr(bus.charterPricePerDay)} / day
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled
                          className="w-full py-2.5 px-4 rounded-lg bg-slate-200 text-slate-500 text-xs font-semibold cursor-not-allowed"
                        >
                          Bus Booked for {travelDate}
                        </button>
                        <button
                          type="button"
                          onClick={onOpenFreeDates}
                          className="w-full py-2 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Check Other Free Dates
                        </button>
                      </div>
                    ) : (
                      <div className="w-full space-y-2.5 lg:text-right">
                        <div className="flex items-baseline justify-between lg:justify-end gap-4">
                          <div className="text-left lg:text-right">
                            <p className="text-xs text-slate-500">Route Seat</p>
                            <p className="text-lg font-bold font-mono tabular-nums text-slate-950">
                              {formatInr(bus.regularSeatFare)}
                              <span className="text-xs font-sans font-normal text-slate-500"> / seat</span>
                            </p>
                          </div>
                          <div className="text-right pl-3 border-l border-slate-200">
                            <p className="text-xs text-amber-800 font-medium">Whole Bus (1 Day)</p>
                            <p className="text-lg font-bold font-mono tabular-nums text-slate-950">
                              {formatInr(bus.charterPricePerDay)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectBusSeats(bus)}
                            aria-label={`Select route seats on ${bus.name}`}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-950 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Select Route Seats
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onBookWholeBus(bus)}
                            aria-label={`Book whole bus ${bus.name} for ${formatInr(bus.charterPricePerDay)} on ${travelDate}`}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <CalendarCheck className="w-3.5 h-3.5" />
                            Book Whole Bus ({formatInr(bus.charterPricePerDay)})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Editorial Fleet & Charter Overview */}
      <div className="pt-8 border-t border-slate-200 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-950 tracking-tight">
              Our 3-Bus Fleet &amp; Whole-Bus Charter Standards
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Operated directly by Thakur Travels across Bihiya Chaurasta ⇄ Nauranga and reserved for weddings, baraat, and family functions.
            </p>
          </div>
          <div className="text-xs text-slate-600 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Transparent flat daily rates · Live availability ledger
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
              <img
                src={CABIN_INTERIOR_IMAGE}
                alt="Thakur Travels 52-seater largest bus interior for weddings and group functions"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-amber-800">01. Largest Bus · ₹10,000 / Day</p>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Thakur Maharaja 52-Seater (TT-01)
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Built for wedding baraats and large family gatherings with 52 push-back seats, luggage carrier, and onboard music &amp; announcement system.
                </p>
              </div>
              <p className="text-xs text-slate-500 pt-3 border-t border-slate-100">
                Runs Bihiya Chaurasta ⇄ Nauranga on all unbooked dates
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={ROUTE_CORRIDOR_IMAGE_1}
                  alt="Thakur Travels 32-seater standard bus for personal functions and daily route"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1">
                  <p className="text-xs text-amber-800 font-medium">02. Standard Coaches · ₹6,000 / Day Each</p>
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    Samrat (TT-02) &amp; Gaurav (TT-03)
                  </h3>
                  <p className="text-sm text-slate-600">
                    Two agile 32-seater buses ideal for family functions, village pickups, pilgrimages, and everyday commuter trips.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenFreeDates}
                  className="text-left text-sm font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Inspect free charter dates
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={ROUTE_CORRIDOR_IMAGE_2}
                  alt="Regional highway connecting Bihiya Chaurasta and Nauranga"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">03. Regular Corridor · Up-Down Service</p>
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    Bihiya Chaurasta ⇄ Nauranga
                  </h3>
                  <p className="text-sm text-slate-600">
                    Multiple Up and Down departures every day via Shahpur Road Crossing and Bhojpur Bazar whenever buses are free.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDirectionChange(direction === 'up' ? 'down' : 'up')}
                  className="text-left text-sm font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Switch to {direction === 'up' ? 'Down (Nauranga → Bihiya)' : 'Up (Bihiya → Nauranga)'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
