export type BusTier = 'large' | 'standard';
export type RouteDirection = 'up' | 'down';

export interface BusService {
  id: string;
  code: string;
  name: string;
  tier: BusTier;
  tierLabel: string;
  totalSeats: number;
  charterPricePerDay: number; // ₹10,000 for largest bus, ₹6,000 for other two
  regularSeatFare: number; // Bihiya Chaurasta ⇄ Nauranga per-seat fare
  upDepartures: string[]; // Bihiya Chaurasta -> Nauranga
  downDepartures: string[]; // Nauranga -> Bihiya Chaurasta
  duration: string;
  rating: number;
  reviewCount: number;
  amenities: string[];
  upStops: { offsetMin: number; location: string }[];
  downStops: { offsetMin: number; location: string }[];
  routeImage?: string;
}

export interface SeatDefinition {
  code: string;
  row: number;
  col: number; // 0, 1 = left pair | 2 = aisle | 3, 4 = right pair
  ladiesPreferred?: boolean;
  windowSeat?: boolean;
}

export interface CharterStatusEntry {
  busId: string;
  travelDate: string;
  occasion: string;
  pickupLocation?: string;
  bookedAtIso: string;
}

export interface FreeDateCalendarItem {
  isoDate: string;
  dayShort: string;
  dateNum: number;
  monthShort: string;
  freeBusIds: string[];
  bookedBusIds: string[];
  freeCount: number;
  totalBuses: number;
}

export interface SeatFareBreakdown {
  seatCount: number;
  baseFare: number;
  taxes: number;
  totalPayable: number;
}

export interface CharterFareBreakdown {
  busId: string;
  busName: string;
  days: number;
  dailyRate: number;
  totalPayable: number;
}

export type SplitMode = 'equal' | 'percentage' | 'exact';

export interface TripExpense {
  id: string;
  title: string;
  category: 'Bus Charter' | 'Bus Tickets' | 'Decoration & Event' | 'Meals' | 'Local Transit';
  dayNumber: number;
  amount: number;
  notes?: string;
  isLinkedBusFare?: boolean;
}

export interface SplitMember {
  id: string;
  name: string;
  email?: string;
  percentage: number;
  exactAmount: number;
  computedShare: number;
  paidAmount: number;
  paymentStatus: 'pending' | 'paid';
  receiptRef?: string;
}

export interface TripPlanState {
  id: string;
  title: string;
  origin: string;
  destination: string;
  startDate: string;
  returnDate: string;
  splitMode: SplitMode;
  expenses: TripExpense[];
  members: SplitMember[];
  status: 'planning' | 'settled';
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface BookingRecord {
  bookingId: string;
  pnr: string;
  bookingType: 'seat' | 'whole_bus';
  scheduleId: string;
  busId: string;
  busName: string;
  routeLabel: string;
  travelDate: string;
  direction?: RouteDirection;
  departureTime: string;
  boardingPoint: string;
  droppingPoint: string;
  occasion?: string;
  seats: string[]; // seat codes for regular route, or ['WHOLE_BUS'] for full-day personal charter
  passengerName: string;
  passengerEmail: string;
  passengerPhone: string;
  baseFare: number;
  taxes: number;
  totalPaid: number;
  paymentMethod: PaymentMethod;
  paymentToken: string;
  gatewaySignature: string;
  maskedInstrument: string;
  status: 'confirmed' | 'cancelled';
  createdAtIso: string;
}

export interface GatewaySessionResponse {
  sessionId: string;
  idempotencyKey: string;
  expiresAtIso: string;
  serverCalculatedTotal: number;
  paymentToken: string;
  maskedInstrument: string;
  hmacChallengeDigest: string;
  otpChallengePreview: string;
  securityChecks: {
    tlsEnforced: boolean;
    luhnVerified: boolean;
    fareIntegrityVerified: boolean;
    availabilityVerified: boolean;
  };
}

export interface GatewayVerificationResponse {
  verified: boolean;
  pnr: string;
  bookingId: string;
  transactionId: string;
  gatewaySignature: string;
  paymentToken: string;
  maskedInstrument: string;
  verifiedAtIso: string;
  bookedSeats: string[];
  charterBooked?: boolean;
  charterEntry?: CharterStatusEntry;
}
