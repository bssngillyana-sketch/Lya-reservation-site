import { Instagram } from 'lucide-react';

function sanitizeSocialHandle(handle: string, fallback: string): string {
  const cleaned = handle
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned || fallback;
}

export function buildInstagramUrl(handle: string): string {
  const clean = sanitizeSocialHandle(handle, 'artbylyas');
  return `https://www.instagram.com/${encodeURIComponent(clean)}/`;
}

export function buildSnapchatUrl(handle: string): string {
  const clean = sanitizeSocialHandle(handle, 'illyana.bssng');
  return `https://www.snapchat.com/add/${encodeURIComponent(clean)}`;
}

export function formatHandle(handle: string): string {
  const clean = handle
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');
  return clean ? `@${clean}` : '';
}

export function SnapchatIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3.2c-2.9 0-4.9 2.1-4.9 5.3v1.9c-.4.1-.9.2-1.3.1-.4-.1-.8.2-.8.6 0 .5.6.9 1.5 1.1.2.1.3.3.2.5-.6 1.5-1.9 2.8-3.4 3.3-.4.1-.5.6-.2.9.6.5 1.6.8 2.4.9.1.4.2 1.1.6 1.1.5 0 1-.4 1.9-.4.9 0 1.3.9 2.6.9.7 0 1.1-.1 1.4-.1s.7.1 1.4.1c1.3 0 1.7-.9 2.6-.9.9 0 1.4.4 1.9.4.4 0 .5-.7.6-1.1.8-.1 1.8-.4 2.4-.9.3-.3.2-.8-.2-.9-1.5-.5-2.8-1.8-3.4-3.3-.1-.2 0-.4.2-.5.9-.2 1.5-.6 1.5-1.1 0-.4-.4-.7-.8-.6-.4.1-.9 0-1.3-.1V8.5c0-3.2-2-5.3-4.9-5.3Z" />
    </svg>
  );
}

interface SocialPillLinksProps {
  instagramHandle: string;
  snapchatHandle: string;
  className?: string;
}

export function SocialPillLinks({
  instagramHandle,
  snapchatHandle,
  className = '',
}: SocialPillLinksProps) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-2 ${className}`}>
      <a
        href={buildInstagramUrl(instagramHandle)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#EBCAD8] text-[#9E4E6B] text-[11px] font-medium hover:bg-[#FCF3F7] transition-colors"
      >
        <Instagram className="w-3.5 h-3.5 shrink-0" />
        <span>{formatHandle(instagramHandle)}</span>
      </a>
      <a
        href={buildSnapchatUrl(snapchatHandle)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFFBE0] border border-[#EFE283] text-zinc-900 text-[11px] font-medium hover:bg-[#FFF6B8] transition-colors"
      >
        <SnapchatIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{formatHandle(snapchatHandle)}</span>
      </a>
    </div>
  );
}
