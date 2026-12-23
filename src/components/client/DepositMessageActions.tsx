import { useState } from 'react';
import { Check, Copy, ExternalLink, Instagram, MessageCircle } from 'lucide-react';
import { BookingRecord, StudioSettings } from '../../types/salon';
import { buildDepositMessage, buildSmsHref } from '../../lib/depositMessage';
import { sanitizePaymentLink } from '../../lib/bookingExtras';
import {
  buildInstagramUrl,
  buildSnapchatUrl,
  formatHandle,
  SnapchatIcon,
} from '../SocialLinks';

interface DepositMessageActionsProps {
  booking: Pick<
    BookingRecord,
    'reference' | 'clientName' | 'serviceName' | 'date' | 'startTime' | 'depositAmount'
  >;
  settings: Pick<
    StudioSettings,
    | 'brandName'
    | 'instagramHandle'
    | 'snapchatHandle'
    | 'studioPhone'
    | 'paymentLink'
    | 'paymentLinkLabel'
  >;
  compact?: boolean;
}

export function DepositMessageActions({
  booking,
  settings,
  compact = false,
}: DepositMessageActionsProps) {
  const [copiedKey, setCopiedKey] = useState<'copy' | 'ig' | 'snap' | null>(null);
  const message = buildDepositMessage(booking, settings.brandName);
  const smsHref = buildSmsHref(message, settings.studioPhone);
  const safePaymentUrl = sanitizePaymentLink(settings.paymentLink);
  const paymentLabel =
    settings.paymentLinkLabel?.trim() ||
    `Payer l’acompte (${booking.depositAmount} €)`;

  const handleCopy = async (key: 'copy' | 'ig' | 'snap') => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Clipboard API unavailable in restricted webviews
    }
  };

  return (
    <div className="space-y-2.5 text-left">
      {safePaymentUrl && (
        <a
          href={safePaymentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-4 rounded-full bg-[#1D6B42] hover:bg-[#165534] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-2xs"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>{paymentLabel}</span>
        </a>
      )}
      <div className="rounded-xl bg-white border border-black/8 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-medium">
            Message pré-rempli à envoyer
          </span>
          <button
            type="button"
            onClick={() => void handleCopy('copy')}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer whitespace-nowrap"
          >
            {copiedKey === 'copy' ? (
              <>
                <Check className="w-3 h-3" />
                <span>Copié</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copier</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[11px] text-zinc-700 leading-relaxed select-all">{message}</p>
      </div>

      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}>
        <a
          href={buildInstagramUrl(settings.instagramHandle)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void handleCopy('ig')}
          className="w-full py-2.5 px-3.5 rounded-full bg-gradient-to-r from-[#C86B92] to-[#A95E76] hover:opacity-95 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
        >
          <Instagram className="w-3.5 h-3.5 shrink-0" />
          <span>
            {copiedKey === 'ig'
              ? 'Copié · Instagram'
              : compact
              ? 'Instagram'
              : `Instagram (${formatHandle(settings.instagramHandle)})`}
          </span>
        </a>

        <a
          href={buildSnapchatUrl(settings.snapchatHandle)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void handleCopy('snap')}
          className="w-full py-2.5 px-3.5 rounded-full bg-[#FFFC00] hover:bg-[#F5F200] text-zinc-950 text-xs font-medium inline-flex items-center justify-center gap-2 border border-black/10 transition-colors whitespace-nowrap"
        >
          <SnapchatIcon className="w-3.5 h-3.5 shrink-0" />
          <span>
            {copiedKey === 'snap'
              ? 'Copié · Snapchat'
              : compact
              ? 'Snapchat'
              : `Snapchat (${formatHandle(settings.snapchatHandle)})`}
          </span>
        </a>

        <a
          href={smsHref}
          className="w-full py-2.5 px-3.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'SMS' : 'Envoyer par SMS'}</span>
        </a>
      </div>
      <p className="text-[10px] text-zinc-500 leading-snug">
        Le message est copié automatiquement en ouvrant Instagram ou Snapchat pour que vous n’ayez
        plus qu’à le coller.
      </p>
    </div>
  );
}
