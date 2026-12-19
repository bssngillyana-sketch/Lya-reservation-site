import { FormEvent, useEffect, useState } from 'react';
import { BadgeCheck, Send, X } from 'lucide-react';
import { BookingRecord, ReviewRecord } from '../../types/salon';
import { formatDateFr } from '../../lib/availability';
import {
  formatPublicAuthorName,
  REVIEW_HIGHLIGHT_OPTIONS,
  REVIEW_LIMITS,
  validateReviewInput,
} from '../../lib/reviews';
import { StarRatingPicker } from './StarRating';

interface ReviewModalProps {
  open: boolean;
  booking: BookingRecord | null;
  existingReview?: ReviewRecord | null;
  onClose: () => void;
  onSubmit: (payload: {
    rating: number;
    comment: string;
    highlights: string[];
    authorName: string;
  }) => Promise<void> | void;
}

export function ReviewModal({
  open,
  booking,
  existingReview = null,
  onClose,
  onSubmit,
}: ReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [highlights, setHighlights] = useState<string[]>([]);
  const [errors, setErrors] = useState<{
    rating?: string;
    comment?: string;
    authorName?: string;
    booking?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !booking) return;
    setRating(existingReview?.rating ?? 5);
    setComment(existingReview?.comment ?? '');
    setHighlights(existingReview?.highlights ?? []);
    setErrors({});
    setSubmitting(false);
  }, [open, booking, existingReview]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !booking) return null;

  const publicName = existingReview?.authorName || formatPublicAuthorName(booking.clientName);

  const toggleHighlight = (label: string) => {
    setHighlights((prev) => {
      if (prev.includes(label)) return prev.filter((item) => item !== label);
      if (prev.length >= REVIEW_LIMITS.maxHighlights) return prev;
      return [...prev, label];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateReviewInput({
      rating,
      comment,
      authorName: publicName,
      highlights,
      bookingStatus: booking.status,
    });
    if (!check.valid || !check.sanitized) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(check.sanitized);
      onClose();
    } catch {
      setErrors({
        comment: 'Impossible d’enregistrer votre avis pour le moment. Réessayez.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-zinc-950/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-[26px] bg-white border border-black/8 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-black/6 flex items-start justify-between gap-4 bg-[#FCF8FA]">
          <div>
            <p className="text-[11px] font-medium text-[#A95E76] inline-flex items-center gap-1.5">
              <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Avis après prestation vérifiée</span>
            </p>
            <h2
              id="review-modal-title"
              className="font-display text-2xl sm:text-3xl text-zinc-900 mt-0.5 leading-tight"
            >
              {existingReview ? 'Modifier votre avis' : 'Partagez votre expérience'}
            </h2>
            <p className="text-xs text-zinc-500 mt-1 capitalize">
              {booking.serviceName} · {formatDateFr(booking.date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d’avis"
            className="w-8 h-8 rounded-full border border-black/10 bg-white flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5 overflow-y-auto">
          {errors.booking && (
            <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {errors.booking}
            </p>
          )}

          {/* Star rating picker */}
          <div className="space-y-1">
            <span className="text-xs font-medium text-zinc-900">Votre note globale</span>
            <StarRatingPicker value={rating} onChange={setRating} />
            {errors.rating && (
              <p className="text-xs text-red-600">{errors.rating}</p>
            )}
          </div>

          {/* Optional highlight chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-zinc-900">Points forts (optionnel)</span>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                {highlights.length} / {REVIEW_LIMITS.maxHighlights} max
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REVIEW_HIGHLIGHT_OPTIONS.map((tag) => {
                const selected = highlights.includes(tag);
                const disabled = !selected && highlights.length >= REVIEW_LIMITS.maxHighlights;
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => toggleHighlight(tag)}
                    className={`px-3.5 py-1.5 rounded-full text-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[#A95E76] text-white font-medium'
                        : 'bg-[#FCF6F9] border border-[#EBCAD8] text-zinc-700 hover:border-[#C87797]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comment */}
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-zinc-900">Votre commentaire</span>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                {comment.trim().length} / {REVIEW_LIMITS.commentMax}
              </span>
            </div>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={REVIEW_LIMITS.commentMax}
              placeholder="Tenue des ongles, finesse du nail art, accueil, hygiène…"
              className="w-full rounded-2xl border border-black/14 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#A95E76] focus:ring-2 focus:ring-[#A95E76]/20 resize-none"
            />
            {errors.comment && (
              <p className="text-xs text-red-600">{errors.comment}</p>
            )}
          </label>

          {/* Privacy reassurance */}
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Publié publiquement sous le nom <strong className="text-zinc-800">{publicName}</strong>.
            Votre numéro, e-mail et Instagram restent strictement privés.
          </p>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-black/6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-black/12 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Publication…'
                  : existingReview
                  ? 'Mettre à jour'
                  : 'Publier mon avis'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
