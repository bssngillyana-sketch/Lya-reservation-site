import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AddonOption,
  BlockedPeriod,
  BookingRecord,
  BookingStatus,
  ChangeRequest,
  ServiceItem,
  StudioSettings,
  WorkingDaySchedule,
} from '../types/salon';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface StudioPublicConfig {
  brandName: string;
  tagline?: string;
  heroHeadline?: string;
  heroSubheadline?: string;
  storyText?: string;
  collectionTitle?: string;
  collectionSubtitle?: string;
  announcement?: string;
  addressAreaHint: string;
  instagramHandle: string;
  snapchatHandle: string;
  studioPhone?: string;
  loyaltyTarget: number;
  loyaltyDiscountAmount: number;
  loyaltyRewardLabel: string;
  slotIntervalMin: number;
  categories?: string[];
  launchOfferActive?: boolean;
  launchOfferLabel?: string;
  priceFilterThresholds?: [number, number];
  rules: StudioSettings['rules'];
  weeklySchedule: WorkingDaySchedule[];
  blockedPeriods: BlockedPeriod[];
  addons: AddonOption[];
}

export interface StudioSlotRecord {
  bookingId: string;
  date: string;
  startTime: string;
  endTime: string;
  totalDurationMin: number;
  status: BookingStatus;
}

const VALID_ID = (id: string) =>
  id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128) || `id-${Date.now()}`;

const VALID_DATE = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date().toISOString().slice(0, 10);

const VALID_TIME = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? t : '10:00');

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively removes `undefined` keys from plain objects and `undefined`
 * elements from arrays so Firestore never rejects optional nested fields
 * (e.g. `breakStart`, `breakEnd`, `startTime`, `endTime`), while preserving
 * Firestore sentinels such as `serverTimestamp()` and `Timestamp`/`Date`.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function normalizeThresholdsPair(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const low = Number(value[0]);
  const high = Number(value[1]);
  if (!Number.isFinite(low) || !Number.isFinite(high)) return undefined;
  const safeLow = Math.min(1999, Math.max(0, Math.round(low)));
  const safeHigh = Math.min(2000, Math.max(safeLow + 1, Math.round(high)));
  return [safeLow, safeHigh];
}

export function subscribeStudioServices(
  onData: (services: ServiceItem[], meta: { fromCache: boolean }) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, 'studio_services'), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ServiceItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : 'Prestation',
          category: typeof data.category === 'string' ? data.category : 'Gel-X',
          description: typeof data.description === 'string' ? data.description : '',
          durationMin: typeof data.durationMin === 'number' ? data.durationMin : 60,
          price: typeof data.price === 'number' ? data.price : 45,
          ...(typeof data.originalPrice === 'number' && data.originalPrice > 0
            ? { originalPrice: data.originalPrice }
            : {}),
          modelModeEnabled: Boolean(data.modelModeEnabled),
          ...(typeof data.modelPrice === 'number' ? { modelPrice: data.modelPrice } : {}),
          ...(typeof data.isModelOnly === 'boolean' ? { isModelOnly: data.isModelOnly } : {}),
          visible: data.visible !== false,
        };
      });
      onData(list, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('studio_services subscription error:', error);
    },
  );
}

export async function saveStudioServiceToFirestore(service: ServiceItem): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const trimmedName = service.name.trim().slice(0, 120);
  if (trimmedName.length < 2) return;
  const safeId = VALID_ID(service.id);
  const path = `studio_services/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      name: trimmedName,
      category: service.category.trim().slice(0, 60) || 'Gel-X',
      description: service.description.trim().slice(0, 500),
      durationMin: Math.min(480, Math.max(10, Math.round(Number(service.durationMin) || 60))),
      price: Math.min(2000, Math.max(0, Number(service.price) || 0)),
      modelModeEnabled: Boolean(service.modelModeEnabled),
      visible: service.visible !== false,
      updatedAt: serverTimestamp(),
    };
    if (
      service.originalPrice !== undefined &&
      Number.isFinite(service.originalPrice) &&
      service.originalPrice > 0
    ) {
      payload.originalPrice = Math.min(2000, Math.max(0, Number(service.originalPrice)));
    }
    if (service.modelPrice !== undefined && Number.isFinite(service.modelPrice)) {
      payload.modelPrice = Math.min(2000, Math.max(0, Number(service.modelPrice)));
    }
    if (service.isModelOnly !== undefined) {
      payload.isModelOnly = Boolean(service.isModelOnly);
    }
    await setDoc(doc(db, 'studio_services', safeId), stripUndefinedDeep(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudioServiceFromFirestore(serviceId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = VALID_ID(serviceId);
  try {
    await deleteDoc(doc(db, 'studio_services', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studio_services/${safeId}`);
  }
}

export function subscribeStudioConfig(
  onData: (config: StudioPublicConfig | null) => void,
  onError?: (err: unknown) => void,
): () => void {
  return onSnapshot(
    doc(db, 'studio_config', 'public'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        brandName: typeof data.brandName === 'string' ? data.brandName : 'Art by Lya',
        ...(typeof data.tagline === 'string' ? { tagline: data.tagline } : {}),
        ...(typeof data.heroHeadline === 'string' ? { heroHeadline: data.heroHeadline } : {}),
        ...(typeof data.heroSubheadline === 'string'
          ? { heroSubheadline: data.heroSubheadline }
          : {}),
        ...(typeof data.storyText === 'string' ? { storyText: data.storyText } : {}),
        ...(typeof data.collectionTitle === 'string'
          ? { collectionTitle: data.collectionTitle }
          : {}),
        ...(typeof data.collectionSubtitle === 'string'
          ? { collectionSubtitle: data.collectionSubtitle }
          : {}),
        ...(typeof data.announcement === 'string' ? { announcement: data.announcement } : {}),
        addressAreaHint: typeof data.addressAreaHint === 'string' ? data.addressAreaHint : '',
        instagramHandle: typeof data.instagramHandle === 'string' ? data.instagramHandle : '',
        snapchatHandle: typeof data.snapchatHandle === 'string' ? data.snapchatHandle : '',
        ...(typeof data.studioPhone === 'string' ? { studioPhone: data.studioPhone } : {}),
        loyaltyTarget: typeof data.loyaltyTarget === 'number' ? data.loyaltyTarget : 5,
        loyaltyDiscountAmount:
          typeof data.loyaltyDiscountAmount === 'number' ? data.loyaltyDiscountAmount : 10,
        loyaltyRewardLabel:
          typeof data.loyaltyRewardLabel === 'string' ? data.loyaltyRewardLabel : '',
        slotIntervalMin: typeof data.slotIntervalMin === 'number' ? data.slotIntervalMin : 15,
        ...(Array.isArray(data.categories)
          ? { categories: data.categories.filter((c): c is string => typeof c === 'string') }
          : {}),
        ...(typeof data.launchOfferActive === 'boolean'
          ? { launchOfferActive: data.launchOfferActive }
          : {}),
        ...(typeof data.launchOfferLabel === 'string'
          ? { launchOfferLabel: data.launchOfferLabel }
          : {}),
        ...(normalizeThresholdsPair(data.priceFilterThresholds)
          ? { priceFilterThresholds: normalizeThresholdsPair(data.priceFilterThresholds) }
          : {}),
        rules: (data.rules ?? {}) as StudioSettings['rules'],
        weeklySchedule: Array.isArray(data.weeklySchedule)
          ? (data.weeklySchedule as WorkingDaySchedule[])
          : [],
        blockedPeriods: Array.isArray(data.blockedPeriods)
          ? (data.blockedPeriods as BlockedPeriod[])
          : [],
        addons: Array.isArray(data.addons) ? (data.addons as AddonOption[]) : [],
      });
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('studio_config subscription error:', error);
    },
  );
}

export async function saveStudioConfigToFirestore(
  settings: StudioSettings,
  blockedPeriods: BlockedPeriod[],
  addons: AddonOption[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = 'studio_config/public';
  try {
    const safeThresholds = normalizeThresholdsPair(settings.priceFilterThresholds);
    // Strictly omit secretAddress and adminPassword from the public config doc
    // and strip any nested undefined fields (e.g. optional breakStart/endTime)
    const payload = stripUndefinedDeep<Record<string, unknown>>({
      brandName: settings.brandName.trim().slice(0, 80) || 'Art by Lya',
      tagline: settings.tagline.trim().slice(0, 160),
      heroHeadline: settings.heroHeadline.trim().slice(0, 160),
      heroSubheadline: settings.heroSubheadline.trim().slice(0, 300),
      storyText: (settings.storyText ?? '').trim().slice(0, 400),
      collectionTitle: (settings.collectionTitle ?? '').trim().slice(0, 120),
      collectionSubtitle: (settings.collectionSubtitle ?? '').trim().slice(0, 120),
      announcement: settings.announcement.trim().slice(0, 200),
      addressAreaHint: settings.addressAreaHint.trim().slice(0, 120),
      instagramHandle: settings.instagramHandle.trim().slice(0, 80),
      snapchatHandle: settings.snapchatHandle.trim().slice(0, 80),
      studioPhone: (settings.studioPhone ?? '').trim().slice(0, 30),
      loyaltyTarget: Math.min(50, Math.max(1, Math.round(settings.loyaltyTarget || 5))),
      loyaltyDiscountAmount: Math.min(500, Math.max(0, Number(settings.loyaltyDiscountAmount) || 0)),
      loyaltyRewardLabel: settings.loyaltyRewardLabel.trim().slice(0, 160),
      slotIntervalMin: Math.min(120, Math.max(5, Math.round(settings.slotIntervalMin || 15))),
      categories: (settings.categories ?? []).slice(0, 20).map((c) => c.trim().slice(0, 60)),
      launchOfferActive: Boolean(settings.launchOfferActive),
      launchOfferLabel: (settings.launchOfferLabel ?? 'Offre de lancement').trim().slice(0, 80),
      ...(safeThresholds ? { priceFilterThresholds: safeThresholds } : {}),
      rules: settings.rules,
      weeklySchedule: settings.weeklySchedule.slice(0, 7),
      blockedPeriods: blockedPeriods.slice(0, 80),
      addons: addons.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'studio_config', 'public'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeStudioSlots(
  onData: (slots: StudioSlotRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, 'studio_slots'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudioSlotRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          bookingId: typeof data.bookingId === 'string' ? data.bookingId : d.id,
          date: typeof data.date === 'string' ? data.date : '',
          startTime: typeof data.startTime === 'string' ? data.startTime : '10:00',
          endTime: typeof data.endTime === 'string' ? data.endTime : '11:00',
          totalDurationMin: typeof data.totalDurationMin === 'number' ? data.totalDurationMin : 60,
          status: (typeof data.status === 'string' ? data.status : 'pending_deposit') as BookingStatus,
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('studio_slots subscription error:', error);
    },
  );
}

export function subscribeStudioBookings(
  options: { isAdmin: boolean; uid: string },
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const baseRef = collection(db, 'studio_bookings');
  const q = options.isAdmin
    ? query(baseRef, limit(150))
    : query(baseRef, where('ownerUid', '==', options.uid), limit(80));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: BookingRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          reference: typeof data.reference === 'string' ? data.reference : d.id,
          ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
          clientId: typeof data.clientId === 'string' ? data.clientId : '',
          clientName: typeof data.clientName === 'string' ? data.clientName : 'Cliente',
          clientPhone: typeof data.clientPhone === 'string' ? data.clientPhone : '',
          clientInstagram: typeof data.clientInstagram === 'string' ? data.clientInstagram : '',
          serviceId: typeof data.serviceId === 'string' ? data.serviceId : '',
          serviceName: typeof data.serviceName === 'string' ? data.serviceName : 'Prestation',
          serviceCategory: typeof data.serviceCategory === 'string' ? data.serviceCategory : 'Gel-X',
          isModelRate: Boolean(data.isModelRate),
          addonIds: Array.isArray(data.addonIds)
            ? data.addonIds.filter((x): x is string => typeof x === 'string')
            : [],
          addonNames: Array.isArray(data.addonNames)
            ? data.addonNames.filter((x): x is string => typeof x === 'string')
            : [],
          date: typeof data.date === 'string' ? data.date : '',
          startTime: typeof data.startTime === 'string' ? data.startTime : '10:00',
          endTime: typeof data.endTime === 'string' ? data.endTime : '11:00',
          totalDurationMin: typeof data.totalDurationMin === 'number' ? data.totalDurationMin : 60,
          subtotalPrice: typeof data.subtotalPrice === 'number' ? data.subtotalPrice : 0,
          discountApplied: typeof data.discountApplied === 'number' ? data.discountApplied : 0,
          loyaltyRewardUsed: Boolean(data.loyaltyRewardUsed),
          totalPrice: typeof data.totalPrice === 'number' ? data.totalPrice : 0,
          depositAmount: typeof data.depositAmount === 'number' ? data.depositAmount : 15,
          notes: typeof data.notes === 'string' ? data.notes : '',
          ...(typeof data.unlockedAddress === 'string' && data.unlockedAddress.trim()
            ? { unlockedAddress: data.unlockedAddress }
            : {}),
          status: (typeof data.status === 'string' ? data.status : 'pending_deposit') as BookingStatus,
          ...(typeof data.declineReason === 'string' ? { declineReason: data.declineReason } : {}),
          ...(data.changeRequest && typeof data.changeRequest === 'object'
            ? { changeRequest: data.changeRequest as ChangeRequest }
            : {}),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('studio_bookings subscription error:', error);
    },
  );
}

export async function createStudioBookingInFirestore(booking: BookingRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = VALID_ID(booking.id);
  const path = `studio_bookings/${safeId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(doc(db, 'studio_bookings', safeId), {
      id: safeId,
      reference: booking.reference.trim().slice(0, 24),
      ownerUid: user.uid,
      clientId: VALID_ID(booking.clientId),
      clientName: booking.clientName.trim().slice(0, 100) || 'Cliente',
      clientPhone: booking.clientPhone.trim().slice(0, 30),
      clientInstagram: booking.clientInstagram.trim().slice(0, 80),
      serviceId: VALID_ID(booking.serviceId),
      serviceName: booking.serviceName.trim().slice(0, 120) || 'Prestation',
      serviceCategory: booking.serviceCategory.trim().slice(0, 60) || 'Gel-X',
      isModelRate: Boolean(booking.isModelRate),
      addonIds: booking.addonIds.slice(0, 20),
      addonNames: booking.addonNames.slice(0, 20),
      date: VALID_DATE(booking.date),
      startTime: VALID_TIME(booking.startTime),
      endTime: VALID_TIME(booking.endTime),
      totalDurationMin: Math.min(480, Math.max(10, Math.round(booking.totalDurationMin || 60))),
      subtotalPrice: Math.min(3000, Math.max(0, Number(booking.subtotalPrice) || 0)),
      discountApplied: Math.min(1000, Math.max(0, Number(booking.discountApplied) || 0)),
      loyaltyRewardUsed: Boolean(booking.loyaltyRewardUsed),
      totalPrice: Math.min(3000, Math.max(0, Number(booking.totalPrice) || 0)),
      depositAmount: Math.min(500, Math.max(0, Number(booking.depositAmount) || 0)),
      notes: booking.notes.trim().slice(0, 400),
      status: 'pending_deposit',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'studio_slots', safeId), {
      bookingId: safeId,
      date: VALID_DATE(booking.date),
      startTime: VALID_TIME(booking.startTime),
      endTime: VALID_TIME(booking.endTime),
      totalDurationMin: Math.min(480, Math.max(10, Math.round(booking.totalDurationMin || 60))),
      status: 'pending_deposit',
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudioBookingStatusInFirestore(
  bookingId: string,
  status: BookingStatus,
  extra?: {
    declineReason?: string;
    unlockedAddress?: string;
    changeRequest?: ChangeRequest;
    skipSlotUpdate?: boolean;
  },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = VALID_ID(bookingId);
  const path = `studio_bookings/${safeId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const patch: Record<string, unknown> = { status, updatedAt: now };
    if (extra?.declineReason !== undefined) {
      patch.declineReason = extra.declineReason.trim().slice(0, 300);
    }
    if (extra?.unlockedAddress !== undefined) {
      patch.unlockedAddress = extra.unlockedAddress.trim().slice(0, 240);
    }
    if (extra?.changeRequest !== undefined) {
      patch.changeRequest = stripUndefinedDeep(extra.changeRequest);
    }
    batch.update(doc(db, 'studio_bookings', safeId), stripUndefinedDeep(patch));
    if (!extra?.skipSlotUpdate) {
      batch.update(doc(db, 'studio_slots', safeId), { status, updatedAt: now });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitStudioBookingChangeRequestInFirestore(
  bookingId: string,
  changeRequest: ChangeRequest,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = VALID_ID(bookingId);
  const path = `studio_bookings/${safeId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studio_bookings', safeId), {
      changeRequest: {
        type: changeRequest.type,
        message: changeRequest.message.trim().slice(0, 300),
        requestedAt: changeRequest.requestedAt,
        status: changeRequest.status,
      },
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushInitialStudioCatalog(
  services: ServiceItem[],
  settings: StudioSettings,
  blockedPeriods: BlockedPeriod[],
  addons: AddonOption[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  await saveStudioConfigToFirestore(settings, blockedPeriods, addons);
  for (const srv of services.slice(0, 30)) {
    await saveStudioServiceToFirestore(srv);
  }
}
