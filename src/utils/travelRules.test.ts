import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCharterKey,
  calculateBudgetSplit,
  calculateSeatFareBreakdown,
  calculateWholeBusCharterFare,
  getFreeDateCalendar,
  isBusCharteredOnDate,
  maskCardNumber,
  validateLuhn,
  validatePassengerDetails,
  validateUpiId,
} from './travelRules';
import { THAKUR_FLEET } from '../data/routes';
import type { CharterStatusEntry, SplitMember } from '../types/travel';

test('Thakur Travels fleet has exactly 3 buses with exact whole-bus daily charter pricing', () => {
  assert.equal(THAKUR_FLEET.length, 3);
  const largest = THAKUR_FLEET[0];
  const std1 = THAKUR_FLEET[1];
  const std2 = THAKUR_FLEET[2];

  assert.equal(largest.charterPricePerDay, 10000);
  assert.equal(std1.charterPricePerDay, 6000);
  assert.equal(std2.charterPricePerDay, 6000);

  assert.equal(calculateWholeBusCharterFare(largest, 1).totalPayable, 10000);
  assert.equal(calculateWholeBusCharterFare(std1, 1).totalPayable, 6000);
  assert.equal(calculateWholeBusCharterFare(std2, 1).totalPayable, 6000);
});

test('Free-Date calendar identifies empty dates vs chartered dates where a bus is off-route', () => {
  const charterMap: Record<string, CharterStatusEntry> = {
    [buildCharterKey('tt-bus-1', '2026-12-12')]: {
      busId: 'tt-bus-1',
      travelDate: '2026-12-12',
      occasion: 'Wedding / Baraat',
      bookedAtIso: '2026-12-10T08:00:00.000Z',
    },
  };

  assert.equal(isBusCharteredOnDate('tt-bus-1', '2026-12-12', charterMap), true);
  assert.equal(isBusCharteredOnDate('tt-bus-2', '2026-12-12', charterMap), false);
  assert.equal(isBusCharteredOnDate('tt-bus-1', '2026-12-13', charterMap), false);

  const cal = getFreeDateCalendar('2026-12-10', THAKUR_FLEET, charterMap, 5);
  assert.equal(cal.length, 5);

  const dec10 = cal.find((d) => d.isoDate === '2026-12-10')!;
  assert.equal(dec10.freeCount, 3);
  assert.deepEqual(dec10.bookedBusIds, []);

  const dec12 = cal.find((d) => d.isoDate === '2026-12-12')!;
  assert.equal(dec12.freeCount, 2);
  assert.deepEqual(dec12.bookedBusIds, ['tt-bus-1']);
  assert.deepEqual(dec12.freeBusIds, ['tt-bus-2', 'tt-bus-3']);
});

test('Regular Bihiya Chaurasta - Nauranga seat fares always charge paid fare + 5% GST (no free travel)', () => {
  const twoSeatsLarge = calculateSeatFareBreakdown([80, 80]);
  assert.equal(twoSeatsLarge.seatCount, 2);
  assert.equal(twoSeatsLarge.baseFare, 160);
  assert.equal(twoSeatsLarge.taxes, 8);
  assert.equal(twoSeatsLarge.totalPayable, 168);

  const twoSeatsStd = calculateSeatFareBreakdown([60, 60]);
  assert.equal(twoSeatsStd.baseFare, 120);
  assert.equal(twoSeatsStd.taxes, 6);
  assert.equal(twoSeatsStd.totalPayable, 126);
});

test('Budget splitter reconciles ₹10,000 charter across Equal, Percentage, and Exact modes', () => {
  const baseMembers: SplitMember[] = [
    { id: 'm1', name: 'Rajesh Thakur', percentage: 50, exactAmount: 5000, computedShare: 0, paidAmount: 0, paymentStatus: 'pending' },
    { id: 'm2', name: 'Sunil Singh', percentage: 30, exactAmount: 3000, computedShare: 0, paidAmount: 0, paymentStatus: 'pending' },
    { id: 'm3', name: 'Vikram Rai', percentage: 20, exactAmount: 2000, computedShare: 0, paidAmount: 0, paymentStatus: 'pending' },
  ];

  const equalRes = calculateBudgetSplit(10000, baseMembers, 'equal');
  assert.equal(equalRes.isValid, true);
  assert.deepEqual(
    equalRes.members.map((m) => m.computedShare),
    [3334, 3333, 3333],
  );
  assert.equal(equalRes.allocatedTotal, 10000);

  const pctRes = calculateBudgetSplit(10000, baseMembers, 'percentage');
  assert.equal(pctRes.isValid, true);
  assert.deepEqual(
    pctRes.members.map((m) => m.computedShare),
    [5000, 3000, 2000],
  );

  const badExact = calculateBudgetSplit(12000, baseMembers, 'exact');
  assert.equal(badExact.isValid, false);
  assert.match(badExact.validationMessage ?? '', /2,000/);
});

test('Payment security validators verify Luhn cards, UPI IDs, and passenger inputs', () => {
  assert.equal(validateLuhn('4242 4242 4242 4242'), true);
  assert.equal(validateLuhn('4242 4242 4242 4243'), false);
  assert.equal(maskCardNumber('4242424242424242'), 'Visa •••• 4242');
  assert.equal(validateUpiId('rajesh.thakur@okhdfcbank'), true);
  assert.equal(validateUpiId('not-a-upi'), false);

  const validPassenger = validatePassengerDetails({
    name: 'Rajesh Thakur',
    email: 'rajesh@thakurtravels.in',
    phone: '+91 98765 43210',
  });
  assert.equal(validPassenger.valid, true);
});
