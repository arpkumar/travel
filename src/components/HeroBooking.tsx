import { useState } from 'react';
import { ArrowLeftRight, Calendar, CalendarCheck, Search, ShieldCheck } from 'lucide-react';
import { HERO_COACH_IMAGE, ROUTE_DESTINATION, ROUTE_ORIGIN } from '../data/routes';
import type { FreeDateCalendarItem, RouteDirection } from '../types/travel';

interface HeroBookingProps {
  direction: RouteDirection;
  travelDate: string;
  calendarDays: FreeDateCalendarItem[];
  onDirectionChange: (dir: RouteDirection) => void;
  onDateChange: (isoDate: string) => void;
  onSearchSubmit: () => void;
  onOpenFreeDates: () => void;
  onOpenPlanner: () => void;
}

export function HeroBooking({
  direction,
  travelDate,
  calendarDays,
  onDirectionChange,
  onDateChange,
  onSearchSubmit,
  onOpenFreeDates,
  onOpenPlanner,
}: HeroBookingProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const selectedDayInfo = calendarDays.find((d) => d.isoDate === travelDate);
  const fromLabel = direction === 'up' ? ROUTE_ORIGIN : ROUTE_DESTINATION;
  const toLabel = direction === 'up' ? ROUTE_DESTINATION : ROUTE_ORIGIN;

  return (
    <section id="top" className="relative">
      {/* Editorial 16:9 Hero Frame with Measured Scrim */}
      <div className="relative bg-slate-950 overflow-hidden">
        <div className="absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={HERO_COACH_IMAGE}
              alt="Thakur Travels fleet bus operating on regional highway corridor at golden hour"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-75"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/35" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
          <div className="max-w-3xl space-y-5">
            <p className="text-sm font-medium text-amber-300 tracking-wide">
              Bihiya Chaurasta ⇄ Nauranga Daily Up-Down · 3-Bus Fleet · Whole-Bus Wedding &amp; Function Charter
            </p>

            <h1
              className="font-display font-bold text-white tracking-tight leading-[1.08]"
              style={{ fontSize: 'clamp(2.2rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Daily Bihiya Chaurasta ⇄ Nauranga buses — or book a whole bus on any free date.
            </h1>

            <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
              Reserve our largest 52-seater for ₹10,000/day or either 32-seater for ₹6,000/day for weddings and
              personal functions. Whenever a bus is not chartered for a date, it runs up-down between Bihiya Chaurasta
              and Nauranga with live seat tracking.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenFreeDates}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4" />
                Check Free Dates for Whole Bus
              </button>

              <button
                type="button"
                onClick={onOpenPlanner}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white border border-white/30 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Plan Event &amp; Split Bus Budget
              </button>
            </div>
          </div>

          {/* Full-Width Route Direction & Date Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
            }}
            aria-label="Check Thakur Travels live bus status"
            className="mt-10 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-lg"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">From Stand</span>
                <div className="h-11 px-3 rounded-lg border border-slate-200 bg-[#F7F8FA] flex items-center text-sm font-semibold text-slate-950">
                  {fromLabel}
                </div>
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => onDirectionChange(direction === 'up' ? 'down' : 'up')}
                  aria-label="Switch Up and Down direction between Bihiya Chaurasta and Nauranga"
                  className="h-11 w-11 flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-3">
                <span className="block text-xs font-semibold text-slate-600 mb-1.5">To Stand</span>
                <div className="h-11 px-3 rounded-lg border border-slate-200 bg-[#F7F8FA] flex items-center text-sm font-semibold text-slate-950">
                  {toLabel}
                </div>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="search-date" className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Travel / Charter Date
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="search-date"
                    type="date"
                    value={travelDate}
                    min={calendarDays[0]?.isoDate}
                    onChange={(e) => {
                      if (e.target.value) onDateChange(e.target.value);
                    }}
                    className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-950 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  Check Fleet
                </button>
              </div>
            </div>

            {/* Quiet Proof & Live Date Summary inside Search Footer */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  HMAC-SHA256 &amp; 3-D Secure Gateway
                </span>
                <span aria-hidden="true">·</span>
                <span>Largest Bus: ₹10,000/day</span>
                <span aria-hidden="true">·</span>
                <span>Other 2 Buses: ₹6,000/day</span>
              </div>
              <div className="font-semibold text-slate-800">
                {selectedDayInfo
                  ? selectedDayInfo.freeCount === selectedDayInfo.totalBuses
                    ? `${travelDate}: All 3 buses free & running Bihiya Chaurasta ⇄ Nauranga`
                    : `${travelDate}: ${selectedDayInfo.freeCount} of 3 buses free · ${selectedDayInfo.bookedBusIds.length} bus booked off-route`
                  : `Showing live 3-bus status for ${travelDate}`}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* 14-Day Interactive Free-Date & Whole-Bus Availability Strip */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                14-Day Free Dates &amp; Whole-Bus Availability
              </h2>
              <p className="text-xs text-slate-600">
                Inspect empty dates available for full-day personal/wedding booking. Chartered buses stay off the route on booked dates.
              </p>
            </div>
            <div className="text-xs text-slate-600">
              3 buses total · Unbooked buses run Bihiya Chaurasta ⇄ Nauranga
            </div>
          </div>

          <div
            role="listbox"
            aria-label="Select travel or whole-bus charter date"
            className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-14 gap-2"
          >
            {calendarDays.map((day) => {
              const isSelected = day.isoDate === travelDate;
              const hasChartered = day.bookedBusIds.length > 0;
              const allBooked = day.freeCount === 0;
              return (
                <button
                  key={day.isoDate}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`${day.dayShort} ${day.dateNum} ${day.monthShort} — ${day.freeCount} of ${day.totalBuses} buses free`}
                  onClick={() => onDateChange(day.isoDate)}
                  className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-950 text-white border-slate-950'
                      : allBooked
                        ? 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                        : hasChartered
                          ? 'bg-amber-50 text-slate-950 border-amber-300 hover:bg-amber-100'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span className={`text-[11px] font-medium ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {day.dayShort}
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums leading-tight mt-0.5">
                    {day.dateNum} {day.monthShort}
                  </span>
                  <span
                    className={`text-[10px] font-semibold mt-1 whitespace-nowrap ${
                      isSelected
                        ? allBooked
                          ? 'text-rose-300'
                          : hasChartered
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        : allBooked
                          ? 'text-rose-700'
                          : hasChartered
                            ? 'text-amber-800'
                            : 'text-emerald-700'
                    }`}
                  >
                    {allBooked ? 'All Booked' : `${day.freeCount}/3 Free`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
