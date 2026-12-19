import { useMemo, useState } from 'react';
import { BadgeCheck, Eye, EyeOff, MessageSquare, Trash2 } from 'lucide-react';
import { ReviewRecord } from '../../types/salon';
import {
  computeReviewStats,
  formatRatingFr,
  formatReviewDateFr,
  REVIEW_LIMITS,
} from '../../lib/reviews';
import { StarRating } from '../client/StarRating';

interface AdminReviewsTabProps {
  reviews: ReviewRecord[];
  onToggleVisible: (reviewId: string, nextVisible: boolean) => void;
  onReply: (reviewId: string, reply: string) => void;
  onDelete: (reviewId: string) => void;
}

type VisibilityFilter = 'all' | 'visible' | 'hidden';

export function AdminReviewsTab({
  reviews,
  onToggleVisible,
  onReply,
  onDelete,
}: AdminReviewsTabProps) {
  const [filter, setFilter] = useState<VisibilityFilter>('all');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);

  const filtered = useMemo(
    () =>
      reviews
        .filter((r) => {
          if (filter === 'visible') return r.visible;
          if (filter === 'hidden') return !r.visible;
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reviews, filter],
  );

  const openReply = (review: ReviewRecord) => {
    setReplyingId(review.id);
    setReplyDraft(review.studioReply ?? '');
  };

  const handleSaveReply = (reviewId: string) => {
    onReply(reviewId, replyDraft.trim().slice(0, REVIEW_LIMITS.replyMax));
    setReplyingId(null);
    setReplyDraft('');
  };

  return (
    <div className="space-y-5">
      {/* Compact KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">Note moyenne publique</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-0.5">
            {stats.total > 0 ? `${formatRatingFr(stats.average)} / 5` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">Avis publiés</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-0.5">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">Avis masqués</p>
          <p className="font-display text-3xl text-[#A95E76] leading-tight tabular-nums mt-0.5">
            {reviews.filter((r) => !r.visible).length}
          </p>
        </div>
      </div>

      {/* Filter buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'all', label: `Tous (${reviews.length})` },
          { id: 'visible', label: `Publiés (${reviews.filter((r) => r.visible).length})` },
          { id: 'hidden', label: `Masqués (${reviews.filter((r) => !r.visible).length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id as VisibilityFilter)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
              filter === item.id
                ? 'bg-zinc-900 text-white'
                : 'bg-[#FAF2F5] text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Reviews list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 py-10 px-6 text-center text-xs text-zinc-500">
          Aucun avis dans ce filtre pour le moment.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((review) => {
            const isReplying = replyingId === review.id;
            return (
              <article
                key={review.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 space-y-3 ${
                  review.visible ? 'border-black/8' : 'border-dashed border-black/20 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating value={review.rating} size="sm" />
                      <span className="text-xs font-semibold text-zinc-900">
                        {review.authorName}
                      </span>
                      <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1">
                        <BadgeCheck className="w-3.5 h-3.5 text-[#A95E76]" aria-hidden="true" />
                        <span>{review.visible ? 'Publié' : 'Masqué'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReviewDateFr(review.createdAt)}</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A95E76]">
                      {review.serviceName} · {review.serviceCategory}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openReply(review)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-black/10 bg-white text-[11px] font-medium text-zinc-700 hover:bg-[#FCF3F7] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{review.studioReply ? 'Modifier réponse' : 'Répondre'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleVisible(review.id, !review.visible)}
                      title={review.visible ? 'Masquer de l’accueil' : 'Afficher sur l’accueil'}
                      aria-label={review.visible ? `Masquer l’avis de ${review.authorName}` : `Publier l’avis de ${review.authorName}`}
                      className="p-2 rounded-full border border-black/10 text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                    >
                      {review.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(review.id)}
                      title="Supprimer définitivement"
                      aria-label={`Supprimer l’avis de ${review.authorName}`}
                      className="p-2 rounded-full border border-black/10 text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-zinc-800 leading-relaxed">« {review.comment} »</p>

                {review.highlights && review.highlights.length > 0 && (
                  <p className="text-[11px] text-zinc-500">
                    Points forts : {review.highlights.join(' · ')}
                  </p>
                )}

                {review.studioReply && !isReplying && (
                  <div className="rounded-xl bg-[#FCF6F9] px-3.5 py-2.5 text-xs text-zinc-600 leading-relaxed">
                    <span className="font-semibold text-zinc-900">Votre réponse : </span>
                    <span>{review.studioReply}</span>
                  </div>
                )}

                {isReplying && (
                  <div className="space-y-2 pt-2 border-t border-black/6">
                    <textarea
                      rows={2}
                      maxLength={REVIEW_LIMITS.replyMax}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Ex. Merci beaucoup pour ta confiance, hâte de te revoir !"
                      className="w-full rounded-xl border border-black/12 px-3 py-2 text-xs focus:outline-none focus:border-[#A95E76] resize-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-zinc-400 tabular-nums">
                        {replyDraft.length} / {REVIEW_LIMITS.replyMax}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReplyingId(null)}
                          className="px-3 py-1.5 rounded-full border border-black/10 text-xs text-zinc-600 cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveReply(review.id)}
                          className="px-4 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                        >
                          Enregistrer
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
