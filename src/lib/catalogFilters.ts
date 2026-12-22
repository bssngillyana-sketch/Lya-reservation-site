import { NailCategory, ServiceItem } from '../types/salon';

export type PriceRangeFilter = 'all' | 'under_45' | '46_to_60' | 'over_60';
export type DurationRangeFilter = 'all' | 'up_to_75' | '76_to_105' | 'over_105';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

export const DEFAULT_PRICE_FILTER_THRESHOLDS: [number, number] = [45, 60];

export function normalizePriceThresholds(
  thresholds?: [number, number],
): [number, number] {
  if (!thresholds || !Array.isArray(thresholds) || thresholds.length !== 2) {
    return DEFAULT_PRICE_FILTER_THRESHOLDS;
  }
  const rawLow = Number(thresholds[0]);
  const rawHigh = Number(thresholds[1]);
  const low = Number.isFinite(rawLow) ? Math.max(0, Math.round(rawLow)) : DEFAULT_PRICE_FILTER_THRESHOLDS[0];
  const candidateHigh = Number.isFinite(rawHigh)
    ? Math.max(0, Math.round(rawHigh))
    : DEFAULT_PRICE_FILTER_THRESHOLDS[1];
  const high = candidateHigh > low ? candidateHigh : low + 1;
  return [low, high];
}

export function getPriceFilterOptions(
  thresholds?: [number, number],
): FilterOption<PriceRangeFilter>[] {
  const [low, high] = normalizePriceThresholds(thresholds);
  return [
    { value: 'all', label: 'Tous' },
    { value: 'under_45', label: `≤ ${low} €` },
    { value: '46_to_60', label: `${low + 1}–${high} €` },
    { value: 'over_60', label: `> ${high} €` },
  ];
}

export const PRICE_FILTER_OPTIONS: FilterOption<PriceRangeFilter>[] = getPriceFilterOptions();

export const DURATION_FILTER_OPTIONS: FilterOption<DurationRangeFilter>[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'up_to_75', label: '≤ 1h15' },
  { value: '76_to_105', label: '1h30–1h45' },
  { value: 'over_105', label: '≥ 2h' },
];

export interface CatalogFilterCriteria {
  category: 'Toutes' | NailCategory;
  searchQuery: string;
  priceRange: PriceRangeFilter;
  durationRange: DurationRangeFilter;
}

export function matchesPriceRange(
  price: number,
  range: PriceRangeFilter,
  thresholds?: [number, number],
): boolean {
  if (!Number.isFinite(price)) return range === 'all';
  const [low, high] = normalizePriceThresholds(thresholds);
  switch (range) {
    case 'under_45':
      return price <= low;
    case '46_to_60':
      return price > low && price <= high;
    case 'over_60':
      return price > high;
    case 'all':
    default:
      return true;
  }
}

export function matchesDurationRange(durationMin: number, range: DurationRangeFilter): boolean {
  if (!Number.isFinite(durationMin)) return range === 'all';
  switch (range) {
    case 'up_to_75':
      return durationMin <= 75;
    case '76_to_105':
      return durationMin > 75 && durationMin <= 105;
    case 'over_105':
      return durationMin > 105;
    case 'all':
    default:
      return true;
  }
}

export function hasActiveCatalogFilter(criteria: CatalogFilterCriteria): boolean {
  return (
    criteria.category !== 'Toutes' ||
    criteria.searchQuery.trim().length > 0 ||
    criteria.priceRange !== 'all' ||
    criteria.durationRange !== 'all'
  );
}

export function filterCatalogServices(
  services: ServiceItem[],
  criteria: CatalogFilterCriteria,
  thresholds?: [number, number],
): ServiceItem[] {
  const normalizedQuery = criteria.searchQuery.trim().toLowerCase();

  return services.filter((service) => {
    if (!service.visible) return false;
    if (criteria.category !== 'Toutes' && service.category !== criteria.category) return false;
    if (!matchesPriceRange(service.price, criteria.priceRange, thresholds)) return false;
    if (!matchesDurationRange(service.durationMin, criteria.durationRange)) return false;
    if (!normalizedQuery) return true;
    return (
      service.name.toLowerCase().includes(normalizedQuery) ||
      service.category.toLowerCase().includes(normalizedQuery) ||
      service.description.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function countServicesForPriceRange(
  services: ServiceItem[],
  criteria: Omit<CatalogFilterCriteria, 'priceRange'>,
  range: PriceRangeFilter,
  thresholds?: [number, number],
): number {
  return filterCatalogServices(services, { ...criteria, priceRange: range }, thresholds).length;
}

export function countServicesForDurationRange(
  services: ServiceItem[],
  criteria: Omit<CatalogFilterCriteria, 'durationRange'>,
  range: DurationRangeFilter,
  thresholds?: [number, number],
): number {
  return filterCatalogServices(services, { ...criteria, durationRange: range }, thresholds).length;
}

export type CatalogSortOption =
  | 'popular'
  | 'price_asc'
  | 'price_desc'
  | 'duration_asc'
  | 'duration_desc';

export const CATALOG_SORT_OPTIONS: FilterOption<CatalogSortOption>[] = [
  { value: 'popular', label: 'Popularité' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'duration_asc', label: 'Durée croissante' },
  { value: 'duration_desc', label: 'Durée décroissante' },
];

export function computeServicePopularityCounts(
  reviews: Array<{ serviceId: string; visible: boolean }>,
  bookings: Array<{ serviceId: string; status: string }> = [],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of reviews) {
    if (!r.visible || !r.serviceId) continue;
    counts[r.serviceId] = (counts[r.serviceId] ?? 0) + 2;
  }
  for (const b of bookings) {
    if (!b.serviceId || b.status === 'declined' || b.status === 'cancelled') continue;
    counts[b.serviceId] = (counts[b.serviceId] ?? 0) + 1;
  }
  return counts;
}

export function sortCatalogServices(
  services: ServiceItem[],
  sort: CatalogSortOption,
  popularityCounts: Record<string, number> = {},
): ServiceItem[] {
  const list = [...services];
  switch (sort) {
    case 'price_asc':
      return list.sort((a, b) => a.price - b.price || a.durationMin - b.durationMin);
    case 'price_desc':
      return list.sort((a, b) => b.price - a.price || a.durationMin - b.durationMin);
    case 'duration_asc':
      return list.sort((a, b) => a.durationMin - b.durationMin || a.price - b.price);
    case 'duration_desc':
      return list.sort((a, b) => b.durationMin - a.durationMin || b.price - a.price);
    case 'popular':
    default:
      return list.sort((a, b) => {
        const scoreA = popularityCounts[a.id] ?? 0;
        const scoreB = popularityCounts[b.id] ?? 0;
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (a.modelModeEnabled !== b.modelModeEnabled) return a.modelModeEnabled ? -1 : 1;
        return a.price - b.price;
      });
  }
}

