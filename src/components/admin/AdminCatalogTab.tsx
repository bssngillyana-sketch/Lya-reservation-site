import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  AddonOption,
  GalleryItem,
  NAIL_CATEGORIES,
  NailCategory,
  ServiceItem,
  StudioSettings,
} from '../../types/salon';
import { formatDuration, formatPrice } from '../../lib/availability';
import { getPriceFilterOptions, normalizePriceThresholds } from '../../lib/catalogFilters';
import { UploadSlot } from '../UploadSlot';

interface AdminCatalogTabProps {
  settings: StudioSettings;
  services: ServiceItem[];
  addons: AddonOption[];
  gallery: GalleryItem[];
  onUpsertService: (service: ServiceItem) => void;
  onDeleteService: (serviceId: string) => void;
  onDeleteCategory?: (category: string) => void;
  onUpsertAddon: (addon: AddonOption) => void;
  onDeleteAddon: (addonId: string) => void;
  onUpsertGalleryItem: (item: GalleryItem) => void;
  onDeleteGalleryItem: (itemId: string) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onResetDemoData: () => void;
}

export function AdminCatalogTab({
  settings,
  services,
  addons,
  gallery,
  onUpsertService,
  onDeleteService,
  onDeleteCategory,
  onUpsertAddon,
  onDeleteAddon,
  onUpsertGalleryItem,
  onDeleteGalleryItem,
  onUpdateSettings,
  onResetDemoData,
}: AdminCatalogTabProps) {
  const [section, setSection] = useState<'services' | 'addons' | 'gallery' | 'settings'>('services');

  // Dynamic custom categories ("Gel-X", "Polygel", ..., plus anything added by the user)
  const categories = useMemo(() => {
    const base =
      settings.categories && settings.categories.length > 0
        ? settings.categories
        : NAIL_CATEGORIES;
    const seen = new Set(base.map((c) => c.toLowerCase()));
    const merged = [...base];
    for (const s of services) {
      if (s.category && !seen.has(s.category.toLowerCase())) {
        seen.add(s.category.toLowerCase());
        merged.push(s.category);
      }
    }
    for (const g of gallery) {
      if (g.category && !seen.has(g.category.toLowerCase())) {
        seen.add(g.category.toLowerCase());
        merged.push(g.category);
      }
    }
    return merged;
  }, [settings.categories, services, gallery]);

  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [galNewCatOpen, setGalNewCatOpen] = useState(false);
  const [galNewCatInput, setGalNewCatInput] = useState('');
  const [catBarInput, setCatBarInput] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);
  const [savedLowThreshold, savedHighThreshold] = normalizePriceThresholds(
    settings.priceFilterThresholds,
  );
  const [lowThresholdDraft, setLowThresholdDraft] = useState(String(savedLowThreshold));
  const [highThresholdDraft, setHighThresholdDraft] = useState(String(savedHighThreshold));

  useEffect(() => {
    setLowThresholdDraft(String(savedLowThreshold));
    setHighThresholdDraft(String(savedHighThreshold));
  }, [savedLowThreshold, savedHighThreshold]);

  const commitThresholds = (rawLow: string, rawHigh: string) => {
    const parsedLow = Number(rawLow);
    const parsedHigh = Number(rawHigh);
    const [nextLow, nextHigh] = normalizePriceThresholds([
      Number.isFinite(parsedLow) ? parsedLow : savedLowThreshold,
      Number.isFinite(parsedHigh) ? parsedHigh : savedHighThreshold,
    ]);
    setLowThresholdDraft(String(nextLow));
    setHighThresholdDraft(String(nextHigh));
    onUpdateSettings({ priceFilterThresholds: [nextLow, nextHigh] });
  };

  // New Service form
  const [srvKind, setSrvKind] = useState<'standard' | 'model'>('standard');
  const [srvName, setSrvName] = useState('');
  const [srvCat, setSrvCat] = useState<NailCategory>(categories[0] ?? 'Gel-X');
  const [srvPrice, setSrvPrice] = useState('35');
  const [srvOriginalPrice, setSrvOriginalPrice] = useState('');
  const [srvDuration, setSrvDuration] = useState('75');
  const [srvModelEnabled, setSrvModelEnabled] = useState(false);
  const [srvModelPrice, setSrvModelPrice] = useState('25');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvImage, setSrvImage] = useState<string | undefined>(undefined);
  const [srvAddedMsg, setSrvAddedMsg] = useState(false);

  // New Addon form
  const [addName, setAddName] = useState('');
  const [addPrice, setAddPrice] = useState('10');
  const [addDuration, setAddDuration] = useState('15');
  const [addDesc, setAddDesc] = useState('');
  const [addAddedMsg, setAddAddedMsg] = useState(false);

  // New Gallery form
  const [galTitle, setGalTitle] = useState('');
  const [galCat, setGalCat] = useState<NailCategory>(
    categories.includes('Nail Art Douyin') ? 'Nail Art Douyin' : (categories[0] ?? 'Gel-X'),
  );
  const [galServiceId, setGalServiceId] = useState(services[0]?.id ?? '');
  const [galCaption, setGalCaption] = useState('');
  const [galImage, setGalImage] = useState<string | undefined>(undefined);
  const [galAddedMsg, setGalAddedMsg] = useState(false);

  const [savedNotice, setSavedNotice] = useState(false);

  const addCategory = (rawName: string): string | null => {
    const trimmed = rawName.trim();
    if (!trimmed) return null;
    const existing = categories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const nextCategories = [...categories, trimmed];
    onUpdateSettings({ categories: nextCategories });
    return trimmed;
  };

  const removeCategory = (cat: string) => {
    if (categories.length <= 1) return;
    const nextCategories = categories.filter((c) => c !== cat);
    onUpdateSettings({ categories: nextCategories });
    if (srvCat === cat) setSrvCat(nextCategories[0]);
    if (galCat === cat) setGalCat(nextCategories[0]);
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvName.trim()) return;
    const isModelOnly = srvKind === 'model';
    const parsedOriginal = srvOriginalPrice.trim() ? Number(srvOriginalPrice) : undefined;
    onUpsertService({
      id: '',
      name: srvName.trim(),
      category: srvCat,
      description:
        srvDesc.trim() ||
        (isModelOnly
          ? 'Pose à tarif modèle (photo avant/après possible).'
          : 'Pose soignée et finitions brillantes.'),
      durationMin: Math.max(10, Number(srvDuration) || 60),
      price: Math.max(0, Number(srvPrice) || 0),
      originalPrice:
        parsedOriginal !== undefined && Number.isFinite(parsedOriginal) && parsedOriginal > 0
          ? Math.max(0, parsedOriginal)
          : undefined,
      isModelOnly,
      modelModeEnabled: !isModelOnly && srvModelEnabled,
      modelPrice:
        !isModelOnly && srvModelEnabled ? Math.max(0, Number(srvModelPrice) || 0) : undefined,
      visible: true,
      image: srvImage,
    });
    setSrvName('');
    setSrvOriginalPrice('');
    setSrvDesc('');
    setSrvImage(undefined);
    setSrvAddedMsg(true);
    setTimeout(() => setSrvAddedMsg(false), 2200);
  };

  const handleAddAddon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    onUpsertAddon({
      id: '',
      name: addName.trim(),
      description: addDesc.trim(),
      price: Number(addPrice) || 5,
      durationMin: Number(addDuration) || 10,
      visible: true,
    });
    setAddName('');
    setAddDesc('');
    setAddAddedMsg(true);
    setTimeout(() => setAddAddedMsg(false), 2200);
  };

  const handleAddGallery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!galTitle.trim()) return;
    onUpsertGalleryItem({
      id: '',
      title: galTitle.trim(),
      category: galCat,
      caption: galCaption.trim(),
      serviceId: galServiceId || services[0]?.id || '',
      addonIds: [],
      visible: true,
      image: galImage,
    });
    setGalTitle('');
    setGalCaption('');
    setGalImage(undefined);
    setGalAddedMsg(true);
    setTimeout(() => setGalAddedMsg(false), 2200);
  };

  const notifySaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'services', label: `Prestations (${services.length})` },
          { id: 'addons', label: `Options (${addons.length})` },
          { id: 'gallery', label: `Galerie (${gallery.length})` },
          { id: 'settings', label: 'Règles & Paramètres' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id as typeof section)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
              section === tab.id
                ? 'bg-zinc-900 text-white'
                : 'bg-[#FAF2F5] text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SERVICES */}
      {section === 'services' && (
        <div className="space-y-5">
          {/* LAUNCH OFFER & PRICE FILTER BRACKETS */}
          {(() => {
            const [lowThreshold, highThreshold] = normalizePriceThresholds(
              settings.priceFilterThresholds,
            );
            const previewOptions = getPriceFilterOptions([lowThreshold, highThreshold]).slice(1);
            return (
              <div className="rounded-[24px] border border-[#EBCAD8] bg-[#FCF4F7]/65 p-4 sm:p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl text-zinc-900">
                      Offre de lancement & filtres de prix
                    </h3>
                    <p className="text-[11px] text-zinc-600 mt-0.5">
                      Modifiez librement le libellé affiché et les tranches du filtre Budget côté cliente.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-black/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.launchOfferActive)}
                      onChange={(e) =>
                        onUpdateSettings({ launchOfferActive: e.target.checked })
                      }
                      className="accent-[#A95E76] w-4 h-4"
                    />
                    <span className="font-medium text-zinc-800">Offre de lancement active</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block sm:col-span-1">
                    <span className="text-[11px] font-medium text-zinc-700">
                      Texte de l’offre
                    </span>
                    <input
                      type="text"
                      placeholder="Offre de lancement"
                      value={settings.launchOfferLabel ?? 'Offre de lancement'}
                      onChange={(e) =>
                        onUpdateSettings({ launchOfferLabel: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-700">
                      Palier Budget 1 (€)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1999}
                      value={lowThresholdDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLowThresholdDraft(val);
                        const num = Number(val);
                        if (val.trim() !== '' && Number.isFinite(num) && num >= 0 && num < highThreshold) {
                          onUpdateSettings({
                            priceFilterThresholds: [Math.round(num), highThreshold],
                          });
                        }
                      }}
                      onBlur={() => commitThresholds(lowThresholdDraft, highThresholdDraft)}
                      className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 tabular-nums"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-700">
                      Palier Budget 2 (€)
                    </span>
                    <input
                      type="number"
                      min={lowThreshold + 1}
                      max={2000}
                      value={highThresholdDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHighThresholdDraft(val);
                        const num = Number(val);
                        if (val.trim() !== '' && Number.isFinite(num) && num > lowThreshold) {
                          onUpdateSettings({
                            priceFilterThresholds: [lowThreshold, Math.round(num)],
                          });
                        }
                      }}
                      onBlur={() => commitThresholds(lowThresholdDraft, highThresholdDraft)}
                      className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 tabular-nums"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 pt-1">
                  <span>Aperçu filtres Budget :</span>
                  {previewOptions.map((opt) => (
                    <span
                      key={opt.value}
                      className="px-2.5 py-1 rounded-full bg-white border border-black/8 font-medium text-zinc-800 tabular-nums"
                    >
                      {opt.label}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          <form
            onSubmit={handleAddService}
            className="rounded-[24px] border border-black/8 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-2xl text-zinc-900">
                {srvKind === 'model'
                  ? 'Ajouter une prestation modèle'
                  : 'Ajouter une prestation'}
              </h3>

              {/* Standard vs Modèle switch */}
              <div className="inline-flex rounded-full bg-[#FAF2F5] border border-black/6 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSrvKind('standard');
                    if (srvPrice === '30') setSrvPrice('45');
                  }}
                  className={`px-3.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                    srvKind === 'standard'
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSrvKind('model');
                    setSrvPrice('30');
                    setSrvModelEnabled(false);
                  }}
                  className={`px-3.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                    srvKind === 'model'
                      ? 'bg-[#A95E76] text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Modèle
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              {/* Photo upload directly in creation form */}
              <div className="w-full sm:w-28 h-32 sm:h-auto shrink-0 rounded-2xl overflow-hidden bg-[#FAF2F5]">
                <UploadSlot
                  src={srvImage}
                  alt="Photo de la nouvelle prestation"
                  label="Votre photo"
                  className="w-full h-full min-h-[120px] rounded-2xl"
                  maxDimension={900}
                  onUpload={(url) => setSrvImage(url)}
                  onRemove={srvImage ? () => setSrvImage(undefined) : undefined}
                />
              </div>

              <div className="flex-1 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-600">
                      Nom de la prestation *
                    </span>
                    <input
                      type="text"
                      placeholder={
                        srvKind === 'model'
                          ? 'Ex. Modèle Gel-X Douyin'
                          : 'Ex. Pose Gel-X Aura'
                      }
                      value={srvName}
                      onChange={(e) => setSrvName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                    />
                  </label>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-zinc-600">
                        Catégorie / Type
                      </span>
                      <button
                        type="button"
                        onClick={() => setNewCatOpen((v) => !v)}
                        className="text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer"
                      >
                        {newCatOpen ? 'Fermer' : '+ Autre'}
                      </button>
                    </div>
                    <select
                      value={srvCat}
                      onChange={(e) => {
                        if (e.target.value === '__new__') {
                          setNewCatOpen(true);
                          return;
                        }
                        setSrvCat(e.target.value);
                      }}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__new__">+ Créer une autre catégorie…</option>
                    </select>
                    {newCatOpen && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Ex. Gainage, Pédicure, Cils, Autre…"
                          value={newCatInput}
                          onChange={(e) => setNewCatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const added = addCategory(newCatInput);
                              if (added) {
                                setSrvCat(added);
                                setNewCatInput('');
                                setNewCatOpen(false);
                              }
                            }
                          }}
                          className="flex-1 min-w-0 rounded-xl border border-[#D9A7BA] bg-[#FCF2F7]/50 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const added = addCategory(newCatInput);
                            if (added) {
                              setSrvCat(added);
                              setNewCatInput('');
                              setNewCatOpen(false);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#A95E76] text-white text-[11px] font-medium shrink-0 cursor-pointer"
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-600">
                      {srvKind === 'model' ? 'Tarif modèle (€)' : 'Prix / lancement (€)'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={srvPrice}
                      onChange={(e) => setSrvPrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-600">
                      Prix de base barré (€)
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="Ex. 45 (optionnel)"
                      value={srvOriginalPrice}
                      onChange={(e) => setSrvOriginalPrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-600">Durée (min)</span>
                    <input
                      type="number"
                      min={10}
                      step={5}
                      value={srvDuration}
                      onChange={(e) => setSrvDuration(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-medium text-zinc-600">
                    Courte description
                  </span>
                  <input
                    type="text"
                    placeholder="Détails, forme, tenue, conditions modèle…"
                    value={srvDesc}
                    onChange={(e) => setSrvDesc(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {srvKind === 'standard' ? (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={srvModelEnabled}
                      onChange={(e) => setSrvModelEnabled(e.target.checked)}
                      className="accent-[#A95E76] w-4 h-4"
                    />
                    <span>Proposer aussi en tarif Modèle</span>
                  </label>
                  {srvModelEnabled && (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-zinc-500">Prix modèle :</span>
                      <input
                        type="number"
                        min={0}
                        value={srvModelPrice}
                        onChange={(e) => setSrvModelPrice(e.target.value)}
                        className="w-20 rounded-lg border border-[#D9A7BA] px-2.5 py-1.5 tabular-nums"
                      />
                      <span>€</span>
                    </label>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-[#A95E76] font-medium">
                  Apparaîtra avec le badge « Modèle » dans le catalogue
                </span>
              )}

              <div className="flex items-center gap-3">
                {srvAddedMsg && (
                  <span className="text-xs font-medium text-[#1D6B42]">Ajoutée !</span>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{srvKind === 'model' ? 'Ajouter le modèle' : 'Ajouter'}</span>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-black/6 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
              <span>Besoin d’ajouter un supplément (dépose, French, strass, soin…) ?</span>
              <button
                type="button"
                onClick={() => setSection('addons')}
                className="font-semibold text-[#A95E76] hover:underline cursor-pointer"
              >
                Ajouter une option / autre →
              </button>
            </div>
          </form>

          {/* CATEGORIES MANAGER */}
          <div className="rounded-[24px] border border-black/8 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-900">
                Catégories & types de prestations ({categories.length})
              </p>
              <span className="text-[11px] text-zinc-500">
                Visibles en filtres côté cliente
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const srvCount = services.filter((s) => s.category === cat).length;
                const galCount = gallery.filter((g) => g.category === cat).length;
                const usedCount = srvCount + galCount;
                const isConfirming = confirmDeleteCat === cat;

                return (
                  <div
                    key={cat}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-medium ${
                      isConfirming
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-[#FAF2F5] border-[#EBCAD8]/70 text-zinc-800'
                    }`}
                  >
                    <span>
                      {cat}
                      {srvCount > 0 ? ` (${srvCount})` : ''}
                    </span>
                    {categories.length > 1 && usedCount === 0 && (
                      <button
                        type="button"
                        onClick={() => removeCategory(cat)}
                        title={`Supprimer ${cat}`}
                        aria-label={`Supprimer ${cat}`}
                        className="text-zinc-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {categories.length > 1 && usedCount > 0 && onDeleteCategory && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCat(cat)}
                        title={`Retirer ${cat} et ses prestations`}
                        className="text-zinc-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    {isConfirming && onDeleteCategory && (
                      <div className="inline-flex items-center gap-1.5 ml-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCategory(cat);
                            setConfirmDeleteCat(null);
                            if (srvCat === cat) {
                              const fallback = categories.find((c) => c !== cat);
                              if (fallback) setSrvCat(fallback);
                            }
                          }}
                          className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          Supprimer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(null)}
                          className="text-[10px] text-zinc-600 hover:underline cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Ajouter une catégorie (ex. Semi-permanent, Gainage, Soin, Autre…)"
                value={catBarInput}
                onChange={(e) => setCatBarInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const added = addCategory(catBarInput);
                    if (added) {
                      setSrvCat(added);
                      setCatBarInput('');
                    }
                  }
                }}
                className="flex-1 min-w-0 rounded-xl border border-black/12 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const added = addCategory(catBarInput);
                  if (added) {
                    setSrvCat(added);
                    setCatBarInput('');
                  }
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {services.map((srv) => (
              <div
                key={srv.id}
                className={`rounded-2xl border bg-white p-4 flex flex-col sm:flex-row gap-4 justify-between ${
                  srv.visible ? 'border-black/8' : 'border-dashed border-black/15 opacity-65'
                }`}
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-[#FAF2F5]">
                  <UploadSlot
                    src={srv.image}
                    alt={srv.name}
                    label="Photo"
                    className="w-full h-full"
                    maxDimension={600}
                    onUpload={(url) => onUpsertService({ ...srv, image: url })}
                    onRemove={
                      srv.image ? () => onUpsertService({ ...srv, image: undefined }) : undefined
                    }
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <select
                          aria-label={`Catégorie de ${srv.name}`}
                          value={srv.category}
                          onChange={(e) =>
                            onUpsertService({ ...srv, category: e.target.value })
                          }
                          className="text-[11px] text-[#A95E76] font-medium bg-[#FAF2F5] rounded-lg px-2 py-0.5 border border-[#EBCAD8]/60 cursor-pointer"
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(srv.isModelOnly)}
                            onChange={(e) =>
                              onUpsertService({ ...srv, isModelOnly: e.target.checked })
                            }
                            className="accent-[#A95E76]"
                          />
                          <span>Modèle uniquement</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        aria-label="Nom de la prestation"
                        value={srv.name}
                        onChange={(e) => onUpsertService({ ...srv, name: e.target.value })}
                        className="w-full rounded-lg border border-transparent hover:border-black/10 focus:border-[#D9A7BA] focus:bg-white bg-transparent px-1.5 py-0.5 text-sm font-semibold text-zinc-900 focus:outline-none -ml-1.5"
                      />
                      <input
                        type="text"
                        aria-label="Description de la prestation"
                        value={srv.description}
                        placeholder="Courte description…"
                        onChange={(e) =>
                          onUpsertService({ ...srv, description: e.target.value })
                        }
                        className="w-full rounded-lg border border-transparent hover:border-black/10 focus:border-[#D9A7BA] focus:bg-white bg-transparent px-1.5 py-0.5 text-xs text-zinc-500 focus:outline-none -ml-1.5"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpsertService({ ...srv, visible: !srv.visible })}
                        title={srv.visible ? 'Masquer' : 'Afficher'}
                        className="p-2 rounded-full border border-black/10 text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                      >
                        {srv.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteService(srv.id)}
                        title={`Supprimer ${srv.name}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200/80 bg-white text-red-700 hover:bg-red-50 text-[11px] font-medium cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-zinc-500">Prix :</span>
                      <input
                        type="number"
                        min={0}
                        value={srv.price}
                        onChange={(e) =>
                          onUpsertService({
                            ...srv,
                            price: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 rounded-lg border border-black/12 px-2 py-1 tabular-nums"
                      />
                      <span>€</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-zinc-500">Prix barré :</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="Optionnel"
                        value={srv.originalPrice ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const nextVal = raw ? Math.max(0, Number(raw) || 0) : undefined;
                          onUpsertService({
                            ...srv,
                            originalPrice: nextVal && nextVal > 0 ? nextVal : undefined,
                          });
                        }}
                        className="w-24 rounded-lg border border-black/12 px-2 py-1 tabular-nums"
                      />
                      <span>€</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-zinc-500">Durée :</span>
                      <input
                        type="number"
                        min={10}
                        step={5}
                        value={srv.durationMin}
                        onChange={(e) =>
                          onUpsertService({
                            ...srv,
                            durationMin: Math.max(10, Number(e.target.value) || 30),
                          })
                        }
                        className="w-20 rounded-lg border border-black/12 px-2 py-1 tabular-nums"
                      />
                      <span>min</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={srv.modelModeEnabled}
                        onChange={(e) =>
                          onUpsertService({
                            ...srv,
                            modelModeEnabled: e.target.checked,
                            modelPrice: srv.modelPrice ?? Math.max(0, srv.price - 10),
                          })
                        }
                        className="accent-[#A95E76]"
                      />
                      <span className="text-zinc-600">Modèle :</span>
                    </label>
                    {srv.modelModeEnabled && (
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={srv.modelPrice ?? 25}
                          onChange={(e) =>
                            onUpsertService({
                              ...srv,
                              modelPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 rounded-lg border border-[#D9A7BA] px-2 py-1 tabular-nums"
                        />
                        <span>€</span>
                      </label>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADDONS */}
      {section === 'addons' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddAddon}
            className="rounded-[24px] border border-black/8 bg-white p-5 space-y-4"
          >
            <h3 className="font-display text-2xl text-zinc-900">
              Ajouter une option / supplément / autre
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <label className="block sm:col-span-2">
                <span className="text-[11px] font-medium text-zinc-600">
                  Nom de l’option ou prestation *
                </span>
                <input
                  type="text"
                  placeholder="Ex. Strass, Dépose, Soin cuticules…"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-zinc-600">Prix (€)</span>
                <input
                  type="number"
                  min={0}
                  value={addPrice}
                  onChange={(e) => setAddPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-zinc-600">Durée (min)</span>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={addDuration}
                  onChange={(e) => setAddDuration(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                />
              </label>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <label className="block flex-1 text-xs">
                <span className="text-[11px] font-medium text-zinc-600">Description</span>
                <input
                  type="text"
                  placeholder="Précisions pour la cliente…"
                  value={addDesc}
                  onChange={(e) => setAddDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
              <div className="flex items-center justify-end gap-3">
                {addAddedMsg && (
                  <span className="text-xs font-medium text-[#1D6B42]">Option ajoutée !</span>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </div>
            </div>
          </form>

          <div className="rounded-[24px] border border-black/8 bg-white divide-y divide-black/6 overflow-hidden">
            {addons.map((a) => (
              <div
                key={a.id}
                className={`p-4 space-y-2.5 text-xs ${!a.visible ? 'opacity-55' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      type="text"
                      aria-label="Nom de l’option"
                      value={a.name}
                      onChange={(e) => onUpsertAddon({ ...a, name: e.target.value })}
                      className="w-full rounded-lg border border-transparent hover:border-black/10 focus:border-[#D9A7BA] bg-transparent px-1.5 py-0.5 font-semibold text-zinc-900 text-sm focus:outline-none -ml-1.5"
                    />
                    <input
                      type="text"
                      aria-label="Description de l’option"
                      placeholder="Courte description…"
                      value={a.description}
                      onChange={(e) => onUpsertAddon({ ...a, description: e.target.value })}
                      className="w-full rounded-lg border border-transparent hover:border-black/10 focus:border-[#D9A7BA] bg-transparent px-1.5 py-0.5 text-xs text-zinc-500 focus:outline-none -ml-1.5"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpsertAddon({ ...a, visible: !a.visible })}
                      title={a.visible ? 'Masquer' : 'Afficher'}
                      className="p-2 rounded-full border border-black/10 text-zinc-600 cursor-pointer"
                    >
                      {a.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAddon(a.id)}
                      title="Supprimer"
                      className="p-2 rounded-full border border-black/10 text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-zinc-500">Prix :</span>
                    <input
                      type="number"
                      min={0}
                      value={a.price}
                      onChange={(e) =>
                        onUpsertAddon({ ...a, price: Number(e.target.value) || 0 })
                      }
                      className="w-20 rounded-lg border border-black/12 px-2 py-1 tabular-nums"
                    />
                    <span>€</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-zinc-500">Durée :</span>
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={a.durationMin}
                      onChange={(e) =>
                        onUpsertAddon({ ...a, durationMin: Number(e.target.value) || 0 })
                      }
                      className="w-20 rounded-lg border border-black/12 px-2 py-1 tabular-nums"
                    />
                    <span>min</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GALLERY */}
      {section === 'gallery' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddGallery}
            className="rounded-[24px] border border-black/8 bg-white p-5 space-y-4"
          >
            <h3 className="font-display text-2xl text-zinc-900">Ajouter un modèle en galerie</h3>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="w-full sm:w-28 h-36 shrink-0 rounded-2xl overflow-hidden bg-[#FAF2F5]">
                <UploadSlot
                  src={galImage}
                  alt="Photo du modèle"
                  label="Votre photo"
                  className="w-full h-full rounded-2xl"
                  maxDimension={1000}
                  onUpload={(url) => setGalImage(url)}
                  onRemove={galImage ? () => setGalImage(undefined) : undefined}
                />
              </div>

              <div className="flex-1 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-600">Titre du modèle *</span>
                    <input
                      type="text"
                      placeholder="Ex. Aura Rose Quartz"
                      value={galTitle}
                      onChange={(e) => setGalTitle(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                    />
                  </label>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-zinc-600">
                        Catégorie / Type
                      </span>
                      <button
                        type="button"
                        onClick={() => setGalNewCatOpen((v) => !v)}
                        className="text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer"
                      >
                        {galNewCatOpen ? 'Fermer' : '+ Autre'}
                      </button>
                    </div>
                    <select
                      value={galCat}
                      onChange={(e) => {
                        if (e.target.value === '__new__') {
                          setGalNewCatOpen(true);
                          return;
                        }
                        setGalCat(e.target.value);
                      }}
                      className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__new__">+ Créer une autre catégorie…</option>
                    </select>
                    {galNewCatOpen && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Ex. Semi-permanent, Autre…"
                          value={galNewCatInput}
                          onChange={(e) => setGalNewCatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const added = addCategory(galNewCatInput);
                              if (added) {
                                setGalCat(added);
                                setGalNewCatInput('');
                                setGalNewCatOpen(false);
                              }
                            }
                          }}
                          className="flex-1 min-w-0 rounded-xl border border-[#D9A7BA] bg-[#FCF2F7]/50 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const added = addCategory(galNewCatInput);
                            if (added) {
                              setGalCat(added);
                              setGalNewCatInput('');
                              setGalNewCatOpen(false);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#A95E76] text-white text-[11px] font-medium shrink-0 cursor-pointer"
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <label className="block">
                  <span className="text-[11px] font-medium text-zinc-600">
                    Prestation associée (lancée au clic sur ce modèle)
                  </span>
                  <select
                    value={galServiceId}
                    onChange={(e) => setGalServiceId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 bg-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.isModelOnly ? `[Modèle] ${s.name}` : s.name} ({formatPrice(s.price)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-zinc-600">Légende / détails</span>
                  <input
                    type="text"
                    placeholder="Ex. Effet chrome glacé et perles…"
                    value={galCaption}
                    onChange={(e) => setGalCaption(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              {galAddedMsg && (
                <span className="text-xs font-medium text-[#1D6B42]">Modèle ajouté !</span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-zinc-900 text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter le modèle</span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {gallery.map((g) => (
              <div
                key={g.id}
                className={`rounded-2xl border bg-white overflow-hidden ${
                  g.visible ? 'border-black/8' : 'border-dashed border-black/15 opacity-60'
                }`}
              >
                <div className="aspect-[2/3] bg-[#FAF2F5]">
                  <UploadSlot
                    src={g.image}
                    alt={g.title}
                    label="Importer la photo"
                    className="w-full h-full"
                    maxDimension={900}
                    onUpload={(url) => onUpsertGalleryItem({ ...g, image: url })}
                    onRemove={
                      g.image ? () => onUpsertGalleryItem({ ...g, image: undefined }) : undefined
                    }
                  />
                </div>
                <div className="p-3 space-y-2">
                  <input
                    type="text"
                    aria-label="Titre du modèle"
                    value={g.title}
                    onChange={(e) => onUpsertGalleryItem({ ...g, title: e.target.value })}
                    className="w-full rounded-lg border border-transparent hover:border-black/10 focus:border-[#D9A7BA] bg-transparent px-1 py-0.5 text-xs font-semibold text-zinc-900 focus:outline-none -ml-1"
                  />
                  <select
                    aria-label="Catégorie du modèle"
                    value={g.category}
                    onChange={(e) => onUpsertGalleryItem({ ...g, category: e.target.value })}
                    className="w-full rounded-lg border border-black/10 bg-[#FCF9FA] px-2 py-1 text-[11px] text-[#A95E76]"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Prestation liée"
                    value={g.serviceId}
                    onChange={(e) => onUpsertGalleryItem({ ...g, serviceId: e.target.value })}
                    className="w-full rounded-lg border border-black/10 bg-white px-2 py-1 text-[11px] text-zinc-600"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-end gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onUpsertGalleryItem({ ...g, visible: !g.visible })}
                      title={g.visible ? 'Masquer' : 'Afficher'}
                      className="p-1.5 rounded-full text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                    >
                      {g.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGalleryItem(g.id)}
                      title="Supprimer"
                      className="p-1.5 rounded-full text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SETTINGS & RULES */}
      {section === 'settings' && (
        <div className="rounded-[24px] border border-black/8 bg-white p-5 sm:p-6 space-y-5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-2xl text-zinc-900">Règles & paramètres privés</h3>
            {savedNotice && (
              <span className="text-[#1D6B42] font-medium">Enregistré</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="font-medium text-zinc-700">
                Adresse exacte (débloquée uniquement après validation)
              </span>
              <input
                type="text"
                value={settings.secretAddress}
                onChange={(e) => {
                  onUpdateSettings({ secretAddress: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Zone affichée avant confirmation</span>
              <input
                type="text"
                value={settings.addressAreaHint}
                onChange={(e) => {
                  onUpdateSettings({ addressAreaHint: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Montant acompte (€)</span>
              <input
                type="number"
                value={settings.rules.depositAmount}
                onChange={(e) => {
                  onUpdateSettings({
                    rules: {
                      ...settings.rules,
                      depositAmount: Number(e.target.value) || 0,
                    },
                  });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <div className="rounded-xl bg-[#FCF4F7] border border-[#EBCAD8] px-3 py-2 text-[11px] text-zinc-600 flex items-center">
              L’accès administrateur est protégé automatiquement par votre compte vérifié.
            </div>
            <label className="block">
              <span className="font-medium text-zinc-700">Nb de RDV pour fidélité</span>
              <input
                type="number"
                min={1}
                value={settings.loyaltyTarget}
                onChange={(e) => {
                  onUpdateSettings({ loyaltyTarget: Number(e.target.value) || 5 });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Réduction fidélité (€)</span>
              <input
                type="number"
                min={1}
                value={settings.loyaltyDiscountAmount}
                onChange={(e) => {
                  const amt = Number(e.target.value) || 10;
                  onUpdateSettings({
                    loyaltyDiscountAmount: amt,
                    loyaltyRewardLabel: `-${amt} € sur votre prochaine pose complète`,
                  });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Instagram (nom du compte)</span>
              <input
                type="text"
                placeholder="@artbylyas"
                value={settings.instagramHandle}
                onChange={(e) => {
                  onUpdateSettings({ instagramHandle: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Snapchat (nom d’utilisateur)</span>
              <input
                type="text"
                placeholder="illyana.bssng"
                value={settings.snapchatHandle}
                onChange={(e) => {
                  onUpdateSettings({ snapchatHandle: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="font-medium text-zinc-700">
                Téléphone SMS (pour le bouton « Envoyer par SMS » lors de l’acompte)
              </span>
              <input
                type="tel"
                placeholder="06 00 00 00 00"
                value={settings.studioPhone ?? ''}
                onChange={(e) => {
                  onUpdateSettings({ studioPhone: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-medium text-zinc-700">Instructions acompte (Wero, PayLib, Lydia…)</span>
            <textarea
              rows={2}
              value={settings.rules.depositInstructions}
              onChange={(e) => {
                onUpdateSettings({
                  rules: { ...settings.rules, depositInstructions: e.target.value },
                });
                notifySaved();
              }}
              className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="font-medium text-zinc-700">
                Lien Lydia / PayPal (acompte, optionnel)
              </span>
              <input
                type="url"
                placeholder="https://paypal.me/... ou https://lydia-app.com/..."
                value={settings.paymentLink ?? ''}
                onChange={(e) => {
                  onUpdateSettings({ paymentLink: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Texte du bouton de paiement</span>
              <input
                type="text"
                placeholder="Payer l’acompte sur Lydia / PayPal"
                value={settings.paymentLinkLabel ?? ''}
                onChange={(e) => {
                  onUpdateSettings({ paymentLinkLabel: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-medium text-zinc-700">Politique retard</span>
            <textarea
              rows={2}
              value={settings.rules.latePolicy}
              onChange={(e) => {
                onUpdateSettings({
                  rules: { ...settings.rules, latePolicy: e.target.value },
                });
                notifySaved();
              }}
              className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
            />
          </label>

          <label className="block">
            <span className="font-medium text-zinc-700">Politique dépose</span>
            <textarea
              rows={2}
              value={settings.rules.removalPolicy}
              onChange={(e) => {
                onUpdateSettings({
                  rules: { ...settings.rules, removalPolicy: e.target.value },
                });
                notifySaved();
              }}
              className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
            />
          </label>

          <div className="pt-4 border-t border-black/6 space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Textes & photos de la page d’accueil
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="font-medium text-zinc-700 block">Photo principale</span>
                <div className="h-36 rounded-2xl overflow-hidden bg-[#FAF2F5]">
                  <UploadSlot
                    src={settings.heroImage}
                    alt="Photo principale"
                    label="Importer la photo principale"
                    className="w-full h-full rounded-2xl"
                    maxDimension={1400}
                    onUpload={(url) => {
                      onUpdateSettings({ heroImage: url });
                      notifySaved();
                    }}
                    onRemove={
                      settings.heroImage
                        ? () => {
                            onUpdateSettings({ heroImage: undefined });
                            notifySaved();
                          }
                        : undefined
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="font-medium text-zinc-700 block">
                  Bannière Nouvelle Collection
                </span>
                <div className="h-36 rounded-2xl overflow-hidden bg-[#FAF2F5]">
                  <UploadSlot
                    src={settings.collectionBannerImage}
                    alt="Bannière Nouvelle Collection"
                    label="Changer la photo de bannière"
                    className="w-full h-full rounded-2xl"
                    maxDimension={1400}
                    onUpload={(url) => {
                      onUpdateSettings({ collectionBannerImage: url });
                      notifySaved();
                    }}
                    onRemove={
                      settings.collectionBannerImage
                        ? () => {
                            onUpdateSettings({ collectionBannerImage: undefined });
                            notifySaved();
                          }
                        : undefined
                    }
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="font-medium text-zinc-700">Titre principal</span>
                <input
                  type="text"
                  value={settings.heroHeadline}
                  onChange={(e) => {
                    onUpdateSettings({ heroHeadline: e.target.value });
                    notifySaved();
                  }}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="font-medium text-zinc-700">Accroche du haut</span>
                <input
                  type="text"
                  value={settings.tagline}
                  onChange={(e) => {
                    onUpdateSettings({ tagline: e.target.value });
                    notifySaved();
                  }}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="font-medium text-zinc-700">Titre bannière</span>
                <input
                  type="text"
                  value={settings.collectionTitle ?? 'Nouvelle Collection'}
                  onChange={(e) => {
                    onUpdateSettings({ collectionTitle: e.target.value });
                    notifySaved();
                  }}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="font-medium text-zinc-700">Sous-titre bannière</span>
                <input
                  type="text"
                  value={settings.collectionSubtitle ?? 'Art by Lya · 95'}
                  onChange={(e) => {
                    onUpdateSettings({ collectionSubtitle: e.target.value });
                    notifySaved();
                  }}
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>
            </div>

            <label className="block">
              <span className="font-medium text-zinc-700">Phrase sous le logo « lya »</span>
              <textarea
                rows={2}
                value={settings.storyText ?? ''}
                onChange={(e) => {
                  onUpdateSettings({ storyText: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="font-medium text-zinc-700">Bandeau défilant en haut</span>
              <input
                type="text"
                value={settings.announcement}
                onChange={(e) => {
                  onUpdateSettings({ announcement: e.target.value });
                  notifySaved();
                }}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-black/6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-zinc-500">
              Toutes vos modifications sont enregistrées automatiquement sur cet appareil.
            </span>
            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-black/12 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Réinitialiser les exemples</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
