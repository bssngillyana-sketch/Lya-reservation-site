import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<StarRatingProps['size']>, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-6 h-6',
};

export function StarRating({ value, size = 'sm', className = '' }: StarRatingProps) {
  const safeVal = Math.min(5, Math.max(0, value));
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      role="img"
      aria-label={`Note ${safeVal.toFixed(1).replace('.', ',')} sur 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(safeVal);
        return (
          <Star
            key={star}
            className={`${SIZE_CLASSES[size]} ${
              filled ? 'fill-[#C87797] text-[#C87797]' : 'fill-transparent text-[#DEC4CF]'
            }`}
            strokeWidth={1.6}
            aria-hidden="true"
          />
        );
      })}
    </span>
  );
}

interface StarRatingPickerProps {
  value: number;
  onChange: (next: number) => void;
  idPrefix?: string;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Décevante',
  2: 'À améliorer',
  3: 'Correcte',
  4: 'Très bien',
  5: 'Incroyable',
};

export function StarRatingPicker({
  value,
  onChange,
  idPrefix = 'review-star',
}: StarRatingPickerProps) {
  return (
    <div className="space-y-1.5">
      <div
        role="radiogroup"
        aria-label="Choisir une note de 1 à 5 étoiles"
        className="inline-flex items-center gap-1.5"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          const selected = star === value;
          return (
            <button
              key={star}
              id={`${idPrefix}-${star}`}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${star} étoile${star > 1 ? 's' : ''} — ${RATING_LABELS[star]}`}
              onClick={() => onChange(star)}
              className="p-1.5 rounded-full hover:bg-[#FCF2F7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A95E76] transition-transform active:scale-95 cursor-pointer"
            >
              <Star
                className={`w-7 h-7 transition-colors ${
                  active ? 'fill-[#C87797] text-[#C87797]' : 'fill-transparent text-[#D9B8C6]'
                }`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
      <p className="text-xs font-medium text-[#A95E76]">
        {value > 0 ? `${value}/5 · ${RATING_LABELS[value]}` : 'Touchez une étoile pour noter'}
      </p>
    </div>
  );
}
