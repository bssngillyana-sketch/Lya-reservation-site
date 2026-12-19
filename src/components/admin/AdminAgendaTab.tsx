import { useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BlockedPeriod,
  BookingRecord,
  WorkingDaySchedule,
} from '../../types/salon';
import {
  addDaysISO,
  buildMonthGrid,
  formatDateFr,
  formatDateISO,
  formatDuration,
  formatMonthYearFr,
  formatPrice,
  timeToMinutes,
} from '../../lib/availability';
import { StatusBadge } from '../StatusBadge';

interface AdminAgendaTabProps {
  bookings: BookingRecord[];
  schedule: WorkingDaySchedule[];
  blockedPeriods: BlockedPeriod[];
  onValidate: (bookingId: string) => void;
  onComplete: (bookingId: string) => void;
  onUpdateSchedule: (schedule: WorkingDaySchedule[]) => void;
  onAddBlock: (block: Omit<BlockedPeriod, 'id'>) => void;
  onRemoveBlock: (blockId: string) => void;
}

const TIMELINE_START_HOUR = 8;
const TIMELINE_END_HOUR = 21;
const HOUR_HEIGHT = 56; // px per hour

export function AdminAgendaTab({
  bookings,
  schedule,
  blockedPeriods,
  onValidate,
  onComplete,
  onUpdateSchedule,
  onAddBlock,
  onRemoveBlock,
}: AdminAgendaTabProps) {
  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => formatDateISO(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [subPanel, setSubPanel] = useState<'agenda' | 'hours' | 'blocks'>('agenda');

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
        <div className="inline-flex items-center p-1 rounded-full bg-[#FAF2F5] border border-black/6">
          {[
            { id: 'agenda', label: 'Calendrier' },
            { id: 'hours', label: 'Horaires' },
            { id: 'blocks', label: `Indispos (${blockedPeriods.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubPanel(item.id as 'agenda' | 'hours' | 'blocks')}
              className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                subPanel === item.id
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {item.label}
            </button>
          ))}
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
                const hasPending = dayBks.some((b) => b.status === 'pending_deposit');
                const hasConfirmed = dayBks.some((b) => b.status === 'confirmed');
                const hasBlock = dayBlks.length > 0;
                const dObj = new Date(`${cell.dateISO}T12:00:00`);
                const dayClosed = !schedule.find((s) => s.dayOfWeek === dObj.getDay())?.enabled;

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
                  {selectedDaySchedule?.enabled
                    ? `Ouvert : ${selectedDaySchedule.startTime}–${selectedDaySchedule.endTime}${
                        selectedDaySchedule.breakStart && selectedDaySchedule.breakEnd
                          ? ` · Pause ${selectedDaySchedule.breakStart}–${selectedDaySchedule.breakEnd}`
                          : ''
                      }`
                    : 'Jour fermé'}
                </p>
              </div>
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

                {/* Closed hours subtle shading (before open / after close) */}
                {!selectedDaySchedule?.enabled ? (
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
          </div>
        </div>
      )}

      {/* Apple / iOS Settings Style Recurring Hours Editor */}
      {subPanel === 'hours' && (
        <div className="space-y-4">
          <div className="rounded-[26px] border border-black/8 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-black/6 bg-[#FCF9FA] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Horaires d’ouverture</h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Modifiez vos créneaux types et pauses — le calendrier client se met à jour en
                  direct.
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
