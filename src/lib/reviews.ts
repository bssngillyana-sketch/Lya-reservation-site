import { BookingRecord, NailCategory, ReviewRecord } from '../types/salon';

export const REVIEW_LIMITS = {
  authorNameMin: 2,
  authorNameMax: 60,
  serviceNameMin: 2,
  serviceNameMax: 100,
  commentMin: 10,
  commentMax: 500,
  replyMax: 300,
  maxHighlights: 3,
  highlightMaxLen: 40,
  ratingMin: 1,
  ratingMax: 5,
} as const;

export const REVIEW_HIGHLIGHT_OPTIONS: string[] = [
  'Tenue impeccable',
  'Travail minutieux',
  'Douceur & hygiène',
  'Nail art fidèle',
  'Accueil chaleureux',
];

export interface ReviewStats {
  average: number;
  total: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ReviewValidationResult {
  valid: boolean;
  errors: {
    rating?: string;
    comment?: string;
    authorName?: string;
    booking?: string;
  };
  sanitized?: {
    rating: number;
    comment: string;
    authorName: string;
    highlights: string[];
  };
}

/**
 * Formats a client full name into a privacy-friendly display name (e.g. "Chloé Martin" -> "Chloé M.").
 */
export function formatPublicAuthorName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Cliente';
  // Already formatted as "Prénom X."
  if (/^[^\s]+\s+[^\s]\.$/.test(cleaned)) {
    return cleaned.slice(0, REVIEW_LIMITS.authorNameMax);
  }
  const parts = cleaned.split(' ');
  const first = parts[0];
  if (parts.length === 1) {
    return first.slice(0, REVIEW_LIMITS.authorNameMax);
  }
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase();
  return `${first} ${lastInitial}.`.slice(0, REVIEW_LIMITS.authorNameMax);
}

/**
 * Validates and sanitizes incoming review payload against blueprint limits.
 */
export function validateReviewInput(input: {
  rating: number;
  comment: string;
  authorName: string;
  highlights?: string[];
  bookingStatus?: BookingRecord['status'];
}): ReviewValidationResult {
  const errors: ReviewValidationResult['errors'] = {};

  if (input.bookingStatus && input.bookingStatus !== 'completed') {
    errors.booking = 'Seules les prestations terminées peuvent recevoir un avis vérifié.';
  }

  const numericRating = Number(input.rating);
  if (
    !Number.isInteger(numericRating) ||
    numericRating < REVIEW_LIMITS.ratingMin ||
    numericRating > REVIEW_LIMITS.ratingMax
  ) {
    errors.rating = 'Veuillez choisir une note entre 1 et 5 étoiles.';
  }

  const cleanComment = input.comment.trim().replace(/\s+/g, ' ');
  if (cleanComment.length < REVIEW_LIMITS.commentMin) {
    errors.comment = `Écrivez au moins ${REVIEW_LIMITS.commentMin} caractères pour aider les nouvelles clientes.`;
  } else if (cleanComment.length > REVIEW_LIMITS.commentMax) {
    errors.comment = `Votre avis ne peut pas dépasser ${REVIEW_LIMITS.commentMax} caractères.`;
  }

  const publicName = formatPublicAuthorName(input.authorName);
  if (publicName.length < REVIEW_LIMITS.authorNameMin) {
    errors.authorName = 'Veuillez indiquer un prénom valide.';
  }

  const allowedSet = new Set(REVIEW_HIGHLIGHT_OPTIONS);
  const cleanHighlights = (input.highlights ?? [])
    .map((h) => h.trim().slice(0, REVIEW_LIMITS.highlightMaxLen))
    .filter((h, i, arr) => h.length > 0 && allowedSet.has(h) && arr.indexOf(h) === i)
    .slice(0, REVIEW_LIMITS.maxHighlights);

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      rating: numericRating,
      comment: cleanComment,
      authorName: publicName,
      highlights: cleanHighlights,
    },
  };
}

/**
 * Checks whether a booking is eligible for a new verified review.
 */
export function canReviewBooking(
  booking: Pick<BookingRecord, 'id' | 'status'>,
  existingReviews: Pick<ReviewRecord, 'bookingId'>[],
): boolean {
  if (booking.status !== 'completed') return false;
  return !existingReviews.some((r) => r.bookingId === booking.id);
}

/**
 * Computes average rating, count, and per-star distribution for visible reviews only.
 */
export function computeReviewStats(reviews: ReviewRecord[]): ReviewStats {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const visible = reviews.filter((r) => r.visible);
  if (visible.length === 0) {
    return { average: 0, total: 0, distribution };
  }

  let sum = 0;
  for (const r of visible) {
    const clamped = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    sum += clamped;
  }

  const average = Math.round((sum / visible.length) * 10) / 10;
  return {
    average,
    total: visible.length,
    distribution,
  };
}

/**
 * Filters and sorts reviews newest first.
 */
export function filterReviews(
  reviews: ReviewRecord[],
  options?: {
    category?: 'Toutes' | NailCategory;
    minRating?: number | null;
    includeHidden?: boolean;
  },
): ReviewRecord[] {
  const category = options?.category ?? 'Toutes';
  const minRating = options?.minRating ?? null;
  const includeHidden = options?.includeHidden ?? false;

  return reviews
    .filter((r) => {
      if (!includeHidden && !r.visible) return false;
      if (category !== 'Toutes' && r.serviceCategory !== category) return false;
      if (minRating !== null && r.rating < minRating) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Formats a review date in short French format (e.g. "12 nov. 2026").
 */
export function formatReviewDateFr(dateOrIso: string): string {
  const parsed =
    dateOrIso.length === 10
      ? new Date(`${dateOrIso}T12:00:00`)
      : new Date(dateOrIso);
  if (Number.isNaN(parsed.getTime())) return dateOrIso;
  return parsed.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Formats a French decimal rating with comma (e.g. 4.9 -> "4,9").
 */
export function formatRatingFr(avg: number): string {
  return avg.toFixed(1).replace('.', ',');
}

/**
 * Merges Firestore reviews with local seed/cached reviews without duplicating by bookingId/id.
 */
export function mergeReviews(
  localReviews: ReviewRecord[],
  remoteReviews: ReviewRecord[],
): ReviewRecord[] {
  const byId = new Map<string, ReviewRecord>();
  const byBooking = new Set<string>();

  for (const r of remoteReviews) {
    byId.set(r.id, r);
    if (r.bookingId) byBooking.add(r.bookingId);
  }
  for (const r of localReviews) {
    if (byId.has(r.id)) continue;
    if (r.bookingId && byBooking.has(r.bookingId)) continue;
    byId.set(r.id, r);
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
