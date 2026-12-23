import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  PenLine,
  Star,
} from 'lucide-react';
import {
  BookingRecord,
  ClientCRM,
  CreateReviewInput,
  ReviewRecord,
  StudioSettings,
} from '../../types/salon';
import { formatDateFr, formatDuration, formatPrice } from '../../lib/availability';
import { canReviewBooking } from '../../lib/reviews';
import {
  computeClientLoyaltyPoints,
  filterClientOwnedBookings,
} from '../../lib/depositMessage';
import { downloadBookingIcs } from '../../lib/bookingExtras';
import { StatusBadge } from '../StatusBadge';
import { DepositMessageActions } from './DepositMessageActions';
import { ReviewModal } from './ReviewModal';
import { StarRating } from './StarRating';

interface MyBookingsViewProps {
  settings: StudioSettings;
  clients?: ClientCRM[];
  bookings: BookingRecord[];
  reviews: ReviewRecord[];
  activeClientId?: string;
  authorUid?: string;
  userDisplayName?: string;
  onSelectClient?: (clientId: string) => void;
  onSubmitChangeRequest: (
    bookingId: string,
    type: 'reschedule' | 'cancel',
    message: string,
  ) => void;
  onCreateReview: (input: CreateReviewInput) => Promise<void> | void;
  onUpdateReview: (
    reviewId: string,
    patch: { rating: number; comment: string; highlights: string[] },
  ) => Promise<void> | void;
  onStartBooking: () => void;
}

export function MyBookingsView({
  settings,
  bookings,
  reviews,
  authorUid,
  userDisplayName,
  onSubmitChangeRequest,
  onCreateReview,
  onUpdateReview,
  onStartBooking,
}: MyBookingsViewProps) {
  const [requestBookingId, setRequestBookingId] = useState<string | null>(null);
  const [requestType, setRequestType] = useState<'reschedule' | 'cancel'>('reschedule');
  const [requestMessage, setRequestMessage] = useState('');
  const [reviewingBooking, setReviewingBooking] = useState<BookingRecord | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const clientBookings = useMemo(
    () =>
      filterClientOwnedBookings(bookings, authorUid ?? '').sort((a, b) =>
        `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`),
      ),
    [bookings, authorUid],
  );

  const upcomingBookings = useMemo(
    () =>
      clientBookings
        .filter((b) => b.status === 'pending_deposit' || b.status === 'confirmed')
        .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)),
    [clientBookings],
  );

  const historyBookings = useMemo(
    () =>
      clientBookings.filter(
        (b) => b.status === 'completed' || b.status === 'declined' || b.status === 'cancelled',
      ),
    [clientBookings],
  );

  const pendingReviewBooking = useMemo(
    () => historyBookings.find((b) => canReviewBooking(b, reviews)) ?? null,
    [historyBookings, reviews],
  );

  const activeExistingReview = useMemo(
    () =>
      reviewingBooking
        ? reviews.find((r) => r.bookingId === reviewingBooking.id) ?? null
        : null,
    [reviewingBooking, reviews],
  );

  const { points, completedCount, rewardUnlocked } = useMemo(
    () => computeClientLoyaltyPoints(clientBookings, settings.loyaltyTarget),
    [clientBookings, settings.loyaltyTarget],
  );
  const target = settings.loyaltyTarget;
  const progressPct = Math.min(100, Math.round((points / Math.max(1, target)) * 100));

  const handleSendRequest = (bookingId: string) => {
    onSubmitChangeRequest(bookingId, requestType, requestMessage);
    setRequestBookingId(null);
    setRequestMessage('');
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#A95E76] font-semibold">
            {userDisplayName ? `Espace cliente · ${userDisplayName}` : 'Espace cliente'}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl text-zinc-900 mt-1">
            Mes rendez-vous
          </h1>
        </div>
      </div>

      {/* Fidélité Card */}
      <section className="rounded-[26px] bg-gradient-to-br from-[#FCF5F8] via-white to-[#F7E8EF] border border-[#E7C9D6] p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#A95E76] font-medium">
              Carte fidélité
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-zinc-900 mt-1">
              {rewardUnlocked
                ? 'Récompense débloquée !'
                : `${Math.max(0, target - points)} pose${target - points > 1 ? 's' : ''} avant votre cadeau`}
            </h2>
            <p className="text-xs text-zinc-600 mt-1">
              {rewardUnlocked
                ? `Votre avantage « ${settings.loyaltyRewardLabel} » est prêt à être utilisé lors de votre prochaine réservation.`
                : `À ${target} RDV terminés, débloquez : ${settings.loyaltyRewardLabel}.`}
            </p>
          </div>

          <div className="text-right tabular-nums">
            <span className="font-display text-4xl text-zinc-900 leading-none">{points}</span>
            <span className="text-sm text-zinc-500"> / {target}</span>
            <p className="text-[11px] text-zinc-500 mt-1">
              {completedCount} visite{completedCount > 1 ? 's' : ''} au total
            </p>
          </div>
        </div>

        {/* Visual Stamp Row */}
        <div className="mt-5 flex items-center gap-2 flex-wrap">
          {Array.from({ length: target }, (_, idx) => {
            const filled = idx < points;
            return (
              <span
                key={idx}
                className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-medium transition-all ${
                  filled
                    ? 'bg-[#A95E76] border-[#A95E76] text-white shadow-2xs'
                    : 'bg-white border-dashed border-[#D8B4C4] text-zinc-400'
                }`}
              >
                {filled ? <Check className="w-4 h-4" /> : idx + 1}
              </span>
            );
          })}
        </div>

        <div className="mt-4 h-1.5 rounded-full bg-black/6 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#A95E76] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      {/* Upcoming Appointments */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl sm:text-3xl text-zinc-900">Prochains RDV</h2>
          <button
            type="button"
            onClick={onStartBooking}
            className="px-4 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            + Nouveau RDV
          </button>
        </div>

        {upcomingBookings.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-black/15 p-8 text-center">
            <p className="text-sm text-zinc-600">
              {clientBookings.length === 0
                ? 'Vous n’avez pas encore de rendez-vous.'
                : 'Aucun rendez-vous prévu pour le moment.'}
            </p>
            <button
              type="button"
              onClick={onStartBooking}
              className="mt-4 px-5 py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Réserver une pose
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {upcomingBookings.map((bk) => {
              const isConfirmed = bk.status === 'confirmed';
              const isRequesting = requestBookingId === bk.id;

              return (
                <article
                  key={bk.id}
                  className="rounded-[24px] border border-black/8 bg-white p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge status={bk.status} />
                        <span className="font-mono text-[11px] text-zinc-400">
                          {bk.reference}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 mt-2">
                        {bk.serviceName}
                        {bk.isModelRate && (
                          <span className="ml-2 text-[11px] font-medium text-[#A95E76] bg-[#FAF2F5] px-2 py-0.5 rounded-full">
                            Tarif modèle
                          </span>
                        )}
                      </h3>
                      {bk.addonNames.length > 0 && (
                        <p className="text-xs text-zinc-500 mt-1">
                          Options : {bk.addonNames.join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right tabular-nums">
                      <p className="text-lg font-semibold text-zinc-900">
                        {formatPrice(bk.totalPrice)}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {isConfirmed
                          ? `Acompte reçu · Reste ${formatPrice(Math.max(0, bk.totalPrice - bk.depositAmount))}`
                          : `Acompte ${formatPrice(bk.depositAmount)}`}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-2xl bg-[#FCF8FA] p-3.5 flex items-center gap-3">
                      <Calendar className="w-4 h-4 text-[#A95E76] shrink-0" />
                      <div>
                        <p className="font-medium text-zinc-900 capitalize">
                          {formatDateFr(bk.date)}
                        </p>
                        <p className="text-zinc-500 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {bk.startTime} – {bk.endTime} ({formatDuration(bk.totalDurationMin)})
                        </p>
                      </div>
                    </div>

                    {/* Exact address UNLOCKED ONLY when confirmed */}
                    <div
                      className={`rounded-2xl p-3.5 flex items-start gap-3 border ${
                        isConfirmed
                          ? 'bg-[#E9F7EF]/60 border-[#C1E8D2]'
                          : 'bg-zinc-50 border-black/6'
                      }`}
                    >
                      {isConfirmed ? (
                        <MapPin className="w-4 h-4 text-[#1D6B42] shrink-0 mt-0.5" />
                      ) : (
                        <Lock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p
                          className={`font-medium ${
                            isConfirmed ? 'text-[#1D6B42]' : 'text-zinc-600'
                          }`}
                        >
                          {isConfirmed ? 'Adresse du studio débloquée' : 'Adresse masquée'}
                        </p>
                        <p className="text-zinc-600 mt-0.5 leading-relaxed">
                          {isConfirmed
                            ? bk.unlockedAddress || settings.secretAddress
                            : `${settings.addressAreaHint} — envoyée après validation de l’acompte.`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!isConfirmed && (
                    <div className="rounded-2xl bg-[#FDF3E3]/70 border border-[#EED6AC] p-3.5 sm:p-4 text-xs text-[#70460B] leading-relaxed space-y-3">
                      <p>
                        <strong>Rappel acompte ({formatPrice(bk.depositAmount)}) :</strong>{' '}
                        {settings.rules.depositInstructions}
                      </p>
                      <DepositMessageActions booking={bk} settings={settings} compact />
                    </div>
                  )}

                  {bk.changeRequest?.status === 'open' && (
                    <div className="rounded-2xl bg-[#FAF2F5] border border-[#E7C9D6] p-3 text-xs text-zinc-700 flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#A95E76] shrink-0" />
                      <span>
                        Demande envoyée (
                        <strong>
                          {bk.changeRequest.type === 'cancel' ? 'Annulation' : 'Modification'}
                        </strong>
                        ) : « {bk.changeRequest.message} »
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-black/6 flex flex-wrap items-center justify-between gap-2">
                    {!isRequesting ? (
                      <>
                        <button
                          type="button"
                          onClick={() => downloadBookingIcs(bk, settings)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/12 bg-white hover:bg-[#FCF3F7] hover:border-[#D9A7BA] text-xs font-medium text-zinc-800 transition-colors cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-[#A95E76]" />
                          <span>Ajouter au calendrier (.ics)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestBookingId(bk.id)}
                          className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
                        >
                          Demander une modification ou annulation
                        </button>
                      </>
                    ) : (
                      <div className="w-full space-y-2.5 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setRequestType('reschedule')}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                              requestType === 'reschedule'
                                ? 'bg-zinc-900 text-white'
                                : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            Déplacer le RDV
                          </button>
                          <button
                            type="button"
                            onClick={() => setRequestType('cancel')}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                              requestType === 'cancel'
                                ? 'bg-[#9E2A43] text-white'
                                : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            Annuler le RDV
                          </button>
                        </div>
                        <input
                          type="text"
                          value={requestMessage}
                          onChange={(e) => setRequestMessage(e.target.value)}
                          placeholder="Précisez vos nouvelles disponibilités ou la raison…"
                          className="w-full rounded-xl border border-black/12 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setRequestBookingId(null)}
                            className="px-3 py-1.5 rounded-full border border-black/10 text-xs text-zinc-600 cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendRequest(bk.id)}
                            className="px-4 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                          >
                            Envoyer la demande
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Pose History + Post-Service Verified Review Flow */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl sm:text-3xl text-zinc-900">Historique des poses</h2>

        {reviewNotice && (
          <div className="rounded-2xl bg-[#E9F7EF] border border-[#C1E8D2] px-4 py-3 text-xs text-[#1D6B42] flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 shrink-0" />
            <span>{reviewNotice}</span>
          </div>
        )}

        {pendingReviewBooking && (
          <div className="rounded-[24px] bg-[#FAF5F7] border border-[#E7C9D6] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[#A95E76] inline-flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 fill-[#C87797] text-[#C87797]" />
                <span>Comment s’est passée votre dernière pose ?</span>
              </p>
              <p className="text-sm font-medium text-zinc-900">
                {pendingReviewBooking.serviceName} ·{' '}
                <span className="capitalize font-normal text-zinc-600">
                  {formatDateFr(pendingReviewBooking.date)}
                </span>
              </p>
              <p className="text-xs text-zinc-500">
                Votre avis vérifié aide les nouvelles clientes à réserver en confiance.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewingBooking(pendingReviewBooking)}
              className="self-start sm:self-auto px-5 py-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Laisser un avis
            </button>
          </div>
        )}

        {historyBookings.length === 0 ? (
          <p className="text-xs text-zinc-500">Aucune pose terminée ou archivée pour le moment.</p>
        ) : (
          <div className="rounded-[24px] border border-black/8 bg-white divide-y divide-black/6 overflow-hidden">
            {historyBookings.map((bk) => {
              const existingReview = reviews.find((r) => r.bookingId === bk.id);
              const eligible = bk.status === 'completed' && !existingReview;
              return (
                <div
                  key={bk.id}
                  className="p-4 sm:px-5 space-y-3 text-xs sm:text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-zinc-900">{bk.serviceName}</p>
                      <p className="text-xs text-zinc-500 mt-0.5 capitalize">
                        {formatDateFr(bk.date)} · {bk.startTime}
                        {bk.addonNames.length > 0 ? ` · ${bk.addonNames.join(', ')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {formatPrice(bk.totalPrice)}
                      </span>
                      <StatusBadge status={bk.status} />
                    </div>
                  </div>

                  {eligible && (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/5">
                      <span className="text-[11px] text-zinc-500">
                        Prestation terminée · partagez votre retour
                      </span>
                      <button
                        type="button"
                        onClick={() => setReviewingBooking(bk)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-black/14 bg-white hover:bg-[#FCF3F7] hover:border-[#D9A7BA] text-xs font-medium text-zinc-900 transition-colors cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5 text-[#A95E76]" />
                        <span>Laisser un avis</span>
                      </button>
                    </div>
                  )}

                  {existingReview && (
                    <div className="rounded-xl bg-[#FCF8FA] p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                          <StarRating value={existingReview.rating} size="xs" />
                          <span className="inline-flex items-center gap-1 text-[#A95E76] font-medium">
                            <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Avis vérifié publié</span>
                          </span>
                        </div>
                        <p className="text-xs text-zinc-700 leading-relaxed">
                          « {existingReview.comment} »
                        </p>
                        {existingReview.studioReply && (
                          <p className="text-[11px] text-zinc-500 pt-0.5">
                            <strong className="text-zinc-800">Art by Lya :</strong>{' '}
                            {existingReview.studioReply}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setReviewingBooking(bk)}
                        className="self-start inline-flex items-center gap-1 px-3 py-1 rounded-full border border-black/10 bg-white text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 shrink-0 cursor-pointer"
                      >
                        <PenLine className="w-3 h-3" />
                        <span>Modifier</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ReviewModal
        open={Boolean(reviewingBooking)}
        booking={reviewingBooking}
        existingReview={activeExistingReview}
        onClose={() => setReviewingBooking(null)}
        onSubmit={async (payload) => {
          if (!reviewingBooking) return;
          if (activeExistingReview) {
            await onUpdateReview(activeExistingReview.id, {
              rating: payload.rating,
              comment: payload.comment,
              highlights: payload.highlights,
            });
            setReviewNotice('Votre avis vérifié a bien été mis à jour sur la page d’accueil.');
          } else {
            await onCreateReview({
              bookingId: reviewingBooking.id,
              clientId: reviewingBooking.clientId,
              authorUid,
              authorName: payload.authorName,
              serviceId: reviewingBooking.serviceId,
              serviceName: reviewingBooking.serviceName,
              serviceCategory: reviewingBooking.serviceCategory,
              rating: payload.rating,
              comment: payload.comment,
              highlights: payload.highlights,
              serviceDate: reviewingBooking.date,
            });
            setReviewNotice(
              'Merci pour votre avis ! Il est désormais affiché dans la section Avis clients vérifiés sur l’accueil.',
            );
          }
          setTimeout(() => setReviewNotice(null), 5000);
        }}
      />
    </div>
  );
}
