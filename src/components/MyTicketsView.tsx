import { Calendar, CheckCircle2, MapPin, ShieldCheck, Ticket, XCircle } from 'lucide-react';
import type { BookingRecord } from '../types/travel';
import { formatInr } from '../utils/travelRules';

interface MyTicketsViewProps {
  bookings: BookingRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onCancelBooking: (booking: BookingRecord) => Promise<void>;
  onStartNewBooking: () => void;
}

export function MyTicketsView({
  bookings,
  isSignedIn,
  onSignIn,
  onCancelBooking,
  onStartNewBooking,
}: MyTicketsViewProps) {
  const activeCount = bookings.filter((b) => b.status === 'confirmed').length;
  const activeCharterCount = bookings.filter(
    (b) => b.status === 'confirmed' && b.bookingType === 'whole_bus',
  ).length;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-amber-800">Thakur Travels E-Ticket &amp; Charter Vault</p>
          <h1 className="font-display text-3xl font-bold text-slate-950 tracking-tight">
            My Confirmed Tickets &amp; Whole-Bus Bookings
          </h1>
          <p className="text-sm text-slate-600">
            <span className="font-mono tabular-nums font-semibold text-slate-900">{activeCount}</span> active booking
            {activeCount === 1 ? '' : 's'}
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-amber-800">{activeCharterCount}</span> whole-bus charter
            {activeCharterCount === 1 ? '' : 's'}
          </p>
        </div>

        {!isSignedIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            Sign In with Google to Sync Bookings Across Devices
          </button>
        )}
      </div>

      {bookings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
            <Ticket className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-950">No bookings yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Book regular Bihiya Chaurasta ⇄ Nauranga up-down seats or reserve one of our 3 buses whole-bus on any empty
            date for weddings and personal functions.
          </p>
          <button
            type="button"
            onClick={onStartNewBooking}
            className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Check Live Fleet &amp; Free Dates
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isCancelled = booking.status === 'cancelled';
            const isWholeBus = booking.bookingType === 'whole_bus';
            return (
              <article
                key={booking.bookingId}
                data-testid={`ticket-card-${booking.pnr}`}
                className={`bg-white border rounded-xl p-6 space-y-4 ${
                  isCancelled ? 'border-slate-200 opacity-75' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-mono font-bold text-slate-950">PNR {booking.pnr}</span>
                      <span aria-hidden="true">·</span>
                      {isCancelled ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <XCircle className="w-3.5 h-3.5" /> Cancelled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${isWholeBus ? 'text-amber-800' : 'text-slate-700'}`}>
                        {isWholeBus ? 'Whole-Bus Personal Charter (Off Route)' : 'Bihiya Chaurasta ⇄ Nauranga Route'}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-950">{booking.routeLabel}</h2>
                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono tabular-nums">{booking.travelDate}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {isWholeBus ? 'Pickup: ' : 'Boarding: '}
                        {booking.boardingPoint}
                      </span>
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-500">Total Paid</p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                      {formatInr(booking.totalPaid)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {isWholeBus ? '1-Day Whole-Bus Rate' : `${booking.seats.length} seat(s) + GST`}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">{isWholeBus ? 'Booking Contact & Allocation' : 'Passenger & Seats'}</p>
                    <p className="font-semibold text-slate-950 mt-0.5">{booking.passengerName}</p>
                    <p className="font-mono text-slate-700 mt-0.5">
                      {isWholeBus ? `Whole Bus (${booking.occasion || 'Private Event'})` : `Seats: ${booking.seats.join(', ')}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{isWholeBus ? 'Destination / Venue' : 'Dropping Stop'}</p>
                    <p className="font-medium text-slate-900 mt-0.5">{booking.droppingPoint}</p>
                    <p className="text-slate-500 mt-0.5">{booking.passengerPhone}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                      Gateway Verification
                    </p>
                    <p className="font-medium text-slate-900 mt-0.5">{booking.maskedInstrument}</p>
                    <p className="font-mono text-[11px] text-slate-500 truncate mt-0.5">
                      Sig: {booking.gatewaySignature.slice(0, 24)}…
                    </p>
                  </div>
                </div>

                {!isCancelled && (
                  <div className="pt-3 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onCancelBooking(booking)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      {isWholeBus ? 'Cancel Charter & Restore Bus to Route' : 'Cancel Ticket & Release Seats'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
