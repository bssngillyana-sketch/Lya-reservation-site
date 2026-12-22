import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Info,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { SocialPillLinks } from '../SocialLinks';
import {
  AddonOption,
  BookingRecord,
  GalleryItem,
  NAIL_CATEGORIES,
  NailCategory,
  ReviewRecord,
  ServiceItem,
  StudioSettings,
} from '../../types/salon';
import { formatDuration, formatPrice } from '../../lib/availability';
import {
  CATALOG_SORT_OPTIONS,
  CatalogSortOption,
  computeServicePopularityCounts,
  countServicesForDurationRange,
  countServicesForPriceRange,
  DURATION_FILTER_OPTIONS,
  DurationRangeFilter,
  filterCatalogServices,
  getPriceFilterOptions,
  hasActiveCatalogFilter,
  PriceRangeFilter,
  sortCatalogServices,
} from '../../lib/catalogFilters';
import { computeReviewStats, formatRatingFr } from '../../lib/reviews';
import { UploadSlot } from '../UploadSlot';
import { ReviewsSection } from './ReviewsSection';
import { StarRating } from './StarRating';
import lyaGlassLogo from '../../assets/images/lya_glass_logo_1797628643735.jpg';
import silverFoilBackdrop from '../../assets/images/silver_foil_backdrop_1797628661580.jpg';

interface CatalogGalleryViewProps {
  settings: StudioSettings;
  services: ServiceItem[];
  addons: AddonOption[];
  gallery: GalleryItem[];
  reviews: ReviewRecord[];
  bookings?: BookingRecord[];
  hasEligibleBooking?: boolean;
  searchQuery?: string;
  canEdit?: boolean;
  onClearSearch?: () => void;
  onGoToLeaveReview?: () => void;
  onStartBooking: (preset?: {
    serviceId?: string;
    addonIds?: string[];
    isModelRate?: boolean;
  }) => void;
  onUpdateHeroImage: (dataUrl: string | undefined) => void;
  onUpdateCollectionBannerImage: (dataUrl: string | undefined) => void;
  onUpdateGalleryImage: (itemId: string, dataUrl: string | undefined) => void;
  onUpdateServiceImage: (serviceId: string, dataUrl: string | undefined) => void;
}

const FAVORITES_KEY = 'art_by_lya_favorites_v1';

export function CatalogGalleryView({
  settings,
  services,
  addons,
  gallery,
  reviews,
  bookings = [],
  hasEligibleBooking = false,
  searchQuery = '',
  canEdit = false,
  onClearSearch,
  onGoToLeaveReview,
  onStartBooking,
  onUpdateHeroImage,
  onUpdateCollectionBannerImage,
  onUpdateGalleryImage,
  onUpdateServiceImage,
}: CatalogGalleryViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Toutes' | NailCategory>('Toutes');
  const [priceRange, setPriceRange] = useState<PriceRangeFilter>('all');
  const [durationRange, setDurationRange] = useState<DurationRangeFilter>('all');
  const [sortOption, setSortOption] = useState<CatalogSortOption>('popular');
  const [showRulesDetail, setShowRulesDetail] = useState(false);
  const galleryScrollRef = useRef<HTMLDivElement>(null);

  const scrollGallery = (direction: 'left' | 'right') => {
    const el = galleryScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'right' ? 280 : -280,
      behavior: 'smooth',
    });
  };
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const totalVisibleServices = useMemo(
    () => services.filter((s) => s.visible).length,
    [services],
  );

  const filterCriteria = useMemo(
    () => ({
      category: selectedCategory,
      searchQuery,
      priceRange,
      durationRange,
    }),
    [selectedCategory, searchQuery, priceRange, durationRange],
  );

  const popularityCounts = useMemo(
    () => computeServicePopularityCounts(reviews, bookings),
    [reviews, bookings],
  );

  const priceFilterOptions = useMemo(
    () => getPriceFilterOptions(settings.priceFilterThresholds),
    [settings.priceFilterThresholds],
  );

  const visibleServices = useMemo(
    () =>
      sortCatalogServices(
        filterCatalogServices(services, filterCriteria, settings.priceFilterThresholds),
        sortOption,
        popularityCounts,
      ),
    [services, filterCriteria, settings.priceFilterThresholds, sortOption, popularityCounts],
  );

  const isFiltered = hasActiveCatalogFilter(filterCriteria);

  const handleResetFilters = () => {
    setSelectedCategory('Toutes');
    setPriceRange('all');
    setDurationRange('all');
    setSortOption('popular');
    onClearSearch?.();
  };

  const visibleGallery = useMemo(
    () =>
      gallery.filter((g) => {
        if (!g.visible) return false;
        if (selectedCategory !== 'Toutes' && g.category !== selectedCategory) return false;
        if (!normalizedQuery) return true;
        return (
          g.title.toLowerCase().includes(normalizedQuery) ||
          g.category.toLowerCase().includes(normalizedQuery) ||
          g.caption.toLowerCase().includes(normalizedQuery)
        );
      }),
    [gallery, selectedCategory, normalizedQuery],
  );

  const availableCategories = useMemo(() => {
    const base =
      settings.categories && settings.categories.length > 0
        ? settings.categories
        : NAIL_CATEGORIES;
    const seen = new Set(base.map((c) => c.toLowerCase()));
    const result = [...base];
    for (const s of services) {
      if (s.visible && s.category && !seen.has(s.category.toLowerCase())) {
        seen.add(s.category.toLowerCase());
        result.push(s.category);
      }
    }
    for (const g of gallery) {
      if (g.visible && g.category && !seen.has(g.category.toLowerCase())) {
        seen.add(g.category.toLowerCase());
        result.push(g.category);
      }
    }
    return result;
  }, [settings.categories, services, gallery]);

  const visibleAddons = useMemo(() => addons.filter((a) => a.visible), [addons]);
  const categories: Array<'Toutes' | NailCategory> = ['Toutes', ...availableCategories];
  const reviewStats = useMemo(() => computeReviewStats(reviews), [reviews]);

  return (
    <div className="space-y-12 sm:space-y-16 pb-6">
      {/* 0. PERSONALIZED 3D LIQUID GLASS "lya" LOGO AT THE VERY TOP */}
      <section className="pt-2 pb-1 flex flex-col items-center text-center">
        <img
          src={lyaGlassLogo}
          alt="lya"
          className="w-[210px] sm:w-[280px] h-auto object-contain mix-blend-multiply brightness-[1.06] contrast-[1.05] select-none pointer-events-none"
        />
        <p className="mt-1 text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-md px-2">
          {settings.storyText ||
            'Sur rendez-vous dans le 95. Pose soignée, tenue longue durée et déco sur-mesure.'}
        </p>
        <SocialPillLinks
          instagramHandle={settings.instagramHandle}
          snapchatHandle={settings.snapchatHandle}
          className="mt-3.5"
        />
      </section>

      {/* 1. EDITORIAL HERO + PHOTO SLOT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="lg:col-span-6 flex flex-col justify-between rounded-[24px] bg-[#FAF5F7] border border-black/5 p-7 sm:p-10"
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.26em] text-[#A95E76] font-normal mb-4">
              {settings.tagline}
            </p>
            <h1
              className="font-display text-4xl sm:text-[54px] uppercase leading-[1.04] tracking-[0.04em] text-zinc-900 font-normal"
              style={{ textWrap: 'balance' }}
            >
              {settings.heroHeadline}
            </h1>
            <p className="mt-4 text-sm sm:text-[15px] font-light text-zinc-600 leading-relaxed max-w-sm">
              {settings.heroSubheadline}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartBooking()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <span>Réserver une pose</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <a
              href="#galerie"
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full border border-black/14 bg-white text-zinc-800 text-xs font-medium hover:bg-[#FCF3F7] hover:border-[#D9A7BA] transition-colors"
            >
              <span>Voir les modèles</span>
            </a>
          </div>

          <div className="mt-8 pt-5 border-t border-black/6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#A95E76]" />
              {settings.addressAreaHint}
            </span>
            {reviewStats.total > 0 && (
              <a
                href="#avis"
                className="inline-flex items-center gap-1.5 text-zinc-700 hover:text-[#A95E76] transition-colors tabular-nums"
              >
                <StarRating value={reviewStats.average} size="xs" />
                <span className="font-semibold text-zinc-900">
                  {formatRatingFr(reviewStats.average)}/5
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {reviewStats.total} avis vérifié{reviewStats.total > 1 ? 's' : ''}
                </span>
              </a>
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="lg:col-span-6 relative min-h-[290px] sm:min-h-[400px] rounded-[24px] overflow-hidden border border-black/6 bg-[#FAF2F5]"
        >
          <UploadSlot
            src={settings.heroImage}
            alt="Photo signature Art by Lya"
            label="Importez votre photo principale"
            className="w-full h-full min-h-[290px] sm:min-h-[400px] rounded-[24px]"
            imgClassName="object-cover object-center"
            maxDimension={1400}
            readOnly={!canEdit}
            onUpload={(dataUrl) => onUpdateHeroImage(dataUrl)}
            onRemove={
              canEdit && settings.heroImage ? () => onUpdateHeroImage(undefined) : undefined
            }
          />

          {/* Compact loyalty reminder */}
          <button
            type="button"
            onClick={() => onStartBooking()}
            className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-[290px] z-10 text-left rounded-2xl bg-white/95 backdrop-blur-sm border border-black/6 p-3.5 shadow-sm hover:bg-white transition-colors flex items-center justify-between gap-3 cursor-pointer"
          >
            <div>
              <p className="text-[11px] font-semibold text-zinc-900">Carte fidélité</p>
              <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                {settings.loyaltyTarget} poses = {settings.loyaltyRewardLabel}
              </p>
            </div>
            <span className="w-8 h-8 rounded-full border border-black/10 bg-white flex items-center justify-center shrink-0 text-zinc-900">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </motion.div>
      </section>

      {/* Active Search Indicator */}
      {normalizedQuery && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-full bg-[#FCF4F7] border border-[#ECCBD8] text-xs text-zinc-700">
          <span>
            Résultats pour « <strong>{searchQuery}</strong> » ({visibleGallery.length} modèles ·{' '}
            {visibleServices.length} prestations)
          </span>
          {onClearSearch && (
            <button
              type="button"
              onClick={onClearSearch}
              className="font-medium text-[#A95E76] hover:underline cursor-pointer"
            >
              effacer
            </button>
          )}
        </div>
      )}

      {/* 2. RULES & INFO BEFORE BOOKING */}
      <section className="space-y-5 pt-1">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/6 pb-4">
          <h2 className="font-clio text-2xl sm:text-[32px] uppercase tracking-[0.1em] text-zinc-900 leading-tight font-normal">
            Infos avant de réserver
          </h2>
          <button
            type="button"
            onClick={() => setShowRulesDetail((prev) => !prev)}
            className="sm:hidden inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-black/15 bg-white text-[11px] font-medium text-zinc-800 cursor-pointer"
          >
            <span>{showRulesDetail ? 'Masquer' : 'Lire les règles'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Rules detail (always open on desktop or toggled on mobile) */}
        <div
          className={`grid grid-cols-1 md:grid-cols-3 gap-4 ${
            showRulesDetail ? 'grid' : 'hidden sm:grid'
          }`}
        >
          <div className="rounded-2xl bg-[#FCF9FA] border border-[#EFE0E7] p-4">
            <div className="flex items-center gap-2 text-zinc-900 font-medium text-xs mb-1.5">
              <Wallet className="w-3.5 h-3.5 text-[#B86B85]" />
              <span>Acompte de {formatPrice(settings.rules.depositAmount)}</span>
            </div>
            <p className="text-[11px] text-zinc-600 leading-relaxed">
              {settings.rules.depositPercentNote}. Adresse débloquée après validation.
            </p>
          </div>
          <div className="rounded-2xl bg-[#FCF9FA] border border-[#EFE0E7] p-4">
            <div className="flex items-center gap-2 text-zinc-900 font-medium text-xs mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#B86B85]" />
              <span>Retard</span>
            </div>
            <p className="text-[11px] text-zinc-600 leading-relaxed">
              {settings.rules.latePolicy}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FCF9FA] border border-[#EFE0E7] p-4">
            <div className="flex items-center gap-2 text-zinc-900 font-medium text-xs mb-1.5">
              <Trash2 className="w-3.5 h-3.5 text-[#B86B85]" />
              <span>Dépose</span>
            </div>
            <p className="text-[11px] text-zinc-600 leading-relaxed">
              {settings.rules.removalPolicy}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B86B85]" />
          <span>{settings.rules.cancellationPolicy}</span>
        </p>
      </section>

      {/* 2b. PERSONALIZED "NOUVELLE COLLECTION" METALLIC FOIL BANNER (above models) */}
      <section className="relative rounded-[22px] overflow-hidden border border-black/8 shadow-[0_18px_46px_-22px_rgba(110,48,74,0.28)] min-h-[230px] sm:min-h-[300px]">
        <UploadSlot
          src={settings.collectionBannerImage || silverFoilBackdrop}
          alt="Nouvelle collection Art by Lya"
          label="Changer la photo de bannière"
          className="w-full h-full min-h-[230px] sm:min-h-[300px]"
          imgClassName="object-cover object-center"
          maxDimension={1400}
          readOnly={!canEdit}
          onUpload={(dataUrl) => onUpdateCollectionBannerImage(dataUrl)}
          onRemove={
            canEdit && settings.collectionBannerImage
              ? () => onUpdateCollectionBannerImage(undefined)
              : undefined
          }
        >
          {/* Soft contrast veil so bold white typography pops cleanly */}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900/42 via-zinc-900/14 to-transparent pointer-events-none" />
        </UploadSlot>

        {/* MinkMeLash-inspired delicate script + bold tight lowercase title */}
        <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-end items-center sm:items-end p-6 sm:p-10 text-center sm:text-right">
          <p className="font-script text-3xl sm:text-5xl text-white leading-[0.78] mb-0.5 drop-shadow-[0_2px_12px_rgba(0,0,0,0.28)]">
            {settings.collectionSubtitle || 'Art by Lya'}
          </p>
          <h2 className="font-drop text-4xl sm:text-6xl font-bold lowercase tracking-[-0.04em] text-white leading-[0.92] drop-shadow-[0_4px_18px_rgba(0,0,0,0.3)]">
            {(settings.collectionTitle || 'nouvelle collection').toLowerCase()}
          </h2>
          <div className="pointer-events-auto mt-4 flex flex-wrap items-center justify-center sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onStartBooking()}
              className="px-6 py-2.5 rounded-full bg-white/95 hover:bg-white border border-[#F2CADB] text-[#C87797] text-[11px] font-semibold uppercase tracking-[0.14em] shadow-sm transition-colors cursor-pointer"
            >
              Réserver
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Toutes');
                document.getElementById('galerie')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-6 py-2.5 rounded-full bg-white/95 hover:bg-white border border-[#F2CADB] text-[#C87797] text-[11px] font-semibold uppercase tracking-[0.14em] shadow-sm transition-colors cursor-pointer"
            >
              Voir les modèles
            </button>
          </div>
        </div>
      </section>

      {/* 2c. CATEGORIES QUARTET (above models) */}
      <section className="space-y-6">
        <h2 className="font-clio text-2xl sm:text-[34px] uppercase tracking-[0.14em] text-zinc-900 leading-none font-normal">
          Catégories
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5 pt-1">
          {availableCategories.map((cat, idx) => {
            const count = services.filter((s) => s.visible && s.category === cat).length;
            const isLast = idx === availableCategories.length - 1;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  document.getElementById('galerie')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`group aspect-square rounded-[28px] p-4 flex flex-col items-center justify-center text-center border transition-all cursor-pointer ${
                  isLast ? 'md:rotate-6 md:hover:rotate-0' : 'hover:-translate-y-1'
                } ${
                  active
                    ? 'bg-gradient-to-br from-[#F3C8DB] to-[#FAF0F5] border-[#D485A4] text-zinc-900'
                    : 'bg-gradient-to-br from-[#FAF3F6] via-white to-[#F2DCE6] border-black/6 text-zinc-800 hover:border-[#E2B5C7]'
                }`}
              >
                <span className="font-drop font-bold lowercase text-xl sm:text-[26px] tracking-[-0.03em] leading-[1.05]">
                  {cat.toLowerCase()}
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#A95E76] mt-2 font-medium">
                  {count} pose{count > 1 ? 's' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. SCRIPT ACCENT + AIRY BEAUTY SANS HEADING + VERTICAL PORTRAIT STRIP */}
      <section id="galerie" className="scroll-mt-24 space-y-6">
        <div className="text-center space-y-0.5">
          <p className="font-script text-3xl sm:text-4xl text-[#DC98B4] leading-[0.85]">
            inspirations & créations
          </p>
          <h2 className="font-clio text-2xl sm:text-[32px] font-normal uppercase tracking-[0.16em] text-zinc-900">
            Galerie des modèles
          </h2>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F3C8DB] text-zinc-900 font-medium'
                    : 'bg-[#FCF9FA] border border-black/8 text-zinc-600 hover:border-[#E2B5C7] hover:text-zinc-900'
                }`}
              >
                {cat.toLowerCase()}
              </button>
            );
          })}
        </div>

        {/* Horizontal Swipeable Tall Portrait Strip (exact Glow Theory reference) */}
        <div className="relative">
          <div className="hidden sm:flex items-center justify-end gap-1.5 mb-2.5">
            <button
              type="button"
              onClick={() => scrollGallery('left')}
              aria-label="Défiler vers la gauche"
              className="w-8 h-8 rounded-full border border-black/12 bg-white hover:bg-[#FCF3F7] hover:border-[#E2B5C7] text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollGallery('right')}
              aria-label="Défiler vers la droite"
              className="w-8 h-8 rounded-full border border-black/12 bg-white hover:bg-[#FCF3F7] hover:border-[#E2B5C7] text-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {visibleGallery.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 py-10 px-6 text-center space-y-2">
              <p className="text-xs text-zinc-500">Aucun modèle dans cette catégorie pour l’instant.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Toutes');
                  onClearSearch?.();
                }}
                className="text-xs font-medium text-[#A95E76] hover:underline cursor-pointer"
              >
                Tout afficher
              </button>
            </div>
          ) : (
            <div
              ref={galleryScrollRef}
              className="no-scrollbar flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
            >
              {visibleGallery.map((item, idx) => {
                const linkedService = services.find((s) => s.id === item.serviceId);
                const linkedAddons = addons.filter((a) => item.addonIds.includes(a.id));
                const estPrice =
                  (linkedService?.price ?? 0) + linkedAddons.reduce((acc, a) => acc + a.price, 0);

                return (
                  <motion.article
                    key={item.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.15) }}
                    className="snap-start shrink-0 w-[188px] sm:w-[214px] lg:w-[224px] flex flex-col rounded-xl border border-black/10 bg-white overflow-hidden hover:border-[#D485A4] hover:shadow-[0_10px_28px_-14px_rgba(148,70,104,0.28)] transition-all"
                  >
                    {/* Minimal top bar: Title left + arrow right */}
                    <button
                      type="button"
                      onClick={() =>
                        onStartBooking({
                          serviceId: item.serviceId,
                          addonIds: item.addonIds,
                        })
                      }
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-white hover:bg-[#FCF6F9] transition-colors cursor-pointer text-left"
                      title={`Réserver ${item.title}${estPrice > 0 ? ` (${formatPrice(estPrice)})` : ''}`}
                    >
                      <span className="text-[11px] font-medium text-zinc-800 truncate">
                        {item.title}
                      </span>
                      <ArrowRight className="w-3 h-3 text-zinc-700 shrink-0" />
                    </button>

                    {/* Tall clean portrait frame */}
                    <div className="aspect-[2/3] w-full bg-[#FAF2F5] rounded-t-xl overflow-hidden">
                      <UploadSlot
                        src={item.image}
                        alt={item.title}
                        label="Photo"
                        className="w-full h-full"
                        maxDimension={1000}
                        readOnly={!canEdit}
                        onUpload={(dataUrl) => onUpdateGalleryImage(item.id, dataUrl)}
                        onRemove={
                          canEdit && item.image
                            ? () => onUpdateGalleryImage(item.id, undefined)
                            : undefined
                        }
                      />
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. CLIO BESTSELLERS-STYLE PRESTATIONS SECTION */}
      <section id="prestations" className="scroll-mt-24 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-clio text-2xl sm:text-[34px] uppercase tracking-[0.14em] text-zinc-900 leading-none font-normal">
            Prestations
          </h2>
          <button
            type="button"
            onClick={() => {
              handleResetFilters();
              onStartBooking();
            }}
            className="px-4 py-1.5 rounded-full bg-[#F5CFE1] text-[#6E3B50] text-[11px] font-medium hover:bg-[#EFC0D6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            réserver
          </button>
        </div>

        {/* Price range & duration filter toolbar */}
        <div className="rounded-2xl bg-[#FCF9FA] border border-[#EFE0E7] p-3.5 sm:p-4 space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-5">
            {/* Price Range */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap shrink-0 sm:w-14">
                Budget
              </span>
              <div
                role="group"
                aria-label="Filtrer par fourchette de prix"
                className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-white p-1 border border-black/8"
              >
                {priceFilterOptions.map((opt) => {
                  const active = priceRange === opt.value;
                  const count = countServicesForPriceRange(
                    services,
                    { category: selectedCategory, searchQuery, durationRange },
                    opt.value,
                    settings.priceFilterThresholds,
                  );
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriceRange(opt.value)}
                      className={`px-3 py-1.5 min-h-[36px] sm:min-h-[32px] rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D485A4] ${
                        active
                          ? 'bg-[#F3C8DB] text-zinc-900 font-medium'
                          : count === 0
                          ? 'text-zinc-400 hover:text-zinc-700 hover:bg-[#FCF4F7]'
                          : 'text-zinc-600 hover:text-zinc-900 hover:bg-[#FCF4F7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Range */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap shrink-0 sm:w-12">
                Durée
              </span>
              <div
                role="group"
                aria-label="Filtrer par durée"
                className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-white p-1 border border-black/8"
              >
                {DURATION_FILTER_OPTIONS.map((opt) => {
                  const active = durationRange === opt.value;
                  const count = countServicesForDurationRange(
                    services,
                    { category: selectedCategory, searchQuery, priceRange },
                    opt.value,
                    settings.priceFilterThresholds,
                  );
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDurationRange(opt.value)}
                      className={`px-3 py-1.5 min-h-[36px] sm:min-h-[32px] rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D485A4] ${
                        active
                          ? 'bg-[#F3C8DB] text-zinc-900 font-medium'
                          : count === 0
                          ? 'text-zinc-400 hover:text-zinc-700 hover:bg-[#FCF4F7]'
                          : 'text-zinc-600 hover:text-zinc-900 hover:bg-[#FCF4F7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-black/6 text-[11px] text-zinc-500">
            <span className="tabular-nums">
              {isFiltered ? (
                <>
                  <strong className="font-semibold text-zinc-900">{visibleServices.length}</strong>{' '}
                  sur {totalVisibleServices} prestation{totalVisibleServices > 1 ? 's' : ''}
                  {selectedCategory !== 'Toutes' ? ` · ${selectedCategory}` : ''}
                </>
              ) : (
                <>
                  {totalVisibleServices} prestation{totalVisibleServices > 1 ? 's' : ''} disponible
                  {totalVisibleServices > 1 ? 's' : ''}
                </>
              )}
            </span>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-zinc-500">Trier</span>
                <select
                  aria-label="Trier les prestations"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as CatalogSortOption)}
                  className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-zinc-800 focus:outline-none focus:border-[#D485A4] focus:ring-2 focus:ring-[#D485A4]/20 cursor-pointer"
                >
                  {CATALOG_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {isFiltered && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="font-medium text-[#A95E76] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          </div>
        </div>

        {visibleServices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/15 py-10 px-6 text-center space-y-2">
            <p className="text-xs text-zinc-500">
              Aucune prestation ne correspond à ces critères de catégorie, budget ou durée.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-medium text-[#A95E76] hover:underline cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleServices.map((srv) => {
            const isFav = favorites.includes(srv.id);
            const hasDiscount =
              srv.originalPrice !== undefined && srv.originalPrice > srv.price;
            const showLaunchLabel = Boolean(settings.launchOfferActive && hasDiscount);
            const modelBasePrice = hasDiscount ? srv.originalPrice! : srv.price;
            const hasModelCrossedPrice =
              srv.modelPrice !== undefined && modelBasePrice > srv.modelPrice;

            return (
              <div
                key={srv.id}
                className="flex flex-col rounded-2xl border border-black/8 bg-white p-4 justify-between gap-4 hover:border-[#E2B5C7] transition-colors"
              >
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#FAF4F7]">
                    <UploadSlot
                      src={srv.image}
                      alt={srv.name}
                      label="Photo"
                      className="w-full h-full rounded-xl"
                      maxDimension={700}
                      readOnly={!canEdit}
                      onUpload={(dataUrl) => onUpdateServiceImage(srv.id, dataUrl)}
                      onRemove={
                        canEdit && srv.image
                          ? () => onUpdateServiceImage(srv.id, undefined)
                          : undefined
                      }
                    />
                    <button
                      type="button"
                      onClick={() => toggleFavorite(srv.id)}
                      aria-label="Favori"
                      className="absolute top-2.5 left-2.5 z-20 w-7 h-7 rounded-full bg-white/90 border border-black/6 flex items-center justify-center text-zinc-500 hover:text-[#C8698E] cursor-pointer"
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${isFav ? 'fill-[#D47EA0] text-[#D47EA0]' : ''}`}
                      />
                    </button>
                  </div>

                  <div>
                    <p className="text-[11px] text-[#A95E76]">
                      {srv.category} · {formatDuration(srv.durationMin)}
                      {srv.isModelOnly ? ' · Modèle' : ''}
                    </p>
                    <h3 className="text-sm font-medium text-zinc-900 mt-0.5 leading-snug">
                      {srv.name}
                    </h3>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2 leading-relaxed">
                      {srv.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-black/5">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      {showLaunchLabel && (
                        <p className="text-[10px] font-medium text-[#A95E76] leading-tight mb-0.5">
                          {settings.launchOfferLabel || 'Offre de lancement'}
                        </p>
                      )}
                      <div className="flex items-baseline gap-2 tabular-nums">
                        {hasDiscount && (
                          <span className="text-xs text-zinc-400 line-through font-normal">
                            {formatPrice(srv.originalPrice!)}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-zinc-900">
                          {formatPrice(srv.price)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartBooking({ serviceId: srv.id })}
                      className="px-4 py-1.5 rounded-full border border-black/25 bg-white hover:bg-zinc-900 hover:text-white text-zinc-900 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
                    >
                      réserver
                    </button>
                  </div>

                  {srv.modelModeEnabled && srv.modelPrice !== undefined && (
                    <button
                      type="button"
                      onClick={() => onStartBooking({ serviceId: srv.id, isModelRate: true })}
                      className="w-full py-1.5 px-3 rounded-full bg-[#FCF2F7] text-[#8F425D] text-[10px] font-medium hover:bg-[#F5DCE8] transition-colors cursor-pointer tabular-nums inline-flex items-center justify-center gap-1.5"
                    >
                      <span>tarif modèle :</span>
                      {hasModelCrossedPrice && (
                        <span className="line-through text-zinc-400 font-normal">
                          {formatPrice(modelBasePrice)}
                        </span>
                      )}
                      <span className="font-semibold">{formatPrice(srv.modelPrice)}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}

        {/* Options / Suppléments clean hairline list */}
        <div className="rounded-2xl border border-black/8 bg-[#FCFAFB] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-clio text-lg sm:text-xl uppercase tracking-[0.12em] font-normal text-zinc-900">
              Options & suppléments
            </h3>
            <span className="text-[11px] text-zinc-500">
              ajoutables à l’étape 2 du tunnel de réservation
            </span>
          </div>
          <div className="divide-y divide-black/6">
            {visibleAddons.map((addon) => (
              <div
                key={addon.id}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-zinc-900">{addon.name}</p>
                  <p className="text-[11px] text-zinc-500 truncate sm:whitespace-normal">
                    {addon.description}
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <span className="font-semibold text-zinc-900">+{formatPrice(addon.price)}</span>
                  <span className="block text-[10px] text-zinc-400">
                    +{formatDuration(addon.durationMin)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. VERIFIED CLIENT TESTIMONIALS & REVIEWS */}
      <ReviewsSection
        reviews={reviews}
        categories={availableCategories}
        hasEligibleBooking={hasEligibleBooking}
        onGoToLeaveReview={onGoToLeaveReview}
      />

      {/* 7. OVERSIZED AIRY BEAUTY WORDMARK + DARK CTA BAR */}
      <section className="pt-8 space-y-4 overflow-hidden">
        <p className="font-script text-2xl text-[#C87797] pl-1">Art by Lya Studio</p>
        <div
          aria-hidden="true"
          className="font-display text-[56px] sm:text-[118px] lg:text-[156px] leading-[0.88] tracking-[0.06em] text-zinc-900 uppercase select-none text-center sm:text-left font-normal"
        >
          art by lya
        </div>
        <button
          type="button"
          onClick={() => onStartBooking()}
          className="w-full py-3.5 px-6 rounded-xl bg-[#222220] hover:bg-zinc-800 text-white text-xs sm:text-sm font-clio uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Réserver votre créneau</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
}
