import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, BadgeCheck, MessageCircleHeart } from 'lucide-react';
import { NailCategory, ReviewRecord } from '../../types/salon';
import {
  computeReviewStats,
  filterReviews,
  formatRatingFr,
  formatReviewDateFr,
} from '../../lib/reviews';
import { StarRating } from './StarRating';

interface ReviewsSectionProps {
  reviews: ReviewRecord[];
  categories: NailCategory[];
  onGoToLeaveReview?: () => void;
  hasEligibleBooking?: boolean;
}

const INITIAL_VISIBLE_COUNT = 4;

export function ReviewsSection({
  reviews,
  categories,
  onGoToLeaveReview,
  hasEligibleBooking = false,
}: ReviewsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Toutes' | NailCategory>('Toutes');
  const [showAll, setShowAll] = useState(false);

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);

  const filteredReviews = useMemo(
    () => filterReviews(reviews, { category: selectedCategory }),
    [reviews, selectedCategory],
  );

  const visibleReviews = useMemo(
    () => (showAll ? filteredReviews : filteredReviews.slice(0, INITIAL_VISIBLE_COUNT)),
    [filteredReviews, showAll],
  );

  const filterTabs: Array<'Toutes' | NailCategory> = useMemo(() => {
    const usedCats = new Set(reviews.filter((r) => r.visible).map((r) => r.serviceCategory));
    const ordered = categories.filter((c) => usedCats.has(c));
    return ['Toutes', ...ordered];
  }, [categories, reviews]);

  return (
    <section id="avis" className="scroll-mt-24 space-y-6 pt-2" aria-labelledby="avis-heading">
      {/* Header matching CatalogGalleryView script + Tenor Sans editorial aesthetic */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/6 pb-5">
        <div className="space-y-0.5">
          <p className="font-script text-3xl sm:text-4xl text-[#DC98B4] leading-[0.85]">
            elles nous font confiance
          </p>
          <h2
            id="avis-heading"
            className="font-display text-3xl sm:text-[38px] font-normal tracking-[0.02em] text-zinc-900 leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            Avis clients vérifiés
          </h2>
        </div>

        {onGoToLeaveReview && (
          <button
            type="button"
            onClick={onGoToLeaveReview}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-black/14 bg-white text-zinc-900 text-xs font-medium hover:bg-[#FCF3F7] hover:border-[#D9A7BA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageCircleHeart className="w-3.5 h-3.5 text-[#A95E76]" />
            <span>
              {hasEligibleBooking ? 'Noter ma dernière pose' : 'Laisser un avis (Mes RDV)'}
            </span>
            <ArrowRight className="w-3 h-3 text-zinc-500" />
          </button>
        )}
      </div>

      {/* Summary Bar (single clean surface, tabular numbers, zero badge clutter) */}
      {stats.total > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 rounded-[24px] bg-[#FAF5F7] border border-black/5 p-5 sm:p-7 items-center">
          <div className="md:col-span-5 flex items-center gap-5">
            <div className="tabular-nums">
              <p className="font-display text-5xl sm:text-6xl leading-none text-zinc-900">
                {formatRatingFr(stats.average)}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">sur 5</p>
            </div>
            <div className="space-y-1.5">
              <StarRating value={stats.average} size="md" />
              <p className="text-xs font-medium text-zinc-900 tabular-nums">
                {stats.total} avis vérifié{stats.total > 1 ? 's' : ''}
              </p>
              <p className="text-[11px] text-zinc-500 inline-flex items-center gap-1 sm:whitespace-nowrap">
                <BadgeCheck className="w-3.5 h-3.5 text-[#A95E76] shrink-0" />
                <span>Publiés après une prestation terminée</span>
              </p>
            </div>
          </div>

          {/* 5..1 star distribution bars */}
          <div className="md:col-span-7 space-y-1.5">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = stats.distribution[star];
              const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-[11px] tabular-nums">
                  <span className="w-12 text-zinc-600 shrink-0">
                    {star} étoile{star > 1 ? 's' : ''}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-black/6 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#C87797] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-right text-zinc-500 shrink-0">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Category Filter Strip */}
      {filterTabs.length > 1 && (
        <div
          className="flex items-center justify-start gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          role="group"
          aria-label="Filtrer les avis par catégorie"
        >
          {filterTabs.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedCategory(cat);
                  setShowAll(false);
                }}
                className={`px-4 py-1.5 rounded-full text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F3C8DB] text-zinc-900 font-medium'
                    : 'bg-[#FCF9FA] border border-black/8 text-zinc-600 hover:border-[#E2B5C7] hover:text-zinc-900'
                }`}
              >
                {cat.toLowerCase()}
              </button>
            );
          })}
        </div>
      )}

      {/* Testimonials Grid */}
      {filteredReviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 py-10 px-6 text-center space-y-2">
          <p className="text-xs text-zinc-500">
            Aucun avis vérifié dans cette catégorie pour le moment.
          </p>
          {selectedCategory !== 'Toutes' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('Toutes')}
              className="text-xs font-medium text-[#A95E76] hover:underline cursor-pointer"
            >
              Afficher tous les avis
            </button>
          )}
        </div>
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
          data-testid="verified-reviews-grid"
        >
          {visibleReviews.map((review, idx) => (
            <motion.article
              key={review.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.16) }}
              className="rounded-2xl border border-black/8 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[#E2B5C7] transition-colors"
            >
              <div className="space-y-3">
                {/* Top row: stars + quiet verified date metadata (no pills!) */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StarRating value={review.rating} size="sm" />
                  <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1 tabular-nums">
                    <BadgeCheck className="w-3.5 h-3.5 text-[#A95E76]" aria-hidden="true" />
                    <span>Prestation vérifiée</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatReviewDateFr(review.createdAt)}</span>
                  </span>
                </div>

                {/* Comment prose */}
                <p className="text-sm text-zinc-800 leading-relaxed">
                  « {review.comment} »
                </p>

                {/* Highlights as clean inline typographic metadata separated by · */}
                {review.highlights && review.highlights.length > 0 && (
                  <p className="text-[11px] text-[#A95E76]">
                    {review.highlights.join(' · ')}
                  </p>
                )}

                {/* Studio reply (soft contrast container, no thick left bar) */}
                {review.studioReply && (
                  <div className="rounded-xl bg-[#FCF6F9] px-3.5 py-2.5 text-xs text-zinc-600 leading-relaxed">
                    <span className="font-semibold text-zinc-900">Réponse d’Art by Lya : </span>
                    <span>{review.studioReply}</span>
                  </div>
                )}
              </div>

              {/* Footer: Author & Service */}
              <div className="pt-3 border-t border-black/6 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-900 shrink-0">{review.authorName}</span>
                <span className="text-[11px] text-zinc-500 truncate max-w-[70%]">
                  {review.serviceName
                    .toLowerCase()
                    .includes(review.serviceCategory.toLowerCase())
                    ? review.serviceName
                    : `${review.serviceName} · ${review.serviceCategory}`}
                </span>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Show More / Show Less Toggle */}
      {filteredReviews.length > INITIAL_VISIBLE_COUNT && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-6 py-2.5 rounded-full border border-black/14 bg-white hover:bg-[#FCF3F7] hover:border-[#D9A7BA] text-xs font-medium text-zinc-800 transition-colors cursor-pointer"
          >
            {showAll
              ? 'Afficher moins d’avis'
              : `Voir les ${filteredReviews.length} avis vérifiés`}
          </button>
        </div>
      )}
    </section>
  );
}
