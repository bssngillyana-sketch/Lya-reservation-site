import { useState } from 'react';
import { Download, Plus, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstallNatively, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canInstallNatively) {
      await promptInstall();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Installer l’application sur votre téléphone"
        className={`inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/85 hover:bg-white text-zinc-700 hover:text-zinc-950 transition-colors cursor-pointer shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-[11px] font-medium' : 'px-3.5 py-1.5 text-xs font-medium'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-[#A95E76]" />
        <span className={compact ? 'hidden sm:inline' : ''}>Installer</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/45 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-black/8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#A95E76] font-semibold">
                  Application mobile
                </p>
                <h3 className="font-display text-2xl text-zinc-900 mt-0.5">
                  Installer Art by Lya
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full border border-black/10 flex items-center justify-center text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-zinc-700">
                <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF2F5]">
                  <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 text-[#A95E76] border border-black/6">
                    <Share className="w-4 h-4" />
                  </span>
                  <span>
                    Appuyez sur <strong>Partager</strong> en bas de Safari.
                  </span>
                </li>
                <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF2F5]">
                  <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 text-[#A95E76] border border-black/6">
                    <Plus className="w-4 h-4" />
                  </span>
                  <span>
                    Choisissez <strong>Sur l’écran d’accueil</strong> puis{' '}
                    <strong>Ajouter</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <p className="text-sm text-zinc-600 leading-relaxed">
                Ouvrez le menu de votre navigateur (les trois points en haut à droite), puis
                sélectionnez <strong>Installer l’application</strong> ou{' '}
                <strong>Ajouter à l’écran d’accueil</strong>.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
