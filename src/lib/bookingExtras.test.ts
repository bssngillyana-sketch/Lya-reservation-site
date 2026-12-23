import assert from 'node:assert/strict';
import test from 'node:test';
import { BookingRecord } from '../types/salon';
import {
  buildClientConfirmationMessage,
  buildClientReminderMessage,
  buildClientSmsHref,
  computeMonthlySummary,
  deriveClientsWithBookings,
  generateBookingIcs,
  sanitizePaymentLink,
  shiftYearMonth,
} from './bookingExtras';

const settings = {
  brandName: 'Art by Lya',
  secretAddress: '12 rue des Lilas, 95000 Cergy',
  addressAreaHint: 'Val-d’Oise (95)',
};

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id: 'bkreal-1',
    reference: 'LYA-9012',
    ownerUid: 'uid-1',
    clientId: 'cli-1',
    clientName: 'Camille Dupont',
    clientPhone: '06 12 34 56 78',
    clientInstagram: '@camille.d',
    serviceId: 'srv-1',
    serviceName: 'French cat eye',
    serviceCategory: 'Gel-X',
    isModelRate: false,
    addonIds: ['add-1'],
    addonNames: ['Strass'],
    date: '2026-12-18',
    startTime: '14:00',
    endTime: '15:30',
    totalDurationMin: 90,
    subtotalPrice: 50,
    discountApplied: 0,
    loyaltyRewardUsed: false,
    totalPrice: 50,
    depositAmount: 15,
    notes: 'Forme amande',
    status: 'confirmed',
    unlockedAddress: '12 rue des Lilas, 95000 Cergy',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
    ...overrides,
  };
}

test('buildClientConfirmationMessage includes details, remaining balance, and address', () => {
  const msg = buildClientConfirmationMessage(makeBooking(), settings);
  assert.match(msg, /Coucou Camille/);
  assert.match(msg, /LYA-9012/);
  assert.match(msg, /French cat eye \+ Strass/);
  assert.match(msg, /14:00 à 15:30/);
  assert.match(msg, /Acompte reçu : 15 €/);
  assert.match(msg, /Reste sur place : 35 €/);
  assert.match(msg, /12 rue des Lilas, 95000 Cergy/);
});

test('buildClientSmsHref sanitizes phone number and encodes body', () => {
  const href = buildClientSmsHref('Salut Camille !', '06 12-34 56 78');
  assert.equal(href, 'sms:0612345678?body=Salut%20Camille%20!');
});

test('generateBookingIcs produces valid RFC 5545 event with CRLF endings', () => {
  const confirmedIcs = generateBookingIcs(
    makeBooking(),
    settings,
    new Date('2026-12-11T12:00:00.000Z'),
  );
  assert.match(confirmedIcs, /BEGIN:VCALENDAR\r\n/);
  assert.match(confirmedIcs, /DTSTART:20261218T140000\r\n/);
  assert.match(confirmedIcs, /DTEND:20261218T153000\r\n/);
  assert.match(confirmedIcs, /STATUS:CONFIRMED\r\n/);
  assert.match(confirmedIcs, /LOCATION:12 rue des Lilas\\, 95000 Cergy\r\n/);
  assert.match(confirmedIcs, /END:VCALENDAR\r\n$/);

  const pendingIcs = generateBookingIcs(
    makeBooking({ status: 'pending_deposit', unlockedAddress: undefined }),
    settings,
  );
  assert.match(pendingIcs, /STATUS:TENTATIVE\r\n/);
  assert.match(pendingIcs, /SUMMARY:\[En attente\]/);
  assert.match(pendingIcs, /LOCATION:Val-d’Oise \(95\)/);
  assert.doesNotMatch(pendingIcs, /12 rue des Lilas/);
});

test('computeMonthlySummary aggregates counts, deposits, and revenue excluding declined/cancelled', () => {
  const summary = computeMonthlySummary(
    [
      makeBooking({ id: '1', date: '2026-12-05', status: 'completed', totalPrice: 60, depositAmount: 15 }),
      makeBooking({ id: '2', date: '2026-12-18', status: 'confirmed', totalPrice: 50, depositAmount: 15 }),
      makeBooking({ id: '3', date: '2026-12-20', status: 'pending_deposit', totalPrice: 40, depositAmount: 15 }),
      makeBooking({ id: '4', date: '2026-12-22', status: 'declined', totalPrice: 99, depositAmount: 15 }),
      makeBooking({ id: '5', date: '2026-12-24', status: 'cancelled', totalPrice: 80, depositAmount: 15 }),
      makeBooking({ id: '6', date: '2027-01-04', status: 'confirmed', totalPrice: 70, depositAmount: 15 }),
    ],
    '2026-12',
  );

  assert.equal(summary.totalCount, 3);
  assert.equal(summary.completedCount, 1);
  assert.equal(summary.confirmedCount, 1);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.depositsReceived, 30);
  assert.equal(summary.depositsPending, 15);
  assert.equal(summary.projectedRevenue, 150);
  assert.equal(summary.realizedRevenue, 60);
  assert.equal(summary.remainingToCollect, 35);
});

test('shiftYearMonth rolls across year boundaries cleanly', () => {
  assert.equal(shiftYearMonth('2026-12', 1), '2027-01');
  assert.equal(shiftYearMonth('2027-01', -1), '2026-12');
});

test('deriveClientsWithBookings surfaces real bookings even with empty stored CRM', () => {
  const result = deriveClientsWithBookings([], [makeBooking({ clientId: 'cli-real-1', clientName: 'Nora' })]);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'Nora');
  assert.equal(result[0].phone, '06 12 34 56 78');
});

test('buildClientReminderMessage includes date, time, remaining balance, and address', () => {
  const msg = buildClientReminderMessage(makeBooking(), settings);
  assert.match(msg, /Petit rappel/);
  assert.match(msg, /14:00/);
  assert.match(msg, /35 €/);
  assert.match(msg, /12 rue des Lilas, 95000 Cergy/);
});

test('sanitizePaymentLink only accepts valid https URLs', () => {
  assert.equal(sanitizePaymentLink('https://paypal.me/artbylya/15'), 'https://paypal.me/artbylya/15');
  assert.equal(sanitizePaymentLink('https://lydia-app.com/pots?id=123'), 'https://lydia-app.com/pots?id=123');
  assert.equal(sanitizePaymentLink('http://insecure.example/pay'), null);
  assert.equal(sanitizePaymentLink('javascript:alert(1)'), null);
  assert.equal(sanitizePaymentLink(''), null);
});
