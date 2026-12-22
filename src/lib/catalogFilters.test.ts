import assert from 'node:assert/strict';
import test from 'node:test';
import { ServiceItem } from '../types/salon';
import {
  computeServicePopularityCounts,
  countServicesForDurationRange,
  countServicesForPriceRange,
  filterCatalogServices,
  getPriceFilterOptions,
  hasActiveCatalogFilter,
  matchesDurationRange,
  matchesPriceRange,
  normalizePriceThresholds,
  sortCatalogServices,
} from './catalogFilters';

const MOCK_SERVICES: ServiceItem[] = [
  {
    id: 's1',
    name: 'Manucure Russe & BIAB',
    category: 'Manucure Russe',
    description: 'Renfort nude court',
    durationMin: 60,
    price: 42,
    modelModeEnabled: false,
    visible: true,
  },
  {
    id: 's2',
    name: 'Pose Gel-X Court',
    category: 'Gel-X',
    description: 'Capsules américaines naturelles',
    durationMin: 75,
    price: 45,
    modelModeEnabled: true,
    modelPrice: 30,
    visible: true,
  },
  {
    id: 's3',
    name: 'Pose Gel-X Long',
    category: 'Gel-X',
    description: 'Longueur XL avec renfort',
    durationMin: 90,
    price: 52,
    modelModeEnabled: false,
    visible: true,
  },
  {
    id: 's4',
    name: 'Construction Polygel',
    category: 'Polygel',
    description: 'Chablon fin solide',
    durationMin: 105,
    price: 58,
    modelModeEnabled: false,
    visible: true,
  },
  {
    id: 's5',
    name: 'Nail Art Douyin Signature',
    category: 'Nail Art Douyin',
    description: 'Relief 3D aurora cat-eye',
    durationMin: 120,
    price: 68,
    modelModeEnabled: true,
    modelPrice: 45,
    visible: true,
  },
  {
    id: 's6',
    name: 'Pose masquée',
    category: 'Gel-X',
    description: 'Service caché admin',
    durationMin: 60,
    price: 40,
    modelModeEnabled: false,
    visible: false,
  },
];

test('matchesPriceRange partitions exact boundaries cleanly', () => {
  assert.equal(matchesPriceRange(42, 'under_45'), true);
  assert.equal(matchesPriceRange(45, 'under_45'), true);
  assert.equal(matchesPriceRange(45.01, 'under_45'), false);
  assert.equal(matchesPriceRange(45, '46_to_60'), false);
  assert.equal(matchesPriceRange(52, '46_to_60'), true);
  assert.equal(matchesPriceRange(60, '46_to_60'), true);
  assert.equal(matchesPriceRange(60, 'over_60'), false);
  assert.equal(matchesPriceRange(68, 'over_60'), true);
  assert.equal(matchesPriceRange(NaN, 'all'), true);
  assert.equal(matchesPriceRange(NaN, 'under_45'), false);
});

test('matchesDurationRange partitions exact boundaries cleanly', () => {
  assert.equal(matchesDurationRange(60, 'up_to_75'), true);
  assert.equal(matchesDurationRange(75, 'up_to_75'), true);
  assert.equal(matchesDurationRange(76, 'up_to_75'), false);
  assert.equal(matchesDurationRange(75, '76_to_105'), false);
  assert.equal(matchesDurationRange(90, '76_to_105'), true);
  assert.equal(matchesDurationRange(105, '76_to_105'), true);
  assert.equal(matchesDurationRange(105, 'over_105'), false);
  assert.equal(matchesDurationRange(120, 'over_105'), true);
  assert.equal(matchesDurationRange(NaN, 'all'), true);
  assert.equal(matchesDurationRange(NaN, 'up_to_75'), false);
});

test('filterCatalogServices excludes hidden services and applies combined filters', () => {
  const allVisible = filterCatalogServices(MOCK_SERVICES, {
    category: 'Toutes',
    searchQuery: '',
    priceRange: 'all',
    durationRange: 'all',
  });
  assert.deepEqual(
    allVisible.map((s) => s.id),
    ['s1', 's2', 's3', 's4', 's5'],
  );

  const budgetAndShort = filterCatalogServices(MOCK_SERVICES, {
    category: 'Toutes',
    searchQuery: '',
    priceRange: 'under_45',
    durationRange: 'up_to_75',
  });
  assert.deepEqual(
    budgetAndShort.map((s) => s.id),
    ['s1', 's2'],
  );

  const combinedWithCategory = filterCatalogServices(MOCK_SERVICES, {
    category: 'Gel-X',
    searchQuery: 'long',
    priceRange: '46_to_60',
    durationRange: '76_to_105',
  });
  assert.deepEqual(
    combinedWithCategory.map((s) => s.id),
    ['s3'],
  );
});

test('filterCatalogServices returns empty array when no service matches both price and duration', () => {
  const none = filterCatalogServices(MOCK_SERVICES, {
    category: 'Toutes',
    searchQuery: '',
    priceRange: 'under_45',
    durationRange: 'over_105',
  });
  assert.equal(none.length, 0);
});

test('facet count helpers reflect currently active filters accurately', () => {
  assert.equal(
    countServicesForPriceRange(
      MOCK_SERVICES,
      { category: 'Toutes', searchQuery: '', durationRange: 'all' },
      'under_45',
    ),
    2,
  );
  assert.equal(
    countServicesForPriceRange(
      MOCK_SERVICES,
      { category: 'Gel-X', searchQuery: '', durationRange: 'all' },
      '46_to_60',
    ),
    1,
  );
  assert.equal(
    countServicesForDurationRange(
      MOCK_SERVICES,
      { category: 'Toutes', searchQuery: '', priceRange: 'over_60' },
      'over_105',
    ),
    1,
  );
});

test('hasActiveCatalogFilter detects default vs filtered state', () => {
  assert.equal(
    hasActiveCatalogFilter({
      category: 'Toutes',
      searchQuery: '   ',
      priceRange: 'all',
      durationRange: 'all',
    }),
    false,
  );
  assert.equal(
    hasActiveCatalogFilter({
      category: 'Toutes',
      searchQuery: '',
      priceRange: 'under_45',
      durationRange: 'all',
    }),
    true,
  );
  assert.equal(
    hasActiveCatalogFilter({
      category: 'Toutes',
      searchQuery: '',
      priceRange: 'all',
      durationRange: 'up_to_75',
    }),
    true,
  );
});

test('sortCatalogServices sorts by price, duration, and popularity accurately', () => {
  const visibleOnly = MOCK_SERVICES.filter((s) => s.visible);

  assert.deepEqual(
    sortCatalogServices(visibleOnly, 'price_asc').map((s) => s.price),
    [42, 45, 52, 58, 68],
  );
  assert.deepEqual(
    sortCatalogServices(visibleOnly, 'price_desc').map((s) => s.price),
    [68, 58, 52, 45, 42],
  );
  assert.deepEqual(
    sortCatalogServices(visibleOnly, 'duration_asc').map((s) => s.durationMin),
    [60, 75, 90, 105, 120],
  );
  assert.deepEqual(
    sortCatalogServices(visibleOnly, 'duration_desc').map((s) => s.durationMin),
    [120, 105, 90, 75, 60],
  );

  const popularity = computeServicePopularityCounts(
    [
      { serviceId: 's5', visible: true },
      { serviceId: 's5', visible: true },
      { serviceId: 's1', visible: false },
    ],
    [
      { serviceId: 's3', status: 'confirmed' },
      { serviceId: 's2', status: 'cancelled' },
    ],
  );
  assert.equal(popularity.s5, 4);
  assert.equal(popularity.s3, 1);
  assert.equal(popularity.s1, undefined);
  assert.equal(popularity.s2, undefined);

  const popularSorted = sortCatalogServices(visibleOnly, 'popular', popularity);
  assert.equal(popularSorted[0].id, 's5');
  assert.equal(popularSorted[1].id, 's3');
});

test('normalizePriceThresholds and getPriceFilterOptions handle custom thresholds cleanly', () => {
  assert.deepEqual(normalizePriceThresholds(undefined), [45, 60]);
  assert.deepEqual(normalizePriceThresholds([30, 50]), [30, 50]);
  assert.deepEqual(normalizePriceThresholds([50, 40]), [50, 51]);
  assert.deepEqual(normalizePriceThresholds([-5, 25.4]), [0, 25]);

  const options = getPriceFilterOptions([35, 50]);
  assert.deepEqual(
    options.map((o) => o.label),
    ['Tous', '≤ 35 €', '36–50 €', '> 50 €'],
  );

  assert.equal(matchesPriceRange(35, 'under_45', [35, 50]), true);
  assert.equal(matchesPriceRange(36, 'under_45', [35, 50]), false);
  assert.equal(matchesPriceRange(42, '46_to_60', [35, 50]), true);
  assert.equal(matchesPriceRange(50, '46_to_60', [35, 50]), true);
  assert.equal(matchesPriceRange(51, 'over_60', [35, 50]), true);

  assert.equal(
    countServicesForPriceRange(
      MOCK_SERVICES,
      { category: 'Toutes', searchQuery: '', durationRange: 'all' },
      'over_60',
      [40, 55],
    ),
    2,
  );
});

