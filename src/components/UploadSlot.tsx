import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { compressImageForCloud } from '../utils/customImages';

interface UploadSlotProps {
  src?: string;
  alt: string;
  label?: string;
  className?: string;
  imgClassName?: string;
  maxDimension?: number;
  readOnly?: boolean;
  onUpload: (dataUrl: string) => void;
  onRemove?: () => void;
  children?: React.ReactNode;
}

export function UploadSlot({
  src,
  alt,
  label = 'Ajouter votre photo',
  className = '',
  imgClassName = 'object-cover object-center',
  maxDimension = 1200,
  readOnly = false,
  onUpload,
  onRemove,
  children,
}: UploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await compressImageForCloud(file, Math.min(maxDimension, 920), 320_000);
      onUpload(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’import');
    } finally {
      setBusy(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  return (
    <div
      onDragOver={
        readOnly
          ? undefined
          : (e) => {
              e.preventDefault();
              setDragging(true);
            }
      }
      onDragLeave={readOnly ? undefined : () => setDragging(false)}
      onDrop={readOnly ? undefined : handleDrop}
      className={`relative group overflow-hidden ${className} ${
        dragging ? 'ring-2 ring-[#C9859B]' : ''
      }`}
    >
      {!readOnly && (
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleChange}
          className="hidden"
        />
      )}

      {src ? (
        <>
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className={`w-full h-full ${imgClassName}`}
          />
          {children}
          {!readOnly && (
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                disabled={busy}
                aria-label="Changer la photo"
                className="px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-sm text-zinc-900 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-sm border border-black/8 hover:bg-white cursor-pointer"
              >
                <Camera className="w-3 h-3" />
                <span>{busy ? '...' : 'Changer'}</span>
              </button>
              {onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                  }}
                  aria-label="Supprimer la photo"
                  className="w-7 h-7 rounded-full bg-white/95 backdrop-blur-sm text-zinc-700 hover:text-red-600 flex items-center justify-center shadow-sm border border-black/8 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </>
      ) : readOnly ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-gradient-to-br from-[#FBF7F9] via-[#F7EEF2] to-[#F3E5EC] border border-[#EFE0E7] rounded-[inherit]">
          <span className="font-display text-lg text-[#C0899D]">lya</span>
          {children}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-gradient-to-br from-[#FBF7F9] via-[#F7EEF2] to-[#F3E5EC] hover:from-[#F8EEF3] hover:to-[#EFDCE5] transition-colors cursor-pointer border border-dashed border-[#DEC0CC] rounded-[inherit]"
        >
          <span className="w-9 h-9 rounded-full bg-white/90 border border-black/6 flex items-center justify-center text-[#A95E76] shadow-2xs">
            <ImagePlus className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-medium text-zinc-600">
            {busy ? 'Import...' : label}
          </span>
          {error && <span className="text-[10px] text-red-600">{error}</span>}
          {children}
        </button>
      )}
    </div>
  );
}
