import { useState } from 'react';
import { ImagePlus } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FBF7F9] to-[#F3E5EC] text-[#B07A8E] p-3 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImagePlus className="w-4 h-4 opacity-70" strokeWidth={1.5} />
        {fallbackTitle && (
          <span className="font-editorial text-sm text-zinc-600 text-center mt-1 line-clamp-1">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
