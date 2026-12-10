import type { BusService, CharterStatusEntry, SeatDefinition } from '../types/travel';
import { addDaysIso } from '../utils/travelRules';

export const HERO_COACH_IMAGE = '/src/assets/images/hero_thakur_coach_1796898221091.jpg';
export const CABIN_INTERIOR_IMAGE = '/src/assets/images/interior_sleeper_cabin_1796898263120.jpg';
export const ROUTE_CORRIDOR_IMAGE_1 = '/src/assets/images/route_manali_pass_1796898220546.jpg';
export const ROUTE_CORRIDOR_IMAGE_2 = '/src/assets/images/route_jaipur_highway_1796898221342.jpg';

export const ROUTE_ORIGIN = 'Bihiya Chaurasta';
export const ROUTE_DESTINATION = 'Nauranga';

export const CHARTER_OCCASIONS = [
  'Wedding / Baraat',
  'Family Function',
  'Religious Yatra / Pilgrimage',
  'School / College Outing',
  'Private Group Event',
] as const;

export const THAKUR_FLEET: BusService[] = [
  {
    id: 'tt-bus-1',
    code: 'TT-01',
    name: 'Thakur Maharaja 52-Seater',
    tier: 'large',
    tierLabel: 'Largest Bus · 52 Seats',
    totalSeats: 52,
    charterPricePerDay: 10000,
    regularSeatFare: 80,
    upDepartures: ['06:00', '10:30', '15:30'],
    downDepartures: ['08:00', '12:45', '17:45'],
    duration: '1h 15m',
    rating: 4.9,
    reviewCount: 418,
    amenities: ['52 Push-Back Seats', 'Luggage Carrier', 'Music & Mic System', 'Live GPS Tracking', 'Twin Crew'],
    upStops: [
      { offsetMin: 0, location: 'Bihiya Chaurasta Main Stand' },
      { offsetMin: 25, location: 'Shahpur Road Crossing' },
      { offsetMin: 50, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 75, location: 'Nauranga Bus Stand' },
    ],
    downStops: [
      { offsetMin: 0, location: 'Nauranga Bus Stand' },
      { offsetMin: 25, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 50, location: 'Shahpur Road Crossing' },
      { offsetMin: 75, location: 'Bihiya Chaurasta Main Stand' },
    ],
    routeImage: CABIN_INTERIOR_IMAGE,
  },
  {
    id: 'tt-bus-2',
    code: 'TT-02',
    name: 'Thakur Samrat Express',
    tier: 'standard',
    tierLabel: 'Standard Coach · 32 Seats',
    totalSeats: 32,
    charterPricePerDay: 6000,
    regularSeatFare: 60,
    upDepartures: ['07:00', '11:45', '16:45'],
    downDepartures: ['09:00', '14:00', '18:45'],
    duration: '1h 15m',
    rating: 4.8,
    reviewCount: 312,
    amenities: ['32 Comfortable Seats', 'Roof Luggage Rack', 'Live GPS Tracking', 'Phone Charging'],
    upStops: [
      { offsetMin: 0, location: 'Bihiya Chaurasta Main Stand' },
      { offsetMin: 25, location: 'Shahpur Road Crossing' },
      { offsetMin: 50, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 75, location: 'Nauranga Bus Stand' },
    ],
    downStops: [
      { offsetMin: 0, location: 'Nauranga Bus Stand' },
      { offsetMin: 25, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 50, location: 'Shahpur Road Crossing' },
      { offsetMin: 75, location: 'Bihiya Chaurasta Main Stand' },
    ],
    routeImage: ROUTE_CORRIDOR_IMAGE_1,
  },
  {
    id: 'tt-bus-3',
    code: 'TT-03',
    name: 'Thakur Gaurav Express',
    tier: 'standard',
    tierLabel: 'Standard Coach · 32 Seats',
    totalSeats: 32,
    charterPricePerDay: 6000,
    regularSeatFare: 60,
    upDepartures: ['08:15', '13:15', '18:00'],
    downDepartures: ['10:15', '15:15', '19:45'],
    duration: '1h 15m',
    rating: 4.8,
    reviewCount: 279,
    amenities: ['32 Comfortable Seats', 'Roof Luggage Rack', 'Live GPS Tracking', 'First-Aid Kit'],
    upStops: [
      { offsetMin: 0, location: 'Bihiya Chaurasta Main Stand' },
      { offsetMin: 25, location: 'Shahpur Road Crossing' },
      { offsetMin: 50, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 75, location: 'Nauranga Bus Stand' },
    ],
    downStops: [
      { offsetMin: 0, location: 'Nauranga Bus Stand' },
      { offsetMin: 25, location: 'Bhojpur Bazar Stop' },
      { offsetMin: 50, location: 'Shahpur Road Crossing' },
      { offsetMin: 75, location: 'Bihiya Chaurasta Main Stand' },
    ],
    routeImage: ROUTE_CORRIDOR_IMAGE_2,
  },
];

export const PLANNER_LOCATIONS = [
  'Bihiya Chaurasta',
  'Nauranga',
  'Ara',
  'Shahpur',
  'Buxar',
  'Patna',
  'Sasaram',
  'Varanasi',
] as const;

/**
 * Generates a clean 2+2 aisle seat layout for either the 52-seat Largest Bus (13 rows)
 * or the 32-seat Standard Buses (8 rows).
 */
export function generateBusSeatLayout(totalSeats: number): SeatDefinition[] {
  const rows = Math.ceil(totalSeats / 4);
  const seats: SeatDefinition[] = [];
  let num = 1;
  for (let row = 0; row < rows; row++) {
    const cols = [0, 1, 3, 4];
    for (const col of cols) {
      if (num > totalSeats) break;
      seats.push({
        code: `S${num}`,
        row,
        col,
        windowSeat: col === 0 || col === 4,
        ladiesPreferred: row === 0 && (col === 0 || col === 1),
      });
      num++;
    }
  }
  return seats;
}

/**
 * Deterministic initial regular-route seat bookings for Bihiya Chaurasta ⇄ Nauranga trips
 * when a bus is running on route (not chartered for a whole-day personal function).
 */
export function getSeedBookedSeats(busId: string, travelDate: string, direction: 'up' | 'down' = 'up'): string[] {
  let hash = 0;
  const seed = `${busId}_${travelDate}_${direction}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const pool = ['S1', 'S2', 'S5', 'S7', 'S9', 'S12', 'S15', 'S18', 'S21', 'S24', 'S27', 'S30'];
  const booked: string[] = [];
  for (let i = 0; i < pool.length; i++) {
    if (((hash >> (i % 12)) & 1) === 1 || i % 4 === 0) {
      booked.push(pool[i]);
    }
  }
  // Keep S3, S4, S6, S8 open initially for smooth booking
  return booked.filter((s) => !['S3', 'S4', 'S6', 'S8'].includes(s)).slice(0, 8);
}

/**
 * Seeded realistic personal/wedding whole-bus bookings so visitors immediately see both
 * "Bus Booked for [Date]" (off route) and Free Dates available to book.
 */
export function getSeedCharterMap(todayIso: string): Record<string, CharterStatusEntry> {
  const datePlus2 = addDaysIso(todayIso, 2);
  const datePlus5 = addDaysIso(todayIso, 5);
  const datePlus8 = addDaysIso(todayIso, 8);
  return {
    [`tt-bus-2_${datePlus2}`]: {
      busId: 'tt-bus-2',
      travelDate: datePlus2,
      occasion: 'Wedding / Baraat',
      pickupLocation: 'Bihiya Chaurasta Main Stand',
      bookedAtIso: `${todayIso}T08:00:00.000Z`,
    },
    [`tt-bus-1_${datePlus5}`]: {
      busId: 'tt-bus-1',
      travelDate: datePlus5,
      occasion: 'Wedding / Baraat',
      pickupLocation: 'Nauranga Bus Stand',
      bookedAtIso: `${todayIso}T09:30:00.000Z`,
    },
    [`tt-bus-3_${datePlus8}`]: {
      busId: 'tt-bus-3',
      travelDate: datePlus8,
      occasion: 'Family Function',
      pickupLocation: 'Bihiya Chaurasta Main Stand',
      bookedAtIso: `${todayIso}T10:15:00.000Z`,
    },
  };
}
