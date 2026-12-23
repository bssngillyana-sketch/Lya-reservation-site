import { BlockedPeriod, BookingRecord, OpenSlot, WorkingDaySchedule } from '../types/salon';

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map((n) => Number.parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, totalMinutes);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDaysISO(dateISO: string, days: number): string {
  const d = parseDateISO(dateISO);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function formatPrice(amount: number): string {
  return Number.isInteger(amount) ? `${amount} €` : `${amount.toFixed(2).replace('.', ',')} €`;
}

export function formatDateFr(dateISO: string, opts?: Intl.DateTimeFormatOptions): string {
  const date = parseDateISO(dateISO);
  return date.toLocaleDateString(
    'fr-FR',
    opts ?? { weekday: 'long', day: 'numeric', month: 'long' },
  );
}

export function getStartOfWeekISO(dateISO: string): string {
  const d = parseDateISO(dateISO);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return formatDateISO(d);
}

export interface MonthGridCell {
  dateISO: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a full Monday-start calendar month grid (like Apple Calendar)
 * with complete 7-day rows.
 */
export function buildMonthGrid(year: number, monthIndex: number): MonthGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const lastOfMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const totalDaysInMonth = lastOfMonth.getDate();
  const totalCells = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, monthIndex, 1 - startOffset + i, 12, 0, 0);
    cells.push({
      dateISO: formatDateISO(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function formatMonthYearFr(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1, 12, 0, 0).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export interface AvailableSlot {
  startTime: string;
  endTime: string;
}

export function buildBusyRangesForDate(params: {
  dateISO: string;
  blockedPeriods: BlockedPeriod[];
  bookings: BookingRecord[];
  breakStart?: string;
  breakEnd?: string;
  excludeBookingId?: string;
}): Array<{ start: number; end: number }> {
  const { dateISO, blockedPeriods, bookings, breakStart, breakEnd, excludeBookingId } = params;
  const busyRanges: Array<{ start: number; end: number }> = [];

  if (breakStart && breakEnd) {
    const bs = timeToMinutes(breakStart);
    const be = timeToMinutes(breakEnd);
    if (be > bs) {
      busyRanges.push({ start: bs, end: be });
    }
  }

  for (const block of blockedPeriods) {
    if (block.date !== dateISO) continue;
    if (!block.fullDay && block.startTime && block.endTime) {
      const s = timeToMinutes(block.startTime);
      const e = timeToMinutes(block.endTime);
      if (e > s) {
        busyRanges.push({ start: s, end: e });
      }
    }
  }

  for (const bk of bookings) {
    if (bk.id === excludeBookingId) continue;
    if (bk.date !== dateISO) continue;
    if (bk.status !== 'pending_deposit' && bk.status !== 'confirmed') continue;
    busyRanges.push({
      start: timeToMinutes(bk.startTime),
      end: timeToMinutes(bk.endTime),
    });
  }

  return busyRanges;
}

export function sortAndDedupeOpenSlots(slots: OpenSlot[]): OpenSlot[] {
  const seen = new Set<string>();
  const unique: OpenSlot[] = [];
  for (const slot of slots) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date) || !/^\d{2}:\d{2}$/.test(slot.startTime)) {
      continue;
    }
    const key = `${slot.date}__${slot.startTime}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(slot);
  }
  return unique.sort((a, b) =>
    a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date),
  );
}

export function getAvailableSlotsForDate(params: {
  dateISO: string;
  durationMin: number;
  schedule: WorkingDaySchedule[];
  blockedPeriods: BlockedPeriod[];
  bookings: BookingRecord[];
  slotIntervalMin?: number;
  excludeBookingId?: string;
  openSlots?: OpenSlot[];
  manualSlotsOnly?: boolean;
  now?: Date;
}): AvailableSlot[] {
  const {
    dateISO,
    durationMin,
    schedule,
    blockedPeriods,
    bookings,
    slotIntervalMin = 30,
    excludeBookingId,
    openSlots = [],
    manualSlotsOnly = false,
    now = new Date(),
  } = params;

  if (durationMin <= 0) return [];

  const dayBlocks = blockedPeriods.filter((b) => b.date === dateISO);
  if (dayBlocks.some((b) => b.fullDay)) return [];

  const todayISO = formatDateISO(now);
  const isToday = dateISO === todayISO;
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 30; // 30 min buffer

  if (manualSlotsOnly) {
    const dayOpenSlots = sortAndDedupeOpenSlots(openSlots.filter((s) => s.date === dateISO));
    if (dayOpenSlots.length === 0) return [];

    const busyRanges = buildBusyRangesForDate({
      dateISO,
      blockedPeriods,
      bookings,
      excludeBookingId,
    });

    const slots: AvailableSlot[] = [];
    for (const slot of dayOpenSlots) {
      const start = timeToMinutes(slot.startTime);
      if (isToday && start < nowMinutes) continue;
      const end = start + durationMin;
      const hasConflict = busyRanges.some((r) => overlaps(start, end, r.start, r.end));
      if (!hasConflict) {
        slots.push({
          startTime: minutesToTime(start),
          endTime: minutesToTime(end),
        });
      }
    }
    return slots;
  }

  const dateObj = parseDateISO(dateISO);
  const daySchedule = schedule.find((d) => d.dayOfWeek === dateObj.getDay());
  if (!daySchedule || !daySchedule.enabled) return [];

  const busyRanges = buildBusyRangesForDate({
    dateISO,
    blockedPeriods,
    bookings,
    breakStart: daySchedule.breakStart,
    breakEnd: daySchedule.breakEnd,
    excludeBookingId,
  });

  const openMin = timeToMinutes(daySchedule.startTime);
  const closeMin = timeToMinutes(daySchedule.endTime);
  if (closeMin <= openMin) return [];

  const slots: AvailableSlot[] = [];
  for (let start = openMin; start + durationMin <= closeMin; start += slotIntervalMin) {
    if (isToday && start < nowMinutes) continue;
    const end = start + durationMin;
    const hasConflict = busyRanges.some((r) => overlaps(start, end, r.start, r.end));
    if (!hasConflict) {
      slots.push({
        startTime: minutesToTime(start),
        endTime: minutesToTime(end),
      });
    }
  }

  return slots;
}

export function isDateClosedOrFull(params: {
  dateISO: string;
  durationMin: number;
  schedule: WorkingDaySchedule[];
  blockedPeriods: BlockedPeriod[];
  bookings: BookingRecord[];
  slotIntervalMin?: number;
  openSlots?: OpenSlot[];
  manualSlotsOnly?: boolean;
  now?: Date;
}): { closed: boolean; reason?: string; slotCount: number } {
  const {
    dateISO,
    schedule,
    blockedPeriods,
    openSlots = [],
    manualSlotsOnly = false,
  } = params;

  const fullBlock = blockedPeriods.find((b) => b.date === dateISO && b.fullDay);
  if (fullBlock) {
    return { closed: true, reason: fullBlock.reason || 'Indisponible', slotCount: 0 };
  }

  if (manualSlotsOnly) {
    const hasCreatedSlots = openSlots.some((s) => s.date === dateISO);
    if (!hasCreatedSlots) {
      return { closed: true, reason: 'Aucun créneau', slotCount: 0 };
    }
    const slots = getAvailableSlotsForDate(params);
    return {
      closed: slots.length === 0,
      reason: slots.length === 0 ? 'Complet' : undefined,
      slotCount: slots.length,
    };
  }

  const dateObj = parseDateISO(dateISO);
  const daySchedule = schedule.find((d) => d.dayOfWeek === dateObj.getDay());
  if (!daySchedule || !daySchedule.enabled) {
    return { closed: true, reason: 'Fermé', slotCount: 0 };
  }
  const slots = getAvailableSlotsForDate(params);
  return {
    closed: slots.length === 0,
    reason: slots.length === 0 ? 'Complet' : undefined,
    slotCount: slots.length,
  };
}
