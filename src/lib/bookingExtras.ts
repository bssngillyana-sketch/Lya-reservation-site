import { BookingRecord, ClientCRM, StudioSettings } from '../types/salon';
import { formatDateFr, formatPrice } from './availability';

export function buildClientConfirmationMessage(
  booking: BookingRecord,
  settings: Pick<StudioSettings, 'brandName' | 'secretAddress' | 'addressAreaHint'>,
): string {
  const firstName = booking.clientName.trim().split(/\s+/)[0] || 'belle';
  const remaining = Math.max(0, booking.totalPrice - booking.depositAmount);
  const address =
    booking.unlockedAddress?.trim() ||
    settings.secretAddress?.trim() ||
    settings.addressAreaHint?.trim() ||
    '';

  const lines = [
    `Coucou ${firstName} ! ✨`,
    `Ton rendez-vous chez ${settings.brandName} est bien confirmé (réf. ${booking.reference}).`,
    `💅 ${booking.serviceName}${booking.addonNames.length ? ` + ${booking.addonNames.join(', ')}` : ''}`,
    `📅 ${formatDateFr(booking.date)} de ${booking.startTime} à ${booking.endTime}`,
    `💳 Acompte reçu : ${formatPrice(booking.depositAmount)} · Reste sur place : ${formatPrice(remaining)}`,
  ];

  if (address && !address.startsWith('À renseigner')) {
    lines.push(`📍 Adresse : ${address}`);
  }
  lines.push('Hâte de te recevoir !');
  return lines.join('\n');
}

export function buildClientReminderMessage(
  booking: BookingRecord,
  settings: Pick<StudioSettings, 'brandName' | 'secretAddress' | 'addressAreaHint'>,
): string {
  const firstName = booking.clientName.trim().split(/\s+/)[0] || 'belle';
  const remaining = Math.max(0, booking.totalPrice - booking.depositAmount);
  const address =
    booking.unlockedAddress?.trim() ||
    settings.secretAddress?.trim() ||
    settings.addressAreaHint?.trim() ||
    '';

  const lines = [
    `Coucou ${firstName} ! Petit rappel pour ton rendez-vous chez ${settings.brandName} 💅`,
    `📅 ${formatDateFr(booking.date)} à ${booking.startTime} (${booking.serviceName})`,
    `💳 Reste à régler sur place : ${formatPrice(remaining)}`,
  ];

  if (booking.status === 'confirmed' && address && !address.startsWith('À renseigner')) {
    lines.push(`📍 Adresse : ${address}`);
  }
  lines.push('Merci d’arriver à l’heure (et de me prévenir en cas d’imprévu). À très vite ! ✨');
  return lines.join('\n');
}

export function sanitizePaymentLink(raw?: string): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildClientSmsHref(message: string, clientPhone?: string): string {
  const cleaned = (clientPhone ?? '').replace(/[^\d+]/g, '');
  const encoded = encodeURIComponent(message);
  return cleaned ? `sms:${cleaned}?body=${encoded}` : `sms:?body=${encoded}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsLocalDateTime(dateISO: string, timeHHMM: string): string {
  const d = dateISO.replace(/-/g, '');
  const t = timeHHMM.replace(/:/g, '').slice(0, 4).padEnd(4, '0');
  return `${d}T${t}00`;
}

function toIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

export function generateBookingIcs(
  booking: BookingRecord,
  settings: Pick<StudioSettings, 'brandName' | 'secretAddress' | 'addressAreaHint'>,
  now: Date = new Date(),
): string {
  const isConfirmed = booking.status === 'confirmed';
  const remaining = Math.max(0, booking.totalPrice - booking.depositAmount);
  const rawAddress = isConfirmed
    ? booking.unlockedAddress?.trim() || settings.secretAddress?.trim() || ''
    : '';
  const location =
    rawAddress && !rawAddress.startsWith('À renseigner')
      ? rawAddress
      : settings.addressAreaHint || 'Val-d’Oise (95)';

  const summaryPrefix = isConfirmed ? '' : '[En attente] ';
  const summary = `${summaryPrefix}${settings.brandName} — ${booking.serviceName}`;

  const descParts = [
    `Référence : ${booking.reference}`,
    `Prestation : ${booking.serviceName}`,
    booking.addonNames.length ? `Options : ${booking.addonNames.join(', ')}` : '',
    isConfirmed
      ? `Acompte reçu : ${formatPrice(booking.depositAmount)} · Reste à régler sur place : ${formatPrice(remaining)}`
      : `Acompte attendu : ${formatPrice(booking.depositAmount)} · Adresse envoyée après validation`,
    booking.notes ? `Note : ${booking.notes}` : '',
  ].filter(Boolean);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeIcsText(settings.brandName)}//Reservation//FR`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@artbylya`,
    `DTSTAMP:${toIcsUtcStamp(now)}`,
    `DTSTART:${toIcsLocalDateTime(booking.date, booking.startTime)}`,
    `DTEND:${toIcsLocalDateTime(booking.date, booking.endTime)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
    `STATUS:${isConfirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadBookingIcs(
  booking: BookingRecord,
  settings: Pick<StudioSettings, 'brandName' | 'secretAddress' | 'addressAreaHint'>,
): void {
  const icsContent = generateBookingIcs(booking, settings);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `rdv-${booking.reference.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'lya'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface MonthlySummary {
  month: string; // YYYY-MM
  totalCount: number;
  pendingCount: number;
  confirmedCount: number;
  completedCount: number;
  depositsReceived: number;
  depositsPending: number;
  projectedRevenue: number;
  realizedRevenue: number;
  remainingToCollect: number;
}

export function computeMonthlySummary(bookings: BookingRecord[], yearMonth: string): MonthlySummary {
  let pendingCount = 0;
  let confirmedCount = 0;
  let completedCount = 0;
  let depositsReceived = 0;
  let depositsPending = 0;
  let projectedRevenue = 0;
  let realizedRevenue = 0;
  let remainingToCollect = 0;

  for (const b of bookings) {
    if (!b.date || !b.date.startsWith(yearMonth)) continue;
    if (b.status === 'declined' || b.status === 'cancelled') continue;

    if (b.status === 'pending_deposit') {
      pendingCount += 1;
      depositsPending += b.depositAmount;
      projectedRevenue += b.totalPrice;
    } else if (b.status === 'confirmed') {
      confirmedCount += 1;
      depositsReceived += b.depositAmount;
      projectedRevenue += b.totalPrice;
      remainingToCollect += Math.max(0, b.totalPrice - b.depositAmount);
    } else if (b.status === 'completed') {
      completedCount += 1;
      depositsReceived += b.depositAmount;
      projectedRevenue += b.totalPrice;
      realizedRevenue += b.totalPrice;
    }
  }

  return {
    month: yearMonth,
    totalCount: pendingCount + confirmedCount + completedCount,
    pendingCount,
    confirmedCount,
    completedCount,
    depositsReceived,
    depositsPending,
    projectedRevenue,
    realizedRevenue,
    remainingToCollect,
  };
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabelFr(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

const DEMO_BOOKING_IDS = new Set([
  'bk-pending-1',
  'bk-pending-2',
  'bk-confirmed-1',
  'bk-confirmed-2',
  'bk-completed-1',
  'bk-completed-2',
]);

/**
 * Merges stored CRM client records with real bookings received from Firestore
 * so every real client appears automatically in Admin -> CRM even when local storage is empty.
 */
export function deriveClientsWithBookings(
  storedClients: ClientCRM[],
  bookings: BookingRecord[],
): ClientCRM[] {
  const byId = new Map<string, ClientCRM>();
  for (const c of storedClients) {
    byId.set(c.id, c);
  }
  for (const b of bookings) {
    if (!b.clientId || DEMO_BOOKING_IDS.has(b.id)) continue;
    const existing = byId.get(b.clientId);
    if (!existing) {
      byId.set(b.clientId, {
        id: b.clientId,
        name: b.clientName || 'Cliente',
        phone: b.clientPhone || '',
        instagram: b.clientInstagram || '',
        loyaltyPoints: b.status === 'completed' ? 1 : 0,
        completedVisits: b.status === 'completed' ? 1 : 0,
        privateNotes: '',
        createdAt: b.createdAt || new Date().toISOString(),
      });
    } else if (!existing.phone && b.clientPhone) {
      byId.set(b.clientId, { ...existing, phone: b.clientPhone });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
