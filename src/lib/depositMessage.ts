import { BookingRecord } from '../types/salon';
import { formatDateFr, formatPrice } from './availability';

export function buildDepositMessage(
  booking: Pick<
    BookingRecord,
    'reference' | 'clientName' | 'serviceName' | 'date' | 'startTime' | 'depositAmount'
  >,
  brandName = 'Art by Lya',
): string {
  const firstName = booking.clientName.trim().split(/\s+/)[0] || 'Cliente';
  const dateLabel = formatDateFr(booking.date);
  return (
    `Bonjour ${brandName} ! C'est ${firstName} ✨ ` +
    `Je viens de réserver « ${booking.serviceName} » le ${dateLabel} à ${booking.startTime} ` +
    `(réf. ${booking.reference}). ` +
    `Je souhaite régler l'acompte de ${formatPrice(booking.depositAmount)} pour valider mon créneau.`
  );
}

export function buildSmsHref(message: string, studioPhone?: string): string {
  const digits = (studioPhone ?? '').replace(/[^\d+]/g, '');
  const encodedBody = encodeURIComponent(message);
  return digits ? `sms:${digits}?&body=${encodedBody}` : `sms:?&body=${encodedBody}`;
}

export function filterClientOwnedBookings(
  bookings: BookingRecord[],
  ownerUid: string,
): BookingRecord[] {
  if (!ownerUid) return [];
  return bookings.filter((b) => b.ownerUid === ownerUid);
}

export function computeClientLoyaltyPoints(
  clientBookings: BookingRecord[],
  loyaltyTarget: number,
): { points: number; completedCount: number; rewardUnlocked: boolean } {
  const safeTarget = Math.max(1, loyaltyTarget);
  const completedCount = clientBookings.filter((b) => b.status === 'completed').length;
  const rewardsUsed = clientBookings.filter(
    (b) => b.loyaltyRewardUsed && b.status !== 'declined' && b.status !== 'cancelled',
  ).length;
  const points = Math.max(0, completedCount - rewardsUsed * safeTarget);
  return {
    points,
    completedCount,
    rewardUnlocked: points >= safeTarget,
  };
}
