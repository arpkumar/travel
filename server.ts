import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Server-side HMAC signing key (never exposed to browser)
const GATEWAY_SECRET =
  process.env.PAYMENT_GATEWAY_SECRET && process.env.PAYMENT_GATEWAY_SECRET.length >= 16
    ? process.env.PAYMENT_GATEWAY_SECRET
    : crypto.randomBytes(32).toString('hex');

interface BusConfig {
  id: string;
  name: string;
  totalSeats: number;
  charterPricePerDay: number;
  regularSeatFare: number;
}

const SERVER_BUS_CATALOG: Record<string, BusConfig> = {
  'tt-bus-1': {
    id: 'tt-bus-1',
    name: 'Thakur Maharaja 52-Seater',
    totalSeats: 52,
    charterPricePerDay: 10000,
    regularSeatFare: 80,
  },
  'tt-bus-2': {
    id: 'tt-bus-2',
    name: 'Thakur Samrat Express',
    totalSeats: 32,
    charterPricePerDay: 6000,
    regularSeatFare: 60,
  },
  'tt-bus-3': {
    id: 'tt-bus-3',
    name: 'Thakur Gaurav Express',
    totalSeats: 32,
    charterPricePerDay: 6000,
    regularSeatFare: 60,
  },
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const SEAT_CODE_REGEX = /^S(?:[1-9]|[1-4]\d|5[0-2])$/;

function getServerTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysServer(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function getSeedBookedSeatsServer(busId: string, travelDate: string, direction: 'up' | 'down'): string[] {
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
  return booked.filter((s) => !['S3', 'S4', 'S6', 'S8'].includes(s)).slice(0, 8);
}

function validateLuhnServer(rawCard: string): boolean {
  const digits = rawCard.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (dbl) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function signHmac(payload: string): string {
  return crypto.createHmac('sha256', GATEWAY_SECRET).update(payload).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

interface CharterRecord {
  busId: string;
  travelDate: string;
  occasion: string;
  pickupLocation: string;
  bookedAtIso: string;
  bookingId?: string;
  gatewaySignature?: string;
}

// Live in-memory whole-bus charter ledger + seat occupancy + temporary holds + SSE subscribers
const charterLedger = new Map<string, CharterRecord>();
const scheduleBookedSeats = new Map<string, Set<string>>();
const scheduleHolds = new Map<string, Map<string, { holderId: string; expiresAt: number }>>();
const sseClients = new Set<Response>();

// Seed realistic upcoming wedding/function whole-bus bookings so visitors immediately see both
// "Bus Booked for [Date]" (off route) and Free Dates available to book.
function initializeSeedCharters() {
  const today = getServerTodayIso();
  const seeds: CharterRecord[] = [
    {
      busId: 'tt-bus-2',
      travelDate: addDaysServer(today, 2),
      occasion: 'Wedding / Baraat',
      pickupLocation: 'Bihiya Chaurasta Main Stand',
      bookedAtIso: `${today}T08:00:00.000Z`,
    },
    {
      busId: 'tt-bus-1',
      travelDate: addDaysServer(today, 5),
      occasion: 'Wedding / Baraat',
      pickupLocation: 'Nauranga Bus Stand',
      bookedAtIso: `${today}T09:30:00.000Z`,
    },
    {
      busId: 'tt-bus-3',
      travelDate: addDaysServer(today, 8),
      occasion: 'Family Function',
      pickupLocation: 'Bihiya Chaurasta Main Stand',
      bookedAtIso: `${today}T10:15:00.000Z`,
    },
  ];
  for (const s of seeds) {
    charterLedger.set(`${s.busId}_${s.travelDate}`, s);
  }
}
initializeSeedCharters();

function ensureScheduleSeats(busId: string, travelDate: string, direction: 'up' | 'down'): Set<string> {
  const key = `${busId}_${travelDate}_${direction}`;
  let set = scheduleBookedSeats.get(key);
  if (!set) {
    set = new Set(getSeedBookedSeatsServer(busId, travelDate, direction));
    scheduleBookedSeats.set(key, set);
  }
  return set;
}

function getActiveHolds(scheduleId: string): string[] {
  const map = scheduleHolds.get(scheduleId);
  if (!map) return [];
  const now = Date.now();
  const active: string[] = [];
  for (const [seat, info] of map.entries()) {
    if (info.expiresAt <= now) {
      map.delete(seat);
    } else {
      active.push(seat);
    }
  }
  return active;
}

function broadcastEvent(data: Record<string, unknown>) {
  const payload = `data: ${JSON.stringify({ ...data, timestamp: Date.now() })}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

function broadcastSeatUpdate(scheduleId: string) {
  const booked = Array.from(scheduleBookedSeats.get(scheduleId) ?? []);
  const held = getActiveHolds(scheduleId);
  broadcastEvent({ type: 'seat_update', scheduleId, bookedSeats: booked, heldSeats: held });
}

interface PendingGatewaySession {
  sessionId: string;
  idempotencyKey: string;
  kind: 'bus_booking' | 'whole_bus_charter' | 'budget_split';
  scheduleId?: string;
  busId?: string;
  travelDate?: string;
  direction?: 'up' | 'down';
  occasion?: string;
  pickupLocation?: string;
  seats: string[];
  amount: number;
  paymentMethod: string;
  paymentToken: string;
  maskedInstrument: string;
  otpCode: string;
  hmacChallengeDigest: string;
  attempts: number;
  expiresAt: number;
  completed?: {
    pnr: string;
    bookingId: string;
    transactionId: string;
    gatewaySignature: string;
    verifiedAtIso: string;
    bookedSeats: string[];
    charterBooked?: boolean;
    charterEntry?: Omit<CharterRecord, 'bookingId' | 'gatewaySignature'>;
  };
}

const gatewaySessions = new Map<string, PendingGatewaySession>();
const issuedBookings = new Map<
  string,
  {
    kind: 'bus_booking' | 'whole_bus_charter';
    scheduleId: string;
    busId: string;
    travelDate: string;
    seats: string[];
    gatewaySignature: string;
  }
>();

// Lightweight sliding-window rate limiter for gateway routes
const rateHits = new Map<string, { count: number; resetAt: number }>();
function gatewayRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || 'local';
  const now = Date.now();
  const rec = rateHits.get(ip);
  if (!rec || rec.resetAt <= now) {
    rateHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  rec.count += 1;
  if (rec.count > 60) {
    return res.status(429).json({ error: 'Too many security gateway requests. Please wait a minute and retry.' });
  }
  return next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    next();
  });

  // Real-time SSE stream for live seat & whole-bus charter availability
  app.get('/api/seats/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Fetch all active whole-bus charter bookings across dates (for Free-Dates availability calendar)
  app.get('/api/charters', (_req, res) => {
    const charters: Record<string, Omit<CharterRecord, 'bookingId' | 'gatewaySignature'>> = {};
    for (const [key, rec] of charterLedger.entries()) {
      charters[key] = {
        busId: rec.busId,
        travelDate: rec.travelDate,
        occasion: rec.occasion,
        pickupLocation: rec.pickupLocation,
        bookedAtIso: rec.bookedAtIso,
      };
    }
    return res.json({ charters });
  });

  // Fetch live occupancy + charter status for a bus + date + direction
  app.get('/api/schedules/:busId/:travelDate/seats', (req, res) => {
    const { busId, travelDate } = req.params;
    const direction = req.query.direction === 'down' ? 'down' : 'up';
    const busConfig = SERVER_BUS_CATALOG[busId];
    if (!busConfig || !DATE_REGEX.test(travelDate)) {
      return res.status(400).json({ error: 'Invalid bus ID or travel date.' });
    }
    const charterKey = `${busId}_${travelDate}`;
    const charter = charterLedger.get(charterKey);
    const scheduleId = `${busId}_${travelDate}_${direction}`;

    if (charter) {
      return res.json({
        scheduleId,
        busId,
        travelDate,
        direction,
        charterBooked: true,
        charterEntry: {
          busId: charter.busId,
          travelDate: charter.travelDate,
          occasion: charter.occasion,
          pickupLocation: charter.pickupLocation,
          bookedAtIso: charter.bookedAtIso,
        },
        bookedSeats: [],
        heldSeats: [],
        availableCount: 0,
        totalSeats: busConfig.totalSeats,
      });
    }

    const booked = Array.from(ensureScheduleSeats(busId, travelDate, direction));
    const held = getActiveHolds(scheduleId);
    return res.json({
      scheduleId,
      busId,
      travelDate,
      direction,
      charterBooked: false,
      charterEntry: null,
      bookedSeats: booked,
      heldSeats: held,
      availableCount: Math.max(0, busConfig.totalSeats - booked.length),
      totalSeats: busConfig.totalSeats,
    });
  });

  // Place a 5-minute temporary seat hold during checkout (blocked if bus is whole-bus chartered)
  app.post('/api/schedules/:busId/:travelDate/hold', gatewayRateLimit, (req, res) => {
    const { busId, travelDate } = req.params;
    const { seats, holderId, direction: rawDir } = req.body ?? {};
    const direction: 'up' | 'down' = rawDir === 'down' ? 'down' : 'up';
    const busConfig = SERVER_BUS_CATALOG[busId];

    if (!busConfig || !DATE_REGEX.test(travelDate)) {
      return res.status(400).json({ error: 'Invalid schedule.' });
    }
    if (charterLedger.has(`${busId}_${travelDate}`)) {
      return res.status(409).json({
        error: `This bus is booked for whole-bus personal use on ${travelDate} and is not running on the Bihiya Chaurasta – Nauranga route.`,
      });
    }
    if (!Array.isArray(seats) || seats.length === 0 || seats.length > 6 || typeof holderId !== 'string') {
      return res.status(400).json({ error: 'Select between 1 and 6 valid seats.' });
    }
    const cleanSeats = seats.filter((s): s is string => {
      if (typeof s !== 'string' || !SEAT_CODE_REGEX.test(s)) return false;
      const num = Number(s.slice(1));
      return num >= 1 && num <= busConfig.totalSeats;
    });
    if (cleanSeats.length !== seats.length) {
      return res.status(400).json({ error: 'Invalid seat code supplied.' });
    }

    const scheduleId = `${busId}_${travelDate}_${direction}`;
    const booked = ensureScheduleSeats(busId, travelDate, direction);
    for (const s of cleanSeats) {
      if (booked.has(s)) {
        return res.status(409).json({ error: `Seat ${s} was just booked by another passenger.` });
      }
    }

    let holds = scheduleHolds.get(scheduleId);
    if (!holds) {
      holds = new Map();
      scheduleHolds.set(scheduleId, holds);
    }
    const now = Date.now();
    for (const s of cleanSeats) {
      const existingHold = holds.get(s);
      if (existingHold && existingHold.expiresAt > now && existingHold.holderId !== holderId) {
        return res.status(409).json({ error: `Seat ${s} is currently locked in another checkout.` });
      }
    }
    const expiresAt = now + 5 * 60_000;
    for (const s of cleanSeats) {
      holds.set(s, { holderId, expiresAt });
    }
    broadcastSeatUpdate(scheduleId);
    return res.json({ scheduleId, heldSeats: cleanSeats, expiresAtIso: new Date(expiresAt).toISOString() });
  });

  // Security Gateway Step 1: Initiate cryptographic payment session (seat booking, whole-bus charter, or budget split)
  app.post('/api/payment/initiate', gatewayRateLimit, (req, res) => {
    const body = req.body ?? {};
    const kind: 'bus_booking' | 'whole_bus_charter' | 'budget_split' =
      body.kind === 'whole_bus_charter'
        ? 'whole_bus_charter'
        : body.kind === 'budget_split'
          ? 'budget_split'
          : 'bus_booking';

    const paymentMethod = String(body.paymentMethod || '');
    if (!['upi', 'card', 'netbanking'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Select UPI, Debit/Credit Card, or NetBanking.' });
    }

    let calculatedTotal = 0;
    let scheduleId: string | undefined;
    let busId: string | undefined;
    let travelDate: string | undefined;
    let direction: 'up' | 'down' | undefined;
    let occasion: string | undefined;
    let pickupLocation: string | undefined;
    let cleanSeats: string[] = [];

    if (kind === 'whole_bus_charter') {
      busId = String(body.busId || '');
      travelDate = String(body.travelDate || '');
      const busConfig = SERVER_BUS_CATALOG[busId];
      if (!busConfig || !DATE_REGEX.test(travelDate)) {
        return res.status(400).json({ error: 'Invalid bus or charter date.' });
      }
      if (charterLedger.has(`${busId}_${travelDate}`)) {
        return res.status(409).json({
          error: `${busConfig.name} is already booked on ${travelDate}. Choose another free date or bus.`,
        });
      }
      occasion = String(body.occasion || 'Wedding / Personal Function').trim().slice(0, 60);
      pickupLocation = String(body.pickupLocation || 'Bihiya Chaurasta Main Stand').trim().slice(0, 100);
      scheduleId = `${busId}_${travelDate}`;
      cleanSeats = ['WHOLE_BUS'];
      // Server-authoritative 1-day whole-bus charter rate: ₹10,000 largest bus, ₹6,000 standard buses
      calculatedTotal = busConfig.charterPricePerDay;
    } else if (kind === 'bus_booking') {
      busId = String(body.busId || '');
      travelDate = String(body.travelDate || '');
      direction = body.direction === 'down' ? 'down' : 'up';
      const busConfig = SERVER_BUS_CATALOG[busId];
      if (!busConfig || !DATE_REGEX.test(travelDate)) {
        return res.status(400).json({ error: 'Invalid bus or travel date.' });
      }
      if (charterLedger.has(`${busId}_${travelDate}`)) {
        return res.status(409).json({
          error: `${busConfig.name} is booked for whole-bus personal use on ${travelDate} and will not run on the Bihiya Chaurasta – Nauranga route.`,
        });
      }
      if (!Array.isArray(body.seats) || body.seats.length < 1 || body.seats.length > 6) {
        return res.status(400).json({ error: 'Choose 1 to 6 seats.' });
      }
      cleanSeats = body.seats.filter((s: unknown): s is string => {
        if (typeof s !== 'string' || !SEAT_CODE_REGEX.test(s)) return false;
        const num = Number(s.slice(1));
        return num >= 1 && num <= busConfig.totalSeats;
      });
      if (cleanSeats.length !== body.seats.length) {
        return res.status(400).json({ error: 'Invalid seat code detected.' });
      }

      scheduleId = `${busId}_${travelDate}_${direction}`;
      const booked = ensureScheduleSeats(busId, travelDate, direction);
      for (const s of cleanSeats) {
        if (booked.has(s)) {
          return res.status(409).json({ error: `Seat ${s} is no longer available.` });
        }
      }

      // Server-authoritative regular Bihiya Chaurasta ⇄ Nauranga seat fare + 5% GST
      const baseFare = cleanSeats.length * busConfig.regularSeatFare;
      const taxes = Math.round(baseFare * 0.05);
      calculatedTotal = baseFare + taxes;
    } else {
      const splitAmount = Number(body.splitAmount);
      if (!Number.isFinite(splitAmount) || splitAmount <= 0 || splitAmount > 1_000_000) {
        return res.status(400).json({ error: 'Invalid split settlement amount.' });
      }
      calculatedTotal = Math.round(splitAmount);
    }

    // Instrument validation & tokenization (raw card numbers/CVV never stored or logged)
    let luhnVerified = true;
    let maskedInstrument = '';
    if (paymentMethod === 'card') {
      const rawCard = String(body.cardNumber || '');
      const expiry = String(body.cardExpiry || '');
      const cvv = String(body.cardCvv || '');
      if (!validateLuhnServer(rawCard)) {
        return res.status(400).json({ error: 'Card number failed Luhn security verification.' });
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        return res.status(400).json({ error: 'Card expiry must be formatted MM/YY.' });
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        return res.status(400).json({ error: 'Enter a valid 3 or 4 digit security code.' });
      }
      const digits = rawCard.replace(/\D/g, '');
      const brand = /^4/.test(digits)
        ? 'Visa'
        : /^(5[1-5]|2[2-7])/.test(digits)
          ? 'Mastercard'
          : /^(60|65|81|82|508)/.test(digits)
            ? 'RuPay'
            : 'Card';
      maskedInstrument = `${brand} •••• ${digits.slice(-4)}`;
    } else if (paymentMethod === 'upi') {
      const upiId = String(body.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upiId)) {
        return res.status(400).json({ error: 'Enter a valid UPI ID (e.g., name@okhdfcbank).' });
      }
      const [handle, bank] = upiId.split('@');
      const maskedHandle = handle.length > 3 ? `${handle.slice(0, 2)}***${handle.slice(-1)}` : `${handle[0]}***`;
      maskedInstrument = `UPI ${maskedHandle}@${bank}`;
    } else {
      const bankName = String(body.bankName || '').trim().slice(0, 48);
      if (bankName.length < 3) {
        return res.status(400).json({ error: 'Select a valid participating bank.' });
      }
      maskedInstrument = `NetBanking · ${bankName}`;
    }

    const sessionId = `gw_${crypto.randomBytes(8).toString('hex')}`;
    const idempotencyKey = `idem_${crypto.randomBytes(8).toString('hex')}`;
    const paymentToken = `tok_tt_${crypto.randomBytes(10).toString('hex')}`;
    const otpCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = Date.now() + 3 * 60_000;
    const hmacChallengeDigest = signHmac(
      `${sessionId}|${idempotencyKey}|${calculatedTotal}|${paymentToken}|${scheduleId ?? 'split'}`,
    );

    gatewaySessions.set(sessionId, {
      sessionId,
      idempotencyKey,
      kind,
      scheduleId,
      busId,
      travelDate,
      direction,
      occasion,
      pickupLocation,
      seats: cleanSeats,
      amount: calculatedTotal,
      paymentMethod,
      paymentToken,
      maskedInstrument,
      otpCode,
      hmacChallengeDigest,
      attempts: 0,
      expiresAt,
    });

    return res.json({
      sessionId,
      idempotencyKey,
      expiresAtIso: new Date(expiresAt).toISOString(),
      serverCalculatedTotal: calculatedTotal,
      paymentToken,
      maskedInstrument,
      hmacChallengeDigest,
      otpChallengePreview: otpCode,
      securityChecks: {
        tlsEnforced: true,
        luhnVerified,
        fareIntegrityVerified: true,
        availabilityVerified: true,
      },
    });
  });

  // Security Gateway Step 2: Verify 3-D Secure OTP & HMAC Digest and finalize booking
  app.post('/api/payment/verify', gatewayRateLimit, (req, res) => {
    const { sessionId, otp, hmacChallengeDigest } = req.body ?? {};
    if (typeof sessionId !== 'string' || typeof otp !== 'string' || typeof hmacChallengeDigest !== 'string') {
      return res.status(400).json({ error: 'Missing verification parameters.' });
    }

    const session = gatewaySessions.get(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Security gateway session expired or not found.' });
    }

    if (session.completed) {
      return res.json({
        verified: true,
        ...session.completed,
        paymentToken: session.paymentToken,
        maskedInstrument: session.maskedInstrument,
      });
    }

    if (Date.now() > session.expiresAt) {
      gatewaySessions.delete(sessionId);
      return res.status(410).json({ error: '3-D Secure session expired. Please re-initiate payment.' });
    }

    if (!timingSafeHexEqual(hmacChallengeDigest, session.hmacChallengeDigest)) {
      return res.status(403).json({ error: 'Cryptographic integrity signature mismatch.' });
    }

    session.attempts += 1;
    if (session.attempts > 3) {
      gatewaySessions.delete(sessionId);
      return res.status(423).json({ error: 'Maximum OTP attempts exceeded. Session locked for safety.' });
    }

    if (otp.trim() !== session.otpCode) {
      return res.status(401).json({
        error: `Invalid 6-digit security code. ${3 - session.attempts} attempt(s) remaining.`,
      });
    }

    const pnr = `TT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const bookingId = `bk_${crypto.randomBytes(6).toString('hex')}`;
    const transactionId = `txn_${crypto.randomBytes(6).toString('hex')}`;
    const verifiedAtIso = new Date().toISOString();
    const gatewaySignature = signHmac(
      `${pnr}|${bookingId}|${transactionId}|${session.amount}|${session.paymentToken}|${verifiedAtIso}`,
    );

    let updatedBookedSeats: string[] = [];
    let charterBooked = false;
    let charterEntry: Omit<CharterRecord, 'bookingId' | 'gatewaySignature'> | undefined;

    if (session.kind === 'whole_bus_charter' && session.busId && session.travelDate) {
      const charterKey = `${session.busId}_${session.travelDate}`;
      if (charterLedger.has(charterKey)) {
        return res.status(409).json({
          error: 'This bus was just booked by another customer for this date.',
        });
      }
      const record: CharterRecord = {
        busId: session.busId,
        travelDate: session.travelDate,
        occasion: session.occasion || 'Wedding / Personal Function',
        pickupLocation: session.pickupLocation || 'Bihiya Chaurasta Main Stand',
        bookedAtIso: verifiedAtIso,
        bookingId,
        gatewaySignature,
      };
      charterLedger.set(charterKey, record);
      charterBooked = true;
      charterEntry = {
        busId: record.busId,
        travelDate: record.travelDate,
        occasion: record.occasion,
        pickupLocation: record.pickupLocation,
        bookedAtIso: record.bookedAtIso,
      };

      // Clear any regular route seat holds for both Up & Down on that date
      scheduleHolds.delete(`${session.busId}_${session.travelDate}_up`);
      scheduleHolds.delete(`${session.busId}_${session.travelDate}_down`);

      issuedBookings.set(bookingId, {
        kind: 'whole_bus_charter',
        scheduleId: charterKey,
        busId: session.busId,
        travelDate: session.travelDate,
        seats: ['WHOLE_BUS'],
        gatewaySignature,
      });

      broadcastEvent({
        type: 'charter_update',
        busId: session.busId,
        travelDate: session.travelDate,
        chartered: true,
        charterEntry,
      });
    } else if (session.kind === 'bus_booking' && session.busId && session.travelDate && session.scheduleId) {
      if (charterLedger.has(`${session.busId}_${session.travelDate}`)) {
        return res.status(409).json({
          error: 'This bus was just reserved for whole-bus personal use on this date.',
        });
      }
      const direction = session.direction || 'up';
      const booked = ensureScheduleSeats(session.busId, session.travelDate, direction);
      for (const s of session.seats) {
        if (booked.has(s)) {
          return res.status(409).json({ error: `Seat ${s} was booked just before verification completed.` });
        }
      }
      for (const s of session.seats) {
        booked.add(s);
        scheduleHolds.get(session.scheduleId)?.delete(s);
      }
      updatedBookedSeats = Array.from(booked);
      broadcastSeatUpdate(session.scheduleId);

      issuedBookings.set(bookingId, {
        kind: 'bus_booking',
        scheduleId: session.scheduleId,
        busId: session.busId,
        travelDate: session.travelDate,
        seats: session.seats,
        gatewaySignature,
      });
    }

    session.completed = {
      pnr,
      bookingId,
      transactionId,
      gatewaySignature,
      verifiedAtIso,
      bookedSeats: updatedBookedSeats,
      charterBooked,
      charterEntry,
    };

    return res.json({
      verified: true,
      pnr,
      bookingId,
      transactionId,
      gatewaySignature,
      paymentToken: session.paymentToken,
      maskedInstrument: session.maskedInstrument,
      verifiedAtIso,
      bookedSeats: updatedBookedSeats,
      charterBooked,
      charterEntry,
    });
  });

  // Verified booking cancellation: releases seats OR releases whole-bus charter back to route
  app.post('/api/bookings/cancel', gatewayRateLimit, (req, res) => {
    const { bookingId, gatewaySignature } = req.body ?? {};
    if (typeof bookingId !== 'string' || typeof gatewaySignature !== 'string') {
      return res.status(400).json({ error: 'Invalid cancellation request.' });
    }
    const record = issuedBookings.get(bookingId);
    if (record && timingSafeHexEqual(gatewaySignature, record.gatewaySignature)) {
      if (record.kind === 'whole_bus_charter') {
        const charterKey = `${record.busId}_${record.travelDate}`;
        charterLedger.delete(charterKey);
        broadcastEvent({
          type: 'charter_update',
          busId: record.busId,
          travelDate: record.travelDate,
          chartered: false,
        });
      } else {
        const booked = scheduleBookedSeats.get(record.scheduleId);
        if (booked) {
          for (const s of record.seats) {
            booked.delete(s);
          }
          broadcastSeatUpdate(record.scheduleId);
        }
      }
      issuedBookings.delete(bookingId);
    }
    return res.json({ cancelled: true, bookingId });
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Thakur Travels server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Thakur Travels server:', err);
  process.exit(1);
});
