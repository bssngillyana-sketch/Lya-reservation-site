import assert from 'node:assert/strict';
import test from 'node:test';
import { BlockedPeriod, BookingRecord, OpenSlot, WorkingDaySchedule } from '../types/salon';
import {
  getAvailableSlotsForDate,
  isDateClosedOrFull,
  sortAndDedupeOpenSlots,
} from './availability';

const WEEK_SCHEDULE: WorkingDaySchedule[] = [
  { dayOfWeek: 0, label: 'Dimanche', enabled: false, startTime: '10:00', endTime: '17:00' },
  { dayOfWeek: 1, label: 'Lundi', enabled: false, startTime: '09:00', endTime: '18:00' },
  { dayOfWeek: 2, label: 'Mardi', enabled: true, startTime: '09:00', endTime: '18:00' },
  { dayOfWeek: 3, label: 'Mercredi', enabled: true, startTime: '09:00', endTime: '18:00' },
  { dayOfWeek: 4, label: 'Jeudi', enabled: true, startTime: '09:00', endTime: '18:00' },
  { dayOfWeek: 5, label: 'Vendredi', enabled: true, startTime: '09:00', endTime: '18:00' },
  { dayOfWeek: 6, label: 'Samedi', enabled: true, startTime: '09:00', endTime: '18:00' },
];

const FIXED_NOW = new Date(2026, 11, 20, 8, 0, 0); // 2026-12-20 08:00 local

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id: 'bk1',
    reference: 'LYA-1001',
    clientId: 'cli-1',
    clientName: 'Maya',
    clientPhone: '06 00 00 00 00',
    clientInstagram: '@maya',
    serviceId: 'srv-1',
    serviceName: 'Gel-X',
    serviceCategory: 'Gel-X',
    isModelRate: false,
    addonIds: [],
    addonNames: [],
    date: '2026-12-27', // Sunday
    startTime: '14:00',
    endTime: '15:30',
    totalDurationMin: 90,
    subtotalPrice: 40,
    discountApplied: 0,
    loyaltyRewardUsed: false,
    totalPrice: 40,
    depositAmount: 15,
    notes: '',
    status: 'confirmed',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

test('manualSlotsOnly returns only admin-created slots even on weekly closed days', () => {
  const openSlots: OpenSlot[] = [
    { id: 's1', date: '2026-12-27', startTime: '16:00' },
    { id: 's2', date: '2026-12-27', startTime: '10:30' },
    { id: 's3', date: '2026-12-27', startTime: '10:30' }, // duplicate
    { id: 's4', date: '2026-12-28', startTime: '14:00' },
  ];

  const slots = getAvailableSlotsForDate({
    dateISO: '2026-12-27',
    durationMin: 90,
    schedule: WEEK_SCHEDULE,
    blockedPeriods: [],
    bookings: [],
    openSlots,
    manualSlotsOnly: true,
    now: FIXED_NOW,
  });

  assert.deepEqual(slots, [
    { startTime: '10:30', endTime: '12:00' },
    { startTime: '16:00', endTime: '17:30' },
  ]);
});

test('manualSlotsOnly filters out slots overlapping active bookings and keeps cancelled/declined open', () => {
  const openSlots: OpenSlot[] = [
    { id: 's1', date: '2026-12-27', startTime: '10:00' },
    { id: 's2', date: '2026-12-27', startTime: '13:30' }, // overlaps 14:00-15:30 for 90min service
    { id: 's3', date: '2026-12-27', startTime: '15:30' }, // starts right when booking ends
  ];

  const slots = getAvailableSlotsForDate({
    dateISO: '2026-12-27',
    durationMin: 90,
    schedule: WEEK_SCHEDULE,
    blockedPeriods: [],
    bookings: [
      makeBooking({ status: 'confirmed', startTime: '14:00', endTime: '15:30' }),
      makeBooking({ id: 'bk2', status: 'cancelled', startTime: '10:00', endTime: '11:30' }),
    ],
    openSlots,
    manualSlotsOnly: true,
    now: FIXED_NOW,
  });

  assert.deepEqual(slots, [
    { startTime: '10:00', endTime: '11:30' },
    { startTime: '15:30', endTime: '17:00' },
  ]);
});

test('manualSlotsOnly respects full-day and partial blocked periods', () => {
  const openSlots: OpenSlot[] = [
    { id: 's1', date: '2026-12-27', startTime: '10:00' },
    { id: 's2', date: '2026-12-27', startTime: '14:00' },
  ];
  const fullBlock: BlockedPeriod[] = [
    { id: 'b1', date: '2026-12-27', fullDay: true, reason: 'Congés' },
  ];
  assert.equal(
    isDateClosedOrFull({
      dateISO: '2026-12-27',
      durationMin: 60,
      schedule: WEEK_SCHEDULE,
      blockedPeriods: fullBlock,
      bookings: [],
      openSlots,
      manualSlotsOnly: true,
      now: FIXED_NOW,
    }).reason,
    'Congés',
  );

  const partialBlock: BlockedPeriod[] = [
    { id: 'b2', date: '2026-12-27', fullDay: false, startTime: '13:30', endTime: '16:00', reason: 'Pause' },
  ];
  const slots = getAvailableSlotsForDate({
    dateISO: '2026-12-27',
    durationMin: 60,
    schedule: WEEK_SCHEDULE,
    blockedPeriods: partialBlock,
    bookings: [],
    openSlots,
    manualSlotsOnly: true,
    now: FIXED_NOW,
  });
  assert.deepEqual(slots, [{ startTime: '10:00', endTime: '11:00' }]);
});

test('isDateClosedOrFull returns closed with Aucun créneau when no manual slots exist for date', () => {
  const result = isDateClosedOrFull({
    dateISO: '2026-12-29', // Tuesday (open in weeklySchedule)
    durationMin: 60,
    schedule: WEEK_SCHEDULE,
    blockedPeriods: [],
    bookings: [],
    openSlots: [],
    manualSlotsOnly: true,
    now: FIXED_NOW,
  });
  assert.deepEqual(result, { closed: true, reason: 'Aucun créneau', slotCount: 0 });
});

test('manualSlotsOnly false preserves recurring weekly schedule mode', () => {
  const result = isDateClosedOrFull({
    dateISO: '2026-12-29', // Tuesday 09:00-18:00
    durationMin: 60,
    schedule: WEEK_SCHEDULE,
    blockedPeriods: [],
    bookings: [],
    slotIntervalMin: 60,
    openSlots: [],
    manualSlotsOnly: false,
    now: FIXED_NOW,
  });
  assert.equal(result.closed, false);
  assert.equal(result.slotCount, 9);
});

test('sortAndDedupeOpenSlots removes malformed entries and sorts chronologically', () => {
  const sorted = sortAndDedupeOpenSlots([
    { id: '1', date: 'bad-date', startTime: '10:00' },
    { id: '2', date: '2026-12-28', startTime: '15:00' },
    { id: '3', date: '2026-12-27', startTime: '18:00' },
    { id: '4', date: '2026-12-27', startTime: '09:30' },
    { id: '5', date: '2026-12-27', startTime: '09:30' },
  ]);
  assert.deepEqual(
    sorted.map((s) => `${s.date} ${s.startTime}`),
    ['2026-12-27 09:30', '2026-12-27 18:00', '2026-12-28 15:00'],
  );
});
