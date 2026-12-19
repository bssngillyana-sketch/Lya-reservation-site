import { BookingStatus } from '../types/salon';

const STATUS_META: Record<BookingStatus, { label: string; className: string }> = {
  pending_deposit: {
    label: 'En attente de validation',
    className: 'bg-[#FDF3E3] text-[#8F5B12] border-[#EED6AC]',
  },
  confirmed: {
    label: 'Confirmé',
    className: 'bg-[#E9F7EF] text-[#1D6B42] border-[#C1E8D2]',
  },
  completed: {
    label: 'Terminé',
    className: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  },
  declined: {
    label: 'Refusé',
    className: 'bg-[#FDECEF] text-[#9E2A43] border-[#F6C8D2]',
  },
  cancelled: {
    label: 'Annulé',
    className: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  },
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
