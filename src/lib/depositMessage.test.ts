import assert from 'node:assert/strict';
import test from 'node:test';
import { BookingRecord } from '../types/salon';
import {
  buildDepositMessage,
  buildSmsHref,
  computeClientLoyaltyPoints,
  filterClientOwnedBookings,
} from './depositMessage';

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id: 'bk-1',
    reference: 'LYA-4821',
    ownerUid: 'uid-alice',
    clientId: 'cli-1',
    clientName: 'Alice Moreau',
    clientPhone: '06 12 34 56 78',
    clientInstagram: '@alice',
    serviceId: 'srv-gelx-court',
    serviceName: 'Pose Gel-X Court / Moyen',
    serviceCategory: 'Gel-X',
    isModelRate: false,
    addonIds: [],
    addonNames: [],
    date: '2026-12-22',
    startTime: '14:30',
    endTime: '15:45',
    totalDurationMin: 75,
    subtotalPrice: 45,
    discountApplied: 0,
    loyaltyRewardUsed: false,
    totalPrice: 45,
    depositAmount: 15,
    notes: '',
    status: 'pending_deposit',
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
    ...overrides,
  };
}

test('buildDepositMessage includes first name, service, date, time, reference, and deposit', () => {
  const msg = buildDepositMessage(makeBooking(), 'Art by Lya');
  assert.match(msg, /Alice/);
  assert.match(msg, /LYA-4821/);
  assert.match(msg, /Pose Gel-X Court \/ Moyen/);
  assert.match(msg, /14:30/);
  assert.match(msg, /15\s?€/);
});

test('buildSmsHref sanitizes studio phone and encodes message safely', () => {
  const withoutPhone = buildSmsHref('Bonjour Lya !');
  assert.equal(withoutPhone, 'sms:?&body=Bonjour%20Lya%20!');

  const withDirtyPhone = buildSmsHref('Test', '+33 6 12-34;foo=bar');
  assert.equal(withDirtyPhone, 'sms:+3361234?&body=Test');
});

test('filterClientOwnedBookings returns only bookings belonging to the signed-in UID', () => {
  const list = [
    makeBooking({ id: 'a1', ownerUid: 'uid-alice' }),
    makeBooking({ id: 'b1', ownerUid: 'uid-bob' }),
    makeBooking({ id: 'd1', ownerUid: undefined }),
  ];
  assert.deepEqual(
    filterClientOwnedBookings(list, 'uid-alice').map((b) => b.id),
    ['a1'],
  );
  assert.deepEqual(filterClientOwnedBookings(list, ''), []);
});

test('computeClientLoyaltyPoints computes remaining stamps and unlocked rewards', () => {
  const list = [
    makeBooking({ id: '1', status: 'completed' }),
    makeBooking({ id: '2', status: 'completed' }),
    makeBooking({ id: '3', status: 'completed' }),
    makeBooking({ id: '4', status: 'completed' }),
    makeBooking({ id: '5', status: 'completed' }),
    makeBooking({ id: '6', status: 'pending_deposit' }),
  ];
  const unlocked = computeClientLoyaltyPoints(list, 5);
  assert.equal(unlocked.completedCount, 5);
  assert.equal(unlocked.points, 5);
  assert.equal(unlocked.rewardUnlocked, true);

  const afterRedeem = computeClientLoyaltyPoints(
    [...list, makeBooking({ id: '7', status: 'confirmed', loyaltyRewardUsed: true })],
    5,
  );
  assert.equal(afterRedeem.points, 0);
  assert.equal(afterRedeem.rewardUnlocked, false);
});
