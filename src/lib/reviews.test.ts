import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canReviewBooking,
  computeReviewStats,
  filterReviews,
  formatPublicAuthorName,
  formatRatingFr,
  mergeReviews,
  REVIEW_LIMITS,
  validateReviewInput,
} from './reviews';
import { ReviewRecord } from '../types/salon';

const makeReview = (overrides: Partial<ReviewRecord> = {}): ReviewRecord => ({
  id: 'rev-1',
  bookingId: 'bk-1',
  clientId: 'cli-1',
  authorName: 'Chloé M.',
  serviceId: 'srv-1',
  serviceName: 'Pose Gel-X Court / Moyen',
  serviceCategory: 'Gel-X',
  rating: 5,
  comment: 'Pose super propre et tenue parfaite pendant 4 semaines.',
  highlights: ['Tenue impeccable'],
  verified: true,
  visible: true,
  serviceDate: '2026-11-15',
  createdAt: '2026-11-16T10:00:00.000Z',
  updatedAt: '2026-11-16T10:00:00.000Z',
  ...overrides,
});

test('formatPublicAuthorName anonymizes last name to initial', () => {
  assert.equal(formatPublicAuthorName('Chloé Martin'), 'Chloé M.');
  assert.equal(formatPublicAuthorName('Inès   benali'), 'Inès B.');
  assert.equal(formatPublicAuthorName('Léa'), 'Léa');
  assert.equal(formatPublicAuthorName('Chloé M.'), 'Chloé M.');
  assert.equal(formatPublicAuthorName('   '), 'Cliente');
});

test('validateReviewInput accepts valid completed booking review and sanitizes highlights', () => {
  const res = validateReviewInput({
    rating: 5,
    comment: '   Pose incroyable, très douce et finitions parfaites !   ',
    authorName: 'Chloé Martin',
    highlights: ['Tenue impeccable', 'Invalid tag', 'Tenue impeccable', 'Accueil chaleureux'],
    bookingStatus: 'completed',
  });
  assert.equal(res.valid, true);
  assert.equal(res.sanitized?.authorName, 'Chloé M.');
  assert.equal(res.sanitized?.comment, 'Pose incroyable, très douce et finitions parfaites !');
  assert.deepEqual(res.sanitized?.highlights, ['Tenue impeccable', 'Accueil chaleureux']);
});

test('validateReviewInput rejects invalid rating, short comment, overly long comment, or non-completed booking', () => {
  const badRating = validateReviewInput({
    rating: 6,
    comment: 'Très bon moment au studio !',
    authorName: 'Camille',
    bookingStatus: 'completed',
  });
  assert.equal(badRating.valid, false);
  assert.ok(badRating.errors.rating);

  const shortComment = validateReviewInput({
    rating: 4,
    comment: 'Top !',
    authorName: 'Camille',
    bookingStatus: 'completed',
  });
  assert.equal(shortComment.valid, false);
  assert.ok(shortComment.errors.comment);

  const longComment = validateReviewInput({
    rating: 5,
    comment: 'a'.repeat(REVIEW_LIMITS.commentMax + 1),
    authorName: 'Camille',
    bookingStatus: 'completed',
  });
  assert.equal(longComment.valid, false);
  assert.ok(longComment.errors.comment);

  const pendingBooking = validateReviewInput({
    rating: 5,
    comment: 'Hâte de venir faire ma pose demain !',
    authorName: 'Camille',
    bookingStatus: 'pending_deposit',
  });
  assert.equal(pendingBooking.valid, false);
  assert.ok(pendingBooking.errors.booking);
});

test('canReviewBooking only allows completed bookings without an existing review', () => {
  const existing = [makeReview({ bookingId: 'bk-done-reviewed' })];
  assert.equal(canReviewBooking({ id: 'bk-done-open', status: 'completed' }, existing), true);
  assert.equal(canReviewBooking({ id: 'bk-done-reviewed', status: 'completed' }, existing), false);
  assert.equal(canReviewBooking({ id: 'bk-conf', status: 'confirmed' }, existing), false);
  assert.equal(canReviewBooking({ id: 'bk-cancel', status: 'cancelled' }, existing), false);
});

test('computeReviewStats ignores hidden reviews and computes accurate average & distribution', () => {
  const reviews = [
    makeReview({ id: 'r1', rating: 5, visible: true }),
    makeReview({ id: 'r2', rating: 4, visible: true }),
    makeReview({ id: 'r3', rating: 5, visible: true }),
    makeReview({ id: 'r4', rating: 1, visible: false }), // hidden by admin
  ];
  const stats = computeReviewStats(reviews);
  assert.equal(stats.total, 3);
  assert.equal(stats.average, 4.7);
  assert.equal(formatRatingFr(stats.average), '4,7');
  assert.deepEqual(stats.distribution, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 });

  const empty = computeReviewStats([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.average, 0);
});

test('filterReviews filters by category, rating, visibility, and sorts newest first', () => {
  const reviews = [
    makeReview({
      id: 'r-old',
      serviceCategory: 'Gel-X',
      rating: 5,
      createdAt: '2026-10-01T10:00:00.000Z',
    }),
    makeReview({
      id: 'r-new',
      serviceCategory: 'Nail Art Douyin',
      rating: 4,
      createdAt: '2026-11-20T10:00:00.000Z',
    }),
    makeReview({
      id: 'r-hidden',
      serviceCategory: 'Gel-X',
      rating: 5,
      visible: false,
      createdAt: '2026-12-01T10:00:00.000Z',
    }),
  ];

  assert.deepEqual(
    filterReviews(reviews).map((r) => r.id),
    ['r-new', 'r-old'],
  );
  assert.deepEqual(
    filterReviews(reviews, { category: 'Gel-X' }).map((r) => r.id),
    ['r-old'],
  );
  assert.deepEqual(
    filterReviews(reviews, { minRating: 5 }).map((r) => r.id),
    ['r-old'],
  );
  assert.deepEqual(
    filterReviews(reviews, { includeHidden: true }).map((r) => r.id),
    ['r-hidden', 'r-new', 'r-old'],
  );
});

test('mergeReviews prefers remote Firestore reviews and deduplicates by bookingId', () => {
  const local = [
    makeReview({ id: 'local-1', bookingId: 'bk-1', comment: 'Local version' }),
    makeReview({ id: 'local-2', bookingId: 'bk-2', comment: 'Seed review' }),
  ];
  const remote = [
    makeReview({ id: 'remote-1', bookingId: 'bk-1', comment: 'Remote synced version' }),
  ];
  const merged = mergeReviews(local, remote);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((r) => r.bookingId === 'bk-1')?.comment, 'Remote synced version');
  assert.equal(merged.find((r) => r.bookingId === 'bk-2')?.comment, 'Seed review');
});
