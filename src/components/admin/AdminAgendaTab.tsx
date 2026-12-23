import { useMemo, useState } from 'react';
import {
  Ban,
  Bell,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Image as ImageIcon,
  Instagram,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AddonOption,
  BlockedPeriod,
  BookingRecord,
  OpenSlot,
  ServiceItem,
  StudioSettings,
  WorkingDaySchedule,
} from '../../types/salon';
import {
  addDaysISO,
  buildMonthGrid,
  formatDateFr,
  formatDateISO,
  formatMonthYearFr,
  formatPrice,
  sortAndDedupeOpenSlots,
  timeToMinutes,
} from '../../lib/availability';
import { buildClientReminderMessage, buildClientSmsHref } from '../../lib/bookingExtras';
import { buildInstagramUrl } from '../SocialLinks';
import { StatusBadge } from '../StatusBadge';
import { AgendaBookingModal, ManualBookingFormPayload } from './AgendaBookingModal';

interface AdminAgendaTabProps {
  bookings: BookingRecord[];
  schedule: WorkingDaySchedule[];
  blockedPeriods: BlockedPeriod[];
  settings: StudioSettings;
  services: ServiceItem[];
  addons: AddonOption[];
  onValidate: (bookingId: string) => void;
  onComplete: (bookingId: string) => void;
  onCreateManualBooking: (payload: ManualBookingFormPayload) => void;
  onRescheduleBooking: (bookingId: string, newDate: string, newStartTime: string) => void;
  onUpdateSchedule: (schedule: WorkingDaySchedule[]) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onAddBlock: (block: Omit<BlockedPeriod, 'id'>) => void;
  onRemoveBlock: (blockId: string) => void;
}

const TIMELINE_START_HOUR = 8;
const TIMELINE_END_HOUR = 21;
const HOUR_HEIGHT = 56; // px per hour
const QUICK_SLOT_TIMES = [
  '09:30',
  '10:00',
  '11:00',
  '13:00',
  '14:00',
  '15:30',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
];

function makeOpenSlotId(date: string, startTime: string): string {
  return `os-${date.replace(/-/g, '')}-${startTime.replace(':', '')}`;
}

export function AdminAgendaTab({
  bookings,
  schedule,
  blockedPeriods,
  settings,
  services,
  addons,
  onValidate,
  onComplete,
  onCreateManualBooking,
  onRescheduleBooking,
  onUpdateSchedule,
  onUpdateSettings,
  onAddBlock,
  onRemoveBlock,
}: AdminAgendaTabProps) {
  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => formatDateISO(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [subPanel, setSubPanel] = useState<'agenda' | 'slots' | 'hours' | 'blocks'>('agenda');
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [reminderBookingId, setReminderBookingId] = useState<string | null>(null);
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Manual open slot creation state
  const [customSlotTime, setCustomSlotTime] = useState('14:00');
  const [batchSlotDate, setBatchSlotDate] = useState(todayISO);
  const [batchSelectedTimes, setBatchSelectedTimes] = useState<string[]>([
    '10:00',
    '14:00',
    '16:00',
  ]);
  const [batchCustomTime, setBatchCustomTime] = useState('18:30');
  const [copyFromDate, setCopyFromDate] = useState<string | null>(null);
  const [copyToDate, setCopyToDate] = useState(addDaysISO(todayISO, 7));

  const manualSlotsOnly = settings.manualSlotsOnly !== false;
  const allOpenSlots = useMemo(
    () => sortAndDedupeOpenSlots(settings.openSlots ?? []),
    [settings.openSlots],
  );
  const upcomingOpenSlots = useMemo(
    () => allOpenSlots.filter((s) => s.date >= todayISO),
    [allOpenSlots, todayISO],
  );
  const openSlotsByDate = useMemo(() => {
    const map: Record<string, OpenSlot[]> = {};
    for (const slot of allOpenSlots) {
      if (!map[slot.date]) map[slot.date] = [];
      map[slot.date].push(slot);
    }
    return map;
  }, [allOpenSlots]);

  const upcomingOpenDates = useMemo(() => {
    const dates = new Set(upcomingOpenSlots.map((s) => s.date));
    return Array.from(dates).sort();
  }, [upcomingOpenSlots]);

  const persistOpenSlots = (nextSlots: OpenSlot[]) => {
    onUpdateSettings({
      openSlots: sortAndDedupeOpenSlots(nextSlots).slice(0, 300),
    });
  };

  const addSingleOpenSlot = (date: string, startTime: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime)) return;
    if (allOpenSlots.some((s) => s.date === date && s.startTime === startTime)) return;
    persistOpenSlots([...allOpenSlots, { id: makeOpenSlotId(date, startTime), date, startTime }]);
  };

  const toggleSingleOpenSlot = (date: string, startTime: string) => {
    const exists = allOpenSlots.some((s) => s.date === date && s.startTime === startTime);
    if (exists) {
      persistOpenSlots(allOpenSlots.filter((s) => !(s.date === date && s.startTime === startTime)));
    } else {
      addSingleOpenSlot(date, startTime);
    }
  };

  const removeOpenSlot = (slotId: string) => {
    persistOpenSlots(allOpenSlots.filter((s) => s.id !== slotId));
  };

  const clearDayOpenSlots = (date: string) => {
    persistOpenSlots(allOpenSlots.filter((s) => s.date !== date));
  };

  const handlePublishBatchSlots = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchSlotDate || batchSelectedTimes.length === 0) return;
    const additions: OpenSlot[] = batchSelectedTimes.map((t) => ({
      id: makeOpenSlotId(batchSlotDate, t),
      date: batchSlotDate,
      startTime: t,
    }));
    persistOpenSlots([...allOpenSlots, ...additions]);
    setSelectedDate(batchSlotDate);
  };

  const handleCopyDaySlots = (fromDate: string, toDate: string) => {
    if (!fromDate || !toDate || fromDate === toDate) return;
    const source = openSlotsByDate[fromDate] ?? [];
    if (source.length === 0) return;
    const copies: OpenSlot[] = source.map((s) => ({
      id: makeOpenSlotId(toDate, s.startTime),
      date: toDate,
      startTime: s.startTime,
    }));
    persistOpenSlots([...allOpenSlots, ...copies]);
    setCopyFromDate(null);
    setSelectedDate(toDate);
  };

  const copyReminder = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedReminderId(id);
    setTimeout(() => setCopiedReminderId((prev) => (prev === id ? null : prev)), 2400);
  };

  // Block form state
  const [blockDate, setBlockDate] = useState(addDaysISO(todayISO, 2));
  const [blockFullDay, setBlockFullDay] = useState(true);
  const [blockStart, setBlockStart] = useState('14:00');
  const [blockEnd, setBlockEnd] = useState('16:00');
  const [blockReason, setBlockReason] = useState('');

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayISO);
  };

  const activeBookingsByDate = useMemo(() => {
    const map: Record<string, BookingRecord[]> = {};
    for (const bk of bookings) {
      if (
        bk.status !== 'pending_deposit' &&
        bk.status !== 'confirmed' &&
        bk.status !== 'completed'
      ) {
        continue;
      }
      if (!map[bk.date]) map[bk.date] = [];
      map[bk.date].push(bk);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [bookings]);

  const blocksByDate = useMemo(() => {
    const map: Record<string, BlockedPeriod[]> = {};
    for (const blk of blockedPeriods) {
      if (!map[blk.date]) map[blk.date] = [];
      map[blk.date].push(blk);
    }
    return map;
  }, [blockedPeriods]);

  const selectedDayObj = new Date(`${selectedDate}T12:00:00`);
  const selectedDaySchedule = schedule.find((s) => s.dayOfWeek === selectedDayObj.getDay());
  const selectedDayBookings = activeBookingsByDate[selectedDate] ?? [];
  const selectedDayBlocks = blocksByDate[selectedDate] ?? [];
  const selectedDayOpenSlots = openSlotsByDate[selectedDate] ?? [];
  const fullDayBlock = selectedDayBlocks.find((b) => b.fullDay);
  const partialBlocks = selectedDayBlocks.filter((b) => !b.fullDay && b.startTime && b.endTime);

  const timelineHours = useMemo(
    () =>
      Array.from(
        { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
        (_, i) => TIMELINE_START_HOUR + i,
      ),
    [],
  );

  const timelineStartMin = TIMELINE_START_HOUR * 60;
  const timelineEndMin = TIMELINE_END_HOUR * 60;
  const totalTimelinePx = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * HOUR_HEIGHT;

  const toTopPx = (time: string) => {
    const min = Math.max(timelineStartMin, Math.min(timelineEndMin, timeToMinutes(time)));
    return ((min - timelineStartMin) / 60) * HOUR_HEIGHT;
  };

  const toHeightPx = (start: string, end: string) => {
    const s = Math.max(timelineStartMin, timeToMinutes(start));
    const e = Math.min(timelineEndMin, timeToMinutes(end));
    return Math.max(36, ((e - s) / 60) * HOUR_HEIGHT);
  };

  const handleScheduleChange = (dayOfWeek: number, patch: Partial<WorkingDaySchedule>) => {
    const next = schedule.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d));
    onUpdateSchedule(next);
  };

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDate) return;
    onAddBlock({
      date: blockDate,
      fullDay: blockFullDay,
      startTime: blockFullDay ? undefined : blockStart,
      endTime: blockFullDay ? undefined : blockEnd,
      reason: blockReason.trim() || (blockFullDay ? 'Journée bloquée' : 'Créneau indisponible'),
    });
    setBlockReason('');
  };

  // Ordered Monday -> Sunday for iOS Settings / Apple Calendar style
  const orderedSchedule = useMemo(() => {
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order
      .map((dow) => schedule.find((s) => s.dayOfWeek === dow))
      .filter((d): d is WorkingDaySchedule => Boolean(d));
  }, [schedule]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-full bg-[#FAF2F5] border border-black/6 overflow-x-auto max-w-full">
          {[
            { id: 'agenda', label: 'Calendrier' },
            { id: 'slots', label: `Mes créneaux (${upcomingOpenSlots.length})` },
            { id: 'hours', label: 'Horaires auto' },
            { id: 'blocks', label: `Indispos (${blockedPeriods.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubPanel(item.id as 'agenda' | 'slots' | 'hours' | 'blocks')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                subPanel === item.id
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBatchSlotDate(selectedDate >= todayISO ? selectedDate : todayISO);
              setSubPanel('slots');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EBCAD8] bg-[#FCF4F7] text-[#8F425D] text-xs font-medium hover:bg-[#F7E5EE] cursor-pointer transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Créer des créneaux</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRescheduleTarget(null);
              setBookingModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter un RDV</span>
          </button>
        </div>
      </div>

      {/* Full Apple-Style Month Calendar + Apple Day Timeline */}
      {subPanel === 'agenda' && (
        <div className="space-y-5">
          <div className="rounded-[26px] border border-black/8 bg-white overflow-hidden">
            {/* Month Header */}
            <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 capitalize">
                {formatMonthYearFr(viewYear, viewMonth)}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goToday}
                  className="px-3 py-1.5 rounded-full text-xs font-medium text-[#A95E76] hover:bg-[#FAF2F5] cursor-pointer transition-colors"
                >
                  Aujourd’hui
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Mois précédent"
                  className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Mois suivant"
                  className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 px-2 sm:px-4 pb-2 border-b border-black/6">
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[10px] font-medium uppercase tracking-wider text-zinc-400"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Month Grid */}
            <div className="grid grid-cols-7 px-2 sm:px-4 py-2 gap-y-1">
              {monthCells.map((cell) => {
                const isToday = cell.dateISO === todayISO;
                const isSelected = cell.dateISO === selectedDate;
                const dayBks = activeBookingsByDate[cell.dateISO] ?? [];
                const dayBlks = blocksByDate[cell.dateISO] ?? [];
                const dayOpenSlots = openSlotsByDate[cell.dateISO] ?? [];
                const hasPending = dayBks.some((b) => b.status === 'pending_deposit');
                const hasConfirmed = dayBks.some((b) => b.status === 'confirmed');
                const hasOpenSlots = dayOpenSlots.length > 0;
                const hasBlock = dayBlks.length > 0;
                const dObj = new Date(`${cell.dateISO}T12:00:00`);
                const dayClosed = manualSlotsOnly
                  ? !hasOpenSlots
                  : !schedule.find((s) => s.dayOfWeek === dObj.getDay())?.enabled;

                return (
                  <div
                    key={cell.dateISO}
                    className="flex flex-col items-center justify-center py-0.5 border-b border-black/[0.03] last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(cell.dateISO);
                        if (!cell.inCurrentMonth) {
                          setViewYear(dObj.getFullYear());
                          setViewMonth(dObj.getMonth());
                        }
                      }}
                      className={`w-10 h-11 sm:w-12 sm:h-12 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-zinc-900 text-white shadow-sm'
                          : isToday
                          ? 'bg-[#FCF4F7] text-[#A95E76] font-semibold hover:bg-[#F6E6EE]'
                          : !cell.inCurrentMonth
                          ? 'text-zinc-300 hover:bg-zinc-50'
                          : dayClosed
                          ? 'text-zinc-400 hover:bg-zinc-50'
                          : 'text-zinc-900 hover:bg-zinc-100'
                      }`}
                    >
                      <span className="text-sm font-medium leading-none">{cell.dayNumber}</span>
                      <div className="flex items-center gap-0.5 mt-1.5 h-1.5">
                        {hasOpenSlots && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-[#F0B4C9]' : 'bg-[#A95E76]'
                            }`}
                          />
                        )}
                        {hasPending && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-[#F5C563]' : 'bg-[#D68910]'
                            }`}
                          />
                        )}
                        {hasConfirmed && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-[#7CE0A6]' : 'bg-[#1D6B42]'
                            }`}
                          />
                        )}
                        {hasBlock && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-zinc-300' : 'bg-zinc-400'
                            }`}
                          />
                        )}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Minimal Legend */}
            <div className="px-5 py-2.5 border-t border-black/6 bg-[#FCF9FA] flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A95E76]" />
                Créneaux ouverts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D68910]" />
                En attente
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1D6B42]" />
                Confirmé
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                Indisponible
              </span>
            </div>
          </div>

          {/* Selected Day Apple Calendar Vertical Hourly Timeline */}
          <div className="rounded-[26px] border border-black/8 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-black/6 flex flex-wrap items-center justify-between gap-2 bg-[#FCF9FA]">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 capitalize">
                  {formatDateFr(selectedDate)}
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {manualSlotsOnly
                    ? selectedDayOpenSlots.length > 0
                      ? `${selectedDayOpenSlots.length} créneau${
                          selectedDayOpenSlots.length > 1 ? 'x' : ''
                        } ouvert${selectedDayOpenSlots.length > 1 ? 's' : ''} aux clientes`
                      : 'Aucun créneau ouvert — ajoutez vos horaires ci-dessous'
                    : selectedDaySchedule?.enabled
                    ? `Horaires auto : ${selectedDaySchedule.startTime}–${selectedDaySchedule.endTime}${
                        selectedDaySchedule.breakStart && selectedDaySchedule.breakEnd
                          ? ` · Pause ${selectedDaySchedule.breakStart}–${selectedDaySchedule.breakEnd}`
                          : ''
                      }`
                    : 'Jour fermé'}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setRescheduleTarget(null);
                    setBookingModalOpen(true);
                  }}
                  className="text-[11px] font-medium text-zinc-900 hover:underline cursor-pointer"
                >
                  + RDV ce jour
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBlockDate(selectedDate);
                    setSubPanel('blocks');
                  }}
                  className="text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer"
                >
                  + Bloquer ce jour
                </button>
              </div>
            </div>

            {/* Inline Quick Slot Creator for the Selected Day */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-black/6 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A95E76]">
                  Vos créneaux du jour
                </span>
                {selectedDayOpenSlots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => clearDayOpenSlots(selectedDate)}
                    className="text-[11px] text-zinc-400 hover:text-red-600 cursor-pointer"
                  >
                    Tout retirer
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_SLOT_TIMES.map((time) => {
                  const active = selectedDayOpenSlots.some((s) => s.startTime === time);
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => toggleSingleOpenSlot(selectedDate, time)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#A95E76] text-white border-[#A95E76]'
                          : 'bg-[#FCF9FA] text-zinc-700 border-black/10 hover:border-[#D9A7BA] hover:bg-[#FCF3F7]'
                      }`}
                    >
                      {active ? `✓ ${time}` : `+ ${time}`}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="time"
                  value={customSlotTime}
                  onChange={(e) => setCustomSlotTime(e.target.value)}
                  className="rounded-full border border-black/12 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-900 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => addSingleOpenSlot(selectedDate, customSlotTime)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter cet horaire</span>
                </button>
              </div>

              {selectedDayOpenSlots.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedDayOpenSlots.map((slot) => (
                    <span
                      key={slot.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FCF4F7] border border-[#EBCAD8] text-[11px] font-medium text-[#8F425D] tabular-nums"
                    >
                      <span>{slot.startTime}</span>
                      <button
                        type="button"
                        onClick={() => removeOpenSlot(slot.id)}
                        aria-label={`Retirer le créneau ${slot.startTime}`}
                        className="text-[#A95E76] hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* All-day block banner (like Apple Calendar all-day bar) */}
            {fullDayBlock && (
              <div className="px-5 py-2.5 border-b border-black/6 bg-zinc-100 flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-2 text-zinc-700 font-medium">
                  <Ban className="w-3.5 h-3.5 text-zinc-500" />
                  Toute la journée — {fullDayBlock.reason}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveBlock(fullDayBlock.id)}
                  aria-label="Supprimer ce blocage"
                  className="p-1.5 rounded-full text-zinc-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Vertical Hourly Grid */}
            <div className="overflow-x-auto px-3 sm:px-5 py-4">
              <div className="relative min-w-[280px]" style={{ height: `${totalTimelinePx}px` }}>
                {/* Hour ruler lines */}
                {timelineHours.map((hour) => {
                  const top = (hour - TIMELINE_START_HOUR) * HOUR_HEIGHT;
                  return (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 flex items-start pointer-events-none"
                      style={{ top: `${top}px` }}
                    >
                      <span className="w-12 -mt-2 text-[10px] font-medium text-zinc-400 tabular-nums shrink-0">
                        {String(hour).padStart(2, '0')}:00
                      </span>
                      <div className="flex-1 border-t border-black/[0.06]" />
                    </div>
                  );
                })}

                {/* Closed hours shading (auto mode) or open slot markers (manual mode) */}
                {manualSlotsOnly ? (
                  <>
                    {selectedDayOpenSlots.length === 0 && selectedDayBookings.length === 0 && (
                      <div className="absolute left-12 right-0 top-0 bottom-0 bg-zinc-50/75 rounded-xl flex items-center justify-center text-xs text-zinc-400 px-4 text-center">
                        Aucun créneau ouvert ce jour
                      </div>
                    )}
                    {selectedDayOpenSlots.map((slot) => (
                      <div
                        key={`marker-${slot.id}`}
                        className="absolute left-13 right-1 rounded-xl border border-dashed border-[#D9A7BA] bg-[#FCF4F7]/75 px-3 py-1 flex items-center justify-between gap-2 text-[11px]"
                        style={{ top: `${toTopPx(slot.startTime)}px`, height: '32px' }}
                      >
                        <span className="font-medium text-[#8F425D] tabular-nums">
                          {slot.startTime} · Créneau ouvert
                        </span>
                        <button
                          type="button"
                          onClick={() => removeOpenSlot(slot.id)}
                          aria-label={`Supprimer le créneau ${slot.startTime}`}
                          className="text-[#A95E76] hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </>
                ) : !selectedDaySchedule?.enabled ? (
                  <div className="absolute left-12 right-0 top-0 bottom-0 bg-zinc-50/85 rounded-xl flex items-center justify-center text-xs text-zinc-400">
                    Fermé toute la journée
                  </div>
                ) : (
                  <>
                    {selectedDaySchedule.startTime && (
                      <div
                        className="absolute left-12 right-0 top-0 bg-zinc-50/75 pointer-events-none"
                        style={{ height: `${toTopPx(selectedDaySchedule.startTime)}px` }}
                      />
                    )}
                    {selectedDaySchedule.endTime && (
                      <div
                        className="absolute left-12 right-0 bottom-0 bg-zinc-50/75 pointer-events-none"
                        style={{ top: `${toTopPx(selectedDaySchedule.endTime)}px` }}
                      />
                    )}
                    {selectedDaySchedule.breakStart && selectedDaySchedule.breakEnd && (
                      <div
                        className="absolute left-12 right-0 bg-[#FAF2F5]/70 border-y border-dashed border-[#E3C1D0] pointer-events-none flex items-center px-3"
                        style={{
                          top: `${toTopPx(selectedDaySchedule.breakStart)}px`,
                          height: `${toHeightPx(
                            selectedDaySchedule.breakStart,
                            selectedDaySchedule.breakEnd,
                          )}px`,
                        }}
                      >
                        <span className="text-[10px] font-medium text-[#A95E76]">
                          Pause ({selectedDaySchedule.breakStart}–{selectedDaySchedule.breakEnd})
                        </span>
                      </div>
                    )}
                  </>
                )}

                {/* Partial blocked periods */}
                {partialBlocks.map((blk) => (
                  <div
                    key={blk.id}
                    className="absolute left-13 right-1 rounded-xl bg-zinc-200/80 border border-zinc-300/80 px-3 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                    style={{
                      top: `${toTopPx(blk.startTime!)}px`,
                      height: `${toHeightPx(blk.startTime!, blk.endTime!)}px`,
                    }}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-700 truncate">{blk.reason}</p>
                      <p className="text-[10px] text-zinc-500 tabular-nums">
                        {blk.startTime}–{blk.endTime}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBlock(blk.id)}
                      aria-label="Supprimer ce blocage"
                      className="text-zinc-500 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {/* Bookings positioned cleanly by hour */}
                {selectedDayBookings.map((bk) => {
                  const top = toTopPx(bk.startTime);
                  const height = toHeightPx(bk.startTime, bk.endTime);
                  const isPending = bk.status === 'pending_deposit';
                  const isConfirmed = bk.status === 'confirmed';

                  return (
                    <div
                      key={bk.id}
                      className={`absolute left-13 right-1 rounded-xl border-l-4 border px-3 py-2 flex flex-col justify-between overflow-hidden shadow-2xs ${
                        isPending
                          ? 'bg-[#FDF6E7] border-[#EED6AC] border-l-[#D68910]'
                          : isConfirmed
                          ? 'bg-[#EDF9F2] border-[#C1E8D2] border-l-[#1D6B42]'
                          : 'bg-zinc-50 border-black/8 border-l-zinc-400'
                      }`}
                      style={{ top: `${top}px`, height: `${height}px` }}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-zinc-900 tabular-nums">
                              {bk.startTime}–{bk.endTime}
                            </span>
                            <span className="text-xs font-semibold text-zinc-900 truncate">
                              {bk.clientName}
                            </span>
                          </div>
                          {height >= 54 && (
                            <p className="text-[11px] text-zinc-600 truncate mt-0.5">
                              {bk.serviceName} · {formatPrice(bk.totalPrice)}
                            </p>
                          )}
                        </div>
                        <div className="hidden sm:block shrink-0">
                          <StatusBadge status={bk.status} />
                        </div>
                      </div>

                      {height >= 64 && (isPending || isConfirmed) && (
                        <div className="flex items-center gap-2 pt-1">
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => onValidate(bk.id)}
                              className="px-3 py-1 rounded-full bg-[#1D6B42] text-white text-[10px] font-medium cursor-pointer"
                            >
                              Valider
                            </button>
                          )}
                          {isConfirmed && (
                            <button
                              type="button"
                              onClick={() => onComplete(bk.id)}
                              className="px-3 py-1 rounded-full bg-zinc-900 text-white text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Terminer (+1 pt)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clean per-booking actions list (Reschedule, 24h Reminder, Validate, Complete, Inspo photo) */}
            {selectedDayBookings.length > 0 && (
              <div className="border-t border-black/6 divide-y divide-black/6 bg-[#FCF9FA]/60">
                {selectedDayBookings.map((bk) => {
                  const isPending = bk.status === 'pending_deposit';
                  const isConfirmed = bk.status === 'confirmed';
                  const showReminder = reminderBookingId === bk.id;
                  const reminderText = buildClientReminderMessage(bk, settings);
                  const isCopied = copiedReminderId === bk.id;

                  return (
                    <div key={`action-${bk.id}`} className="p-4 sm:px-5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-zinc-900 tabular-nums">
                              {bk.startTime}–{bk.endTime}
                            </span>
                            <span className="font-semibold text-zinc-900">{bk.clientName}</span>
                            <StatusBadge status={bk.status} />
                          </div>
                          <p className="text-zinc-600">
                            {bk.serviceName}
                            {bk.addonNames.length ? ` + ${bk.addonNames.join(', ')}` : ''} ·{' '}
                            <span className="tabular-nums font-medium text-zinc-800">
                              {formatPrice(bk.totalPrice)}
                            </span>
                          </p>
                          {(bk.clientPhone || bk.clientInstagram) && (
                            <p className="text-[11px] text-zinc-500">
                              {[bk.clientPhone, bk.clientInstagram].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {bk.inspirationImage && (
                            <button
                              type="button"
                              onClick={() => setZoomImage(bk.inspirationImage!)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-black/12 bg-white text-[11px] font-medium text-zinc-700 hover:bg-[#FCF3F7] cursor-pointer"
                            >
                              <ImageIcon className="w-3 h-3 text-[#A95E76]" />
                              <span>Inspo</span>
                            </button>
                          )}
                          {(isPending || isConfirmed) && (
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleTarget(bk);
                                setBookingModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-black/12 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                            >
                              <CalendarClock className="w-3 h-3 text-[#A95E76]" />
                              <span>Déplacer</span>
                            </button>
                          )}
                          {isConfirmed && (
                            <button
                              type="button"
                              onClick={() =>
                                setReminderBookingId((prev) => (prev === bk.id ? null : bk.id))
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${
                                showReminder
                                  ? 'bg-[#FCF4F7] border-[#D9A7BA] text-[#8F425D]'
                                  : 'bg-white border-black/12 text-zinc-700 hover:bg-[#FCF3F7]'
                              }`}
                            >
                              <Bell className="w-3 h-3 text-[#A95E76]" />
                              <span>Rappel 24h</span>
                            </button>
                          )}
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => onValidate(bk.id)}
                              className="px-3 py-1.5 rounded-full bg-[#1D6B42] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Valider
                            </button>
                          )}
                          {isConfirmed && (
                            <button
                              type="button"
                              onClick={() => onComplete(bk.id)}
                              className="px-3 py-1.5 rounded-full bg-zinc-900 text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Terminer</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {showReminder && (
                        <div className="rounded-2xl bg-white border border-[#E7C9D6] p-3.5 space-y-2.5">
                          <pre className="text-xs text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed">
                            {reminderText}
                          </pre>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void copyReminder(bk.id, reminderText)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-900 text-white text-[11px] font-medium cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{isCopied ? 'Copié' : 'Copier'}</span>
                            </button>
                            {bk.clientPhone && (
                              <a
                                href={buildClientSmsHref(reminderText, bk.clientPhone)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-black/12 bg-white text-[11px] font-medium text-zinc-800 hover:bg-[#FCF3F7]"
                              >
                                <Phone className="w-3 h-3 text-[#A95E76]" />
                                <span>SMS</span>
                              </a>
                            )}
                            {bk.clientInstagram && (
                              <a
                                href={buildInstagramUrl(bk.clientInstagram)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => void copyReminder(bk.id, reminderText)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-black/12 bg-white text-[11px] font-medium text-zinc-800 hover:bg-[#FCF3F7]"
                              >
                                <Instagram className="w-3 h-3 text-[#A95E76]" />
                                <span>Instagram</span>
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <AgendaBookingModal
        open={bookingModalOpen}
        defaultDate={selectedDate}
        defaultDeposit={settings.rules.depositAmount}
        services={services}
        addons={addons}
        rescheduleTarget={rescheduleTarget}
        onClose={() => {
          setBookingModalOpen(false);
          setRescheduleTarget(null);
        }}
        onCreateManual={(payload) => {
          onCreateManualBooking(payload);
          setSelectedDate(payload.date);
        }}
        onReschedule={(bookingId, newDate, newStartTime) => {
          onRescheduleBooking(bookingId, newDate, newStartTime);
          setSelectedDate(newDate);
        }}
      />

      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div className="relative max-w-lg w-full">
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Fermer l’image"
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white text-zinc-900 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomImage}
              alt="Photo d’inspiration cliente"
              className="w-full max-h-[80vh] object-contain rounded-2xl bg-white"
            />
          </div>
        </div>
      )}

      {/* Dedicated Manual Open Slots Manager */}
      {subPanel === 'slots' && (
        <div className="space-y-5">
          <div className="rounded-[24px] border border-black/8 bg-white p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-zinc-900">
                Je crée mes créneaux manuellement
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {manualSlotsOnly
                  ? 'Actif — les clientes voient uniquement les dates et horaires que vous publiez ci-dessous.'
                  : 'Désactivé — les créneaux sont générés automatiquement selon vos horaires types.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={manualSlotsOnly}
              aria-label="Activer le mode créneaux manuels"
              onClick={() => onUpdateSettings({ manualSlotsOnly: !manualSlotsOnly })}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                manualSlotsOnly ? 'bg-[#A95E76]' : 'bg-zinc-200'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  manualSlotsOnly ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <form
            onSubmit={handlePublishBatchSlots}
            className="rounded-[24px] border border-black/8 bg-white p-5 space-y-4"
          >
            <div>
              <h3 className="font-display text-2xl text-zinc-900">Ouvrir des créneaux</h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Choisissez une date, sélectionnez un ou plusieurs horaires puis publiez en ligne.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-medium text-zinc-700">Date</span>
                <input
                  type="date"
                  value={batchSlotDate}
                  onChange={(e) => setBatchSlotDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                />
              </label>
              <div className="block">
                <span className="font-medium text-zinc-700 block">Horaire personnalisé</span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="time"
                    value={batchCustomTime}
                    onChange={(e) => setBatchCustomTime(e.target.value)}
                    className="flex-1 rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!batchCustomTime) return;
                      setBatchSelectedTimes((prev) =>
                        prev.includes(batchCustomTime)
                          ? prev
                          : [...prev, batchCustomTime].sort(),
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl border border-black/12 bg-[#FCF4F7] text-[#8F425D] font-medium hover:bg-[#F7E5EE] cursor-pointer"
                  >
                    + Ajouter
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-700 block">
                Horaires sélectionnés ({batchSelectedTimes.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...QUICK_SLOT_TIMES, ...batchSelectedTimes]))
                  .sort()
                  .map((time) => {
                    const selected = batchSelectedTimes.includes(time);
                    return (
                      <button
                        key={time}
                        type="button"
                        onClick={() =>
                          setBatchSelectedTimes((prev) =>
                            prev.includes(time)
                              ? prev.filter((t) => t !== time)
                              : [...prev, time].sort(),
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-medium tabular-nums border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-black/12 hover:bg-[#FCF3F7]'
                        }`}
                      >
                        {time}
                      </button>
                    );
                  })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!batchSlotDate || batchSelectedTimes.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#A95E76] text-white text-xs font-medium hover:bg-[#934D64] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                Publier {batchSelectedTimes.length} créneau
                {batchSelectedTimes.length > 1 ? 'x' : ''}
              </span>
            </button>
          </form>

          <div className="rounded-[24px] border border-black/8 bg-white overflow-hidden divide-y divide-black/6">
            {upcomingOpenDates.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500 text-center">
                Aucun créneau à venir pour le moment. Utilisez le formulaire ci-dessus pour ouvrir
                vos disponibilités.
              </p>
            ) : (
              upcomingOpenDates.map((date) => {
                const slots = openSlotsByDate[date] ?? [];
                const isCopying = copyFromDate === date;
                return (
                  <div key={date} className="p-4 sm:px-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-zinc-900 capitalize">
                          {formatDateFr(date)}
                        </p>
                        <p className="text-[11px] text-zinc-500 tabular-nums">
                          {slots.length} créneau{slots.length > 1 ? 'x' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCopyFromDate(isCopying ? null : date);
                            setCopyToDate(addDaysISO(date, 7));
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-black/12 text-[11px] font-medium text-zinc-700 hover:bg-[#FCF3F7] cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-[#A95E76]" />
                          <span>Copier vers…</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => clearDayOpenSlots(date)}
                          aria-label={`Supprimer tous les créneaux du ${date}`}
                          className="p-2 rounded-full text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {slots.map((slot) => (
                        <span
                          key={slot.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FCF4F7] border border-[#EBCAD8] text-xs font-medium text-[#8F425D] tabular-nums"
                        >
                          <span>{slot.startTime}</span>
                          <button
                            type="button"
                            onClick={() => removeOpenSlot(slot.id)}
                            aria-label={`Supprimer ${slot.startTime}`}
                            className="text-[#A95E76] hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    {isCopying && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="date"
                          value={copyToDate}
                          onChange={(e) => setCopyToDate(e.target.value)}
                          className="rounded-xl border border-black/12 px-3 py-1.5 text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyDaySlots(date, copyToDate)}
                          className="px-3.5 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                        >
                          Dupliquer
                        </button>
                        <button
                          type="button"
                          onClick={() => setCopyFromDate(null)}
                          className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Apple / iOS Settings Style Recurring Hours Editor */}
      {subPanel === 'hours' && (
        <div className="space-y-4">
          {manualSlotsOnly && (
            <div className="rounded-2xl border border-[#EBCAD8] bg-[#FCF4F7] px-4 py-3 text-xs text-[#8F425D]">
              Le mode <strong>créneaux manuels</strong> est actif : vos clientes voient uniquement
              les horaires ajoutés dans « Mes créneaux ».
            </div>
          )}
          <div className="rounded-[26px] border border-black/8 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-black/6 bg-[#FCF9FA] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Horaires automatiques</h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Utilisés uniquement si vous désactivez la création manuelle de créneaux.
                </p>
              </div>
            </div>

            <div className="divide-y divide-black/6">
              {orderedSchedule.map((day) => (
                <div
                  key={day.dayOfWeek}
                  className="px-5 py-4 flex flex-col gap-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-zinc-900 min-w-[84px]">
                        {day.label}
                      </span>
                      {day.enabled ? (
                        <span className="text-xs text-[#A95E76] font-medium tabular-nums">
                          {day.startTime} – {day.endTime}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-400">Fermé</span>
                      )}
                    </div>

                    {/* iOS-style switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={day.enabled}
                      aria-label={`Ouvrir ${day.label}`}
                      onClick={() =>
                        handleScheduleChange(day.dayOfWeek, { enabled: !day.enabled })
                      }
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                        day.enabled ? 'bg-[#A95E76]' : 'bg-zinc-200'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          day.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {day.enabled && (
                    <div className="flex flex-wrap items-center gap-2.5 pl-0 sm:pl-[96px] text-xs">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
                          Ouverture
                        </span>
                        <input
                          type="time"
                          value={day.startTime}
                          onChange={(e) =>
                            handleScheduleChange(day.dayOfWeek, { startTime: e.target.value })
                          }
                          className="bg-transparent font-medium text-zinc-900 tabular-nums focus:outline-none cursor-pointer"
                        />
                        <span className="text-zinc-400">–</span>
                        <input
                          type="time"
                          value={day.endTime}
                          onChange={(e) =>
                            handleScheduleChange(day.dayOfWeek, { endTime: e.target.value })
                          }
                          className="bg-transparent font-medium text-zinc-900 tabular-nums focus:outline-none cursor-pointer"
                        />
                      </div>

                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCF4F7] px-3 py-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-[#A95E76] font-medium">
                          Pause
                        </span>
                        <input
                          type="time"
                          value={day.breakStart ?? ''}
                          onChange={(e) =>
                            handleScheduleChange(day.dayOfWeek, {
                              breakStart: e.target.value || undefined,
                            })
                          }
                          className="bg-transparent font-medium text-zinc-900 tabular-nums focus:outline-none cursor-pointer"
                        />
                        <span className="text-zinc-400">–</span>
                        <input
                          type="time"
                          value={day.breakEnd ?? ''}
                          onChange={(e) =>
                            handleScheduleChange(day.dayOfWeek, {
                              breakEnd: e.target.value || undefined,
                            })
                          }
                          className="bg-transparent font-medium text-zinc-900 tabular-nums focus:outline-none cursor-pointer"
                        />
                        {(day.breakStart || day.breakEnd) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleScheduleChange(day.dayOfWeek, {
                                breakStart: undefined,
                                breakEnd: undefined,
                              })
                            }
                            aria-label="Retirer la pause"
                            className="text-zinc-400 hover:text-zinc-700 ml-1 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Manual Blocked Slots / Full Days */}
      {subPanel === 'blocks' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddBlock}
            className="rounded-[24px] border border-black/8 bg-white p-5 space-y-4"
          >
            <h3 className="font-display text-2xl text-zinc-900">Bloquer une indisponibilité</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="block">
                <span className="text-zinc-600 font-medium">Date</span>
                <input
                  type="date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-zinc-600 font-medium">Motif</span>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Ex. Congés, rendez-vous médical, formation…"
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>

              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs text-zinc-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={blockFullDay}
                    onChange={(e) => setBlockFullDay(e.target.checked)}
                    className="accent-[#A95E76] w-4 h-4"
                  />
                  <span>Journée entière</span>
                </label>
              </div>
            </div>

            {!blockFullDay && (
              <div className="flex items-center gap-3 text-xs">
                <input
                  type="time"
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  className="rounded-xl border border-black/12 px-3 py-2"
                />
                <span className="text-zinc-400">à</span>
                <input
                  type="time"
                  value={blockEnd}
                  onChange={(e) => setBlockEnd(e.target.value)}
                  className="rounded-xl border border-black/12 px-3 py-2"
                />
              </div>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter l’indisponibilité</span>
            </button>
          </form>

          <div className="rounded-[24px] border border-black/8 bg-white divide-y divide-black/6 overflow-hidden">
            {blockedPeriods.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500 text-center">
                Aucune indisponibilité enregistrée.
              </p>
            ) : (
              blockedPeriods.map((blk) => (
                <div
                  key={blk.id}
                  className="p-4 flex items-center justify-between gap-4 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3">
                    <CalendarDays className="w-4 h-4 text-[#A95E76] shrink-0" />
                    <div>
                      <p className="font-medium text-zinc-900 capitalize">
                        {formatDateFr(blk.date)} ·{' '}
                        {blk.fullDay ? 'Journée entière' : `${blk.startTime}–${blk.endTime}`}
                      </p>
                      <p className="text-xs text-zinc-500">{blk.reason}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveBlock(blk.id)}
                    aria-label="Supprimer ce blocage"
                    className="p-2 rounded-full text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
