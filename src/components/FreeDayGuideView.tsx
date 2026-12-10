import { ArrowRight, Ban, CalendarCheck, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { BusService, CharterStatusEntry } from '../types/travel';
import { ROUTE_DESTINATION, ROUTE_ORIGIN } from '../data/routes';
import { buildCharterKey, formatInr, getFreeDateCalendar } from '../utils/travelRules';

interface FreeDayGuideViewProps {
  todayIso: string;
  selectedDate: string;
  buses: BusService[];
  charterMap: Record<string, CharterStatusEntry>;
  onSelectDateOnRoute: (isoDate: string) => void;
  onBookWholeBusOnDate: (bus: BusService, isoDate: string) => void;
}

export function FreeDayGuideView({
  todayIso,
  selectedDate,
  buses,
  charterMap,
  onSelectDateOnRoute,
  onBookWholeBusOnDate,
}: FreeDayGuideViewProps) {
  const days = getFreeDateCalendar(todayIso, buses, charterMap, 28);
  const activeDay = days.find((d) => d.isoDate === selectedDate) ?? days[0];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-9">
      <div className="max-w-3xl space-y-2.5">
        <p className="text-sm font-semibold text-amber-800">
          Whole-Bus Personal Charter · Free-Date Availability Ledger
        </p>
        <h1
          className="font-display font-bold text-slate-950 tracking-tight leading-tight"
          style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
        >
          Check which dates are empty to book a whole bus for weddings or functions.
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          Thakur Travels operates 3 dedicated buses. On any date without a whole-bus personal booking, a bus runs daily
          up-down trips between {ROUTE_ORIGIN} and {ROUTE_DESTINATION}. Once booked for a wedding or event, that bus
          stays off the route and displays <strong>Bus Booked</strong> for that date.
        </p>
      </div>

      {/* Exact 3-Bus Whole-Day Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {buses.map((bus, idx) => {
          const isBookedOnSelected = Boolean(charterMap[buildCharterKey(bus.id, activeDay.isoDate)]);
          const charterInfo = charterMap[buildCharterKey(bus.id, activeDay.isoDate)];
          return (
            <div
              key={bus.id}
              className={`rounded-xl border p-6 flex flex-col justify-between gap-4 ${
                isBookedOnSelected ? 'bg-slate-50 border-rose-200' : 'bg-white border-slate-200'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-600">
                    0{idx + 1}. {bus.code}
                  </span>
                  <span className="font-semibold text-amber-800">{bus.tierLabel}</span>
                </div>
                <h2 className="font-display text-xl font-bold text-slate-950">{bus.name}</h2>
                <div className="pt-1">
                  <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">
                    {formatInr(bus.charterPricePerDay)}
                  </span>
                  <span className="text-xs text-slate-500"> / 1 full day (whole bus)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pt-1">
                  {bus.tier === 'large'
                    ? 'Our largest 52-seater bus for wedding baraat, receptions, and large family groups.'
                    : 'Comfortable 32-seater bus for personal functions, family gatherings, and group travel.'}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                {isBookedOnSelected ? (
                  <>
                    <p className="text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5">
                      <Ban className="w-4 h-4 shrink-0" />
                      Bus Booked for {activeDay.isoDate} ({charterInfo?.occasion})
                    </p>
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-3 rounded-lg bg-slate-200 text-slate-500 text-xs font-semibold cursor-not-allowed"
                    >
                      Unavailable on {activeDay.isoDate}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Free on {activeDay.isoDate} · Ready to book
                    </p>
                    <button
                      type="button"
                      onClick={() => onBookWholeBusOnDate(bus, activeDay.isoDate)}
                      className="w-full py-2.5 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 hover:bg-amber-600 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Book {bus.code} on {activeDay.isoDate} ({formatInr(bus.charterPricePerDay)})
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive 28-Day 3-Bus Free-Date Calendar Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-950">
              28-Day Free-Date Availability Matrix (All 3 Buses)
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Click any free bus slot to reserve the whole bus immediately, or click a date to inspect its live route schedule.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CalendarCheck className="w-4 h-4" /> Free to Book
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
              <Ban className="w-4 h-4" /> Bus Booked (Off Route)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-700" /> Real-time sync
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {days.map((day) => {
            const isSelected = day.isoDate === selectedDate;
            return (
              <div
                key={day.isoDate}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  isSelected
                    ? 'border-slate-950 bg-slate-50/70 ring-1 ring-slate-950'
                    : day.freeCount === 0
                      ? 'border-rose-200 bg-rose-50/30'
                      : day.bookedBusIds.length > 0
                        ? 'border-amber-200 bg-amber-50/20'
                        : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={() => onSelectDateOnRoute(day.isoDate)}
                    className="text-left hover:text-amber-700 transition-colors cursor-pointer"
                  >
                    <p className="font-display text-base font-bold text-slate-950">
                      {day.dayShort}, {day.dateNum} {day.monthShort}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500">{day.isoDate}</p>
                  </button>
                  <span
                    className={`text-xs font-semibold ${
                      day.freeCount === 0
                        ? 'text-rose-700'
                        : day.bookedBusIds.length > 0
                          ? 'text-amber-800'
                          : 'text-emerald-700'
                    }`}
                  >
                    {day.freeCount === 0 ? 'All Booked' : `${day.freeCount}/3 Free`}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {buses.map((bus) => {
                    const charter = charterMap[buildCharterKey(bus.id, day.isoDate)];
                    const isBooked = Boolean(charter);
                    return isBooked ? (
                      <div
                        key={bus.id}
                        className="w-full px-2.5 py-2 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono font-semibold text-rose-900">
                          {bus.code} · {bus.totalSeats}s
                        </span>
                        <span className="font-semibold text-rose-700 truncate">Bus Booked</span>
                      </div>
                    ) : (
                      <button
                        key={bus.id}
                        type="button"
                        onClick={() => onBookWholeBusOnDate(bus, day.isoDate)}
                        aria-label={`Book whole bus ${bus.name} on ${day.isoDate} for ${formatInr(bus.charterPricePerDay)}`}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#F7F8FA] hover:bg-amber-50 border border-slate-200 hover:border-amber-400 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                      >
                        <span className="font-mono font-semibold text-slate-800">
                          {bus.code} · {bus.totalSeats}s
                        </span>
                        <span className="font-semibold text-emerald-700">
                          Free · {formatInr(bus.charterPricePerDay)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
