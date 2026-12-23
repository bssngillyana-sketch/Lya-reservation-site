import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Image as ImageIcon,
  Instagram,
  MessageSquare,
  Phone,
  X,
} from 'lucide-react';
import { BookingRecord, StudioSettings } from '../../types/salon';
import { formatDateFr, formatDuration, formatPrice } from '../../lib/availability';
import { buildClientConfirmationMessage, buildClientSmsHref } from '../../lib/bookingExtras';
import { buildInstagramUrl } from '../SocialLinks';

interface AdminRequestsTabProps {
  bookings: BookingRecord[];
  settings: StudioSettings;
  onValidate: (bookingId: string) => void;
  onDecline: (bookingId: string, reason?: string) => void;
  onResolveChangeRequest: (bookingId: string, cancelBooking: boolean) => void;
}

export function AdminRequestsTab({
  bookings,
  settings,
  onValidate,
  onDecline,
  onResolveChangeRequest,
}: AdminRequestsTabProps) {
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [lastValidatedId, setLastValidatedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedMsgId, setExpandedMsgId] = useState<string | null>(null);

  const pending = bookings
    .filter((b) => b.status === 'pending_deposit')
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));

  const recentConfirmed = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === 'confirmed');
    return confirmed
      .sort((a, b) => {
        if (a.id === lastValidatedId) return -1;
        if (b.id === lastValidatedId) return 1;
        return `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`);
      })
      .slice(0, 6);
  }, [bookings, lastValidatedId]);

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2400);
  };

  const changeRequests = bookings.filter((b) => b.changeRequest?.status === 'open');

  return (
    <div className="space-y-8">
      {/* Pending deposit bookings */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl text-zinc-900">
              Demandes à valider ({pending.length})
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Validez après réception de l’acompte pour débloquer automatiquement l’adresse
              chez la cliente.
            </p>
          </div>
        </div>

        {pending.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-black/15 p-8 text-center text-sm text-zinc-500">
            Aucune demande en attente pour le moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pending.map((bk) => (
              <article
                key={bk.id}
                className="rounded-[24px] border border-black/8 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[10px] text-zinc-400">
                        {bk.reference}
                      </span>
                      <h3 className="text-base font-semibold text-zinc-900">
                        {bk.clientName}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#A95E76]" />
                          {bk.clientPhone}
                        </span>
                        {bk.clientInstagram && (
                          <span className="inline-flex items-center gap-1">
                            <Instagram className="w-3 h-3 text-[#A95E76]" />
                            {bk.clientInstagram}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-base font-semibold text-zinc-900">
                        {formatPrice(bk.totalPrice)}
                      </p>
                      <p className="text-[11px] text-[#A95E76] font-medium">
                        Acompte {formatPrice(bk.depositAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FCF8FA] p-3.5 text-xs space-y-1.5">
                    <p className="font-semibold text-zinc-900">
                      {bk.serviceName}
                      {bk.isModelRate && (
                        <span className="ml-2 text-[10px] text-[#A95E76] bg-white px-2 py-0.5 rounded-full border border-[#EAD4DF]">
                          Tarif modèle
                        </span>
                      )}
                    </p>
                    {bk.addonNames.length > 0 && (
                      <p className="text-zinc-600">Options : {bk.addonNames.join(', ')}</p>
                    )}
                    <p className="text-zinc-700 capitalize inline-flex items-center gap-1.5 pt-1">
                      <Clock className="w-3.5 h-3.5 text-[#A95E76]" />
                      {formatDateFr(bk.date)} · {bk.startTime}–{bk.endTime} (
                      {formatDuration(bk.totalDurationMin)})
                    </p>
                  </div>

                  {bk.notes && (
                    <p className="text-xs text-zinc-600 italic leading-relaxed">
                      « {bk.notes} »
                    </p>
                  )}

                  {bk.inspirationImage && (
                    <button
                      type="button"
                      onClick={() => setZoomImage(bk.inspirationImage!)}
                      className="flex items-center gap-3 p-2 rounded-2xl border border-black/8 hover:border-[#B86B85] transition-colors w-full text-left cursor-pointer"
                    >
                      <img
                        src={bk.inspirationImage}
                        alt={`Inspiration de ${bk.clientName}`}
                        className="w-14 h-14 rounded-xl object-cover shrink-0"
                      />
                      <span className="text-xs text-zinc-700 font-medium inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-[#A95E76]" />
                        Voir la photo d’inspiration
                      </span>
                    </button>
                  )}
                </div>

                {declineTargetId === bk.id ? (
                  <div className="space-y-2 pt-3 border-t border-black/6">
                    <input
                      type="text"
                      value={declineReason}
                      onChange={(e) => setDeclineReason(e.target.value)}
                      placeholder="Motif (facultatif) : acompte non reçu, indispo…"
                      className="w-full rounded-xl border border-black/12 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDeclineTargetId(null);
                          setDeclineReason('');
                        }}
                        className="px-3 py-1.5 rounded-full border border-black/10 text-xs text-zinc-600 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDecline(bk.id, declineReason);
                          setDeclineTargetId(null);
                          setDeclineReason('');
                        }}
                        className="px-4 py-1.5 rounded-full bg-[#9E2A43] text-white text-xs font-medium cursor-pointer"
                      >
                        Confirmer le refus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-black/6">
                    <button
                      type="button"
                      onClick={() => setDeclineTargetId(bk.id)}
                      className="py-2.5 rounded-full border border-black/12 text-xs font-medium text-zinc-700 hover:bg-[#FDECEF] hover:text-[#9E2A43] hover:border-[#F6C8D2] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Refuser</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLastValidatedId(bk.id);
                        setExpandedMsgId(bk.id);
                        onValidate(bk.id);
                      }}
                      className="py-2.5 rounded-full bg-[#1D6B42] text-white text-xs font-medium hover:bg-[#165534] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Valider</span>
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Open modification/cancellation requests */}
      {changeRequests.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-2xl text-zinc-900">
            Demandes de modification / annulation ({changeRequests.length})
          </h3>
          <div className="space-y-3">
            {changeRequests.map((bk) => (
              <div
                key={bk.id}
                className="rounded-2xl border border-[#EED6AC] bg-[#FDF9F1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-3.5 h-3.5 text-[#8F5B12]" />
                    <strong className="text-zinc-900">{bk.clientName}</strong>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-medium text-[#8F5B12] border border-[#EED6AC]">
                      {bk.changeRequest?.type === 'cancel' ? 'Annulation' : 'Modification'}
                    </span>
                  </div>
                  <p className="text-zinc-600 capitalize">
                    RDV : {formatDateFr(bk.date)} à {bk.startTime} — {bk.serviceName}
                  </p>
                  <p className="text-zinc-800 italic">« {bk.changeRequest?.message} »</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResolveChangeRequest(bk.id, false)}
                    className="px-3.5 py-2 rounded-full bg-white border border-black/10 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    Marquer traitée
                  </button>
                  {bk.changeRequest?.type === 'cancel' && (
                    <button
                      type="button"
                      onClick={() => onResolveChangeRequest(bk.id, true)}
                      className="px-3.5 py-2 rounded-full bg-[#9E2A43] text-white text-xs font-medium cursor-pointer"
                    >
                      Annuler le RDV
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pre-filled confirmation messages for validated bookings */}
      {recentConfirmed.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl text-zinc-900">
              Confirmations à envoyer ({recentConfirmed.length})
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Message pré-rempli avec la date, l’acompte reçu, le solde sur place et l’adresse du studio.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recentConfirmed.map((bk) => {
              const message = buildClientConfirmationMessage(bk, settings);
              const isJustValidated = bk.id === lastValidatedId;
              const isExpanded = expandedMsgId === bk.id || isJustValidated;
              const isCopied = copiedId === bk.id;
              const remaining = Math.max(0, bk.totalPrice - bk.depositAmount);

              return (
                <article
                  key={bk.id}
                  className={`rounded-[24px] border p-5 space-y-3 ${
                    isJustValidated
                      ? 'border-[#B6E2C9] bg-[#F2FBF6]'
                      : 'border-black/8 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-zinc-400">
                          {bk.reference}
                        </span>
                        {isJustValidated && (
                          <span className="text-[10px] font-semibold text-[#1D6B42]">
                            Validé à l’instant
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-900 mt-0.5">
                        {bk.clientName}
                      </h3>
                      <p className="text-xs text-zinc-600 capitalize mt-0.5">
                        {formatDateFr(bk.date)} · {bk.startTime}–{bk.endTime} · {bk.serviceName}
                      </p>
                    </div>
                    <div className="text-right tabular-nums shrink-0 text-xs">
                      <p className="font-semibold text-zinc-900">
                        Reste {formatPrice(remaining)}
                      </p>
                      <p className="text-[11px] text-[#1D6B42]">
                        Acompte {formatPrice(bk.depositAmount)}
                      </p>
                    </div>
                  </div>

                  {isExpanded && (
                    <pre className="rounded-2xl bg-white/90 border border-black/8 p-3.5 text-xs text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed">
                      {message}
                    </pre>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void copyMessage(bk.id, message)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{isCopied ? 'Copié' : 'Copier le message'}</span>
                    </button>

                    {bk.clientPhone && (
                      <a
                        href={buildClientSmsHref(message, bk.clientPhone)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/12 bg-white text-xs font-medium text-zinc-800 hover:bg-[#FCF3F7]"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#A95E76]" />
                        <span>SMS</span>
                      </a>
                    )}

                    {bk.clientInstagram && (
                      <a
                        href={buildInstagramUrl(bk.clientInstagram)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void copyMessage(bk.id, message)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/12 bg-white text-xs font-medium text-zinc-800 hover:bg-[#FCF3F7]"
                      >
                        <Instagram className="w-3.5 h-3.5 text-[#A95E76]" />
                        <span>Instagram</span>
                      </a>
                    )}

                    {!isJustValidated && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMsgId((prev) => (prev === bk.id ? null : bk.id))
                        }
                        className="ml-auto text-[11px] font-medium text-zinc-500 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
                      >
                        {isExpanded ? 'Masquer' : 'Aperçu'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Zoom modal for inspiration photo */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div className="relative max-w-lg w-full">
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Fermer l’image"
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white text-zinc-900 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomImage}
              alt="Inspiration cliente"
              className="w-full max-h-[80vh] object-contain rounded-2xl bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
