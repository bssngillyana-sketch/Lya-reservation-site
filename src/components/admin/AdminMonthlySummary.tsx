import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BookingRecord } from '../../types/salon';
import { formatPrice } from '../../lib/availability';
import {
  computeMonthlySummary,
  formatMonthLabelFr,
  shiftYearMonth,
} from '../../lib/bookingExtras';

interface AdminMonthlySummaryProps {
  bookings: BookingRecord[];
  pendingTotalCount: number;
  clientsCount: number;
}

export function AdminMonthlySummary({
  bookings,
  pendingTotalCount,
  clientsCount,
}: AdminMonthlySummaryProps) {
  const [yearMonth, setYearMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const summary = useMemo(
    () => computeMonthlySummary(bookings, yearMonth),
    [bookings, yearMonth],
  );

  const monthLabel = useMemo(() => formatMonthLabelFr(yearMonth), [yearMonth]);

  return (
    <section
      aria-label="Tableau mensuel du studio"
      className="rounded-[24px] border border-black/8 bg-white overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-black/6 bg-[#FCF9FA] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-700">
            Bilan mensuel
          </h2>
          {pendingTotalCount > 0 && (
            <span className="text-[11px] font-medium text-[#A95E76]">
              {pendingTotalCount} action{pendingTotalCount > 1 ? 's' : ''} en attente
            </span>
          )}
          <span className="text-[11px] text-zinc-400">·</span>
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {clientsCount} cliente{clientsCount > 1 ? 's' : ''}
          </span>
        </div>

        <div className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setYearMonth((m) => shiftYearMonth(m, -1))}
            aria-label="Mois précédent"
            className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2.5 text-xs font-medium text-zinc-900 capitalize min-w-[122px] text-center whitespace-nowrap">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setYearMonth((m) => shiftYearMonth(m, 1))}
            aria-label="Mois suivant"
            className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-black/6">
        <div className="px-5 py-4">
          <p className="text-[11px] text-zinc-500">RDV du mois</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-1">
            {summary.totalCount}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {summary.confirmedCount + summary.completedCount} validé
            {summary.confirmedCount + summary.completedCount > 1 ? 's' : ''}
            {summary.pendingCount > 0 ? ` · ${summary.pendingCount} en attente` : ''}
          </p>
        </div>

        <div className="px-5 py-4 border-l border-black/6">
          <p className="text-[11px] text-zinc-500">Acomptes reçus</p>
          <p className="font-display text-3xl text-[#1D6B42] leading-tight tabular-nums mt-1">
            {formatPrice(summary.depositsReceived)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {summary.depositsPending > 0
              ? `+ ${formatPrice(summary.depositsPending)} en attente`
              : 'Aucun acompte en attente'}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-[11px] text-zinc-500">CA prévu</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-1">
            {formatPrice(summary.projectedRevenue)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {summary.realizedRevenue > 0
              ? `${formatPrice(summary.realizedRevenue)} déjà réalisé`
              : 'Confirmés, en attente et terminés'}
          </p>
        </div>

        <div className="px-5 py-4 border-l border-black/6">
          <p className="text-[11px] text-zinc-500">Reste à encaisser</p>
          <p className="font-display text-3xl text-[#A95E76] leading-tight tabular-nums mt-1">
            {formatPrice(summary.remainingToCollect)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Solde sur place (confirmés)
          </p>
        </div>
      </div>
    </section>
  );
}
