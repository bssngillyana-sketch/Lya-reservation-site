import {
  AddonOption,
  BlockedPeriod,
  BookingRecord,
  ClientCRM,
  CreateBookingInput,
  CreateReviewInput,
  GalleryItem,
  ReviewRecord,
  SalonState,
  ServiceItem,
  StudioSettings,
  WorkingDaySchedule,
} from '../types/salon';
import { minutesToTime, timeToMinutes } from './availability';
import { formatPublicAuthorName, REVIEW_LIMITS } from './reviews';
import { createSeedData } from './seedData';

const STORAGE_KEY = 'art_by_lya_salon_state_v1';

const DEMO_CLIENT_IDS = new Set(['cli-chloe', 'cli-ines', 'cli-lea']);
const DEMO_BOOKING_IDS = new Set([
  'bk-pending-1',
  'bk-pending-2',
  'bk-confirmed-1',
  'bk-confirmed-2',
  'bk-completed-1',
  'bk-completed-2',
]);
const DEMO_REVIEW_IDS = new Set([
  'rev-seed-1',
  'rev-seed-2',
  'rev-seed-3',
  'rev-seed-4',
  'rev-seed-5',
]);

/**
 * Interface de dépôt abstraite pour faciliter la migration future
 * vers Supabase ou Firebase sans modifier les composants React.
 */
export interface SalonRepository {
  loadState(): SalonState;
  saveState(state: SalonState): void;
  resetDemoData(): SalonState;
  createBooking(state: SalonState, input: CreateBookingInput): { state: SalonState; booking: BookingRecord };
  validateBooking(state: SalonState, bookingId: string): SalonState;
  declineBooking(state: SalonState, bookingId: string, reason?: string): SalonState;
  completeBooking(state: SalonState, bookingId: string): SalonState;
  submitChangeRequest(
    state: SalonState,
    bookingId: string,
    type: 'reschedule' | 'cancel',
    message: string,
  ): SalonState;
  resolveChangeRequest(state: SalonState, bookingId: string, cancelBooking: boolean): SalonState;
  updateWeeklySchedule(state: SalonState, schedule: WorkingDaySchedule[]): SalonState;
  addBlockedPeriod(state: SalonState, block: Omit<BlockedPeriod, 'id'>): SalonState;
  removeBlockedPeriod(state: SalonState, blockId: string): SalonState;
  upsertService(state: SalonState, service: ServiceItem): SalonState;
  deleteService(state: SalonState, serviceId: string): SalonState;
  upsertAddon(state: SalonState, addon: AddonOption): SalonState;
  deleteAddon(state: SalonState, addonId: string): SalonState;
  upsertGalleryItem(state: SalonState, item: GalleryItem): SalonState;
  deleteGalleryItem(state: SalonState, itemId: string): SalonState;
  updateClient(state: SalonState, clientId: string, patch: Partial<ClientCRM>): SalonState;
  updateSettings(state: SalonState, patch: Partial<StudioSettings>): SalonState;
  addReview(state: SalonState, input: CreateReviewInput, explicitId?: string): { state: SalonState; review: ReviewRecord };
  updateReview(state: SalonState, reviewId: string, patch: Partial<Pick<ReviewRecord, 'rating' | 'comment' | 'highlights' | 'visible' | 'studioReply'>>): SalonState;
  deleteReview(state: SalonState, reviewId: string): SalonState;
  replaceReviews(state: SalonState, reviews: ReviewRecord[]): SalonState;
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeReference(): string {
  return `LYA-${Math.floor(1000 + Math.random() * 9000)}`;
}

export class LocalStorageSalonRepository implements SalonRepository {
  loadState(): SalonState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedData();
        this.saveState(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<SalonState>;
      const seed = createSeedData();
      return {
        settings: {
          ...seed.settings,
          ...(parsed.settings ?? {}),
          heroHeadline:
            !parsed.settings?.heroHeadline ||
            parsed.settings.heroHeadline === 'Des ongles pensés comme un bijou.'
              ? seed.settings.heroHeadline
              : parsed.settings.heroHeadline,
          tagline:
            !parsed.settings?.tagline ||
            parsed.settings.tagline === 'Atelier privé d’onglerie & nail art'
              ? seed.settings.tagline
              : parsed.settings.tagline,
          secretAddress:
            !parsed.settings?.secretAddress ||
            parsed.settings.secretAddress.includes('14 rue des Roses')
              ? seed.settings.secretAddress
              : parsed.settings.secretAddress,
          addressAreaHint:
            !parsed.settings?.addressAreaHint ||
            parsed.settings.addressAreaHint.includes('Lyon 3e')
              ? seed.settings.addressAreaHint
              : parsed.settings.addressAreaHint,
          instagramHandle:
            !parsed.settings?.instagramHandle ||
            parsed.settings.instagramHandle === '@artbylya.nails'
              ? seed.settings.instagramHandle
              : parsed.settings.instagramHandle,
          snapchatHandle: parsed.settings?.snapchatHandle || seed.settings.snapchatHandle,
          categories:
            Array.isArray(parsed.settings?.categories) && parsed.settings.categories.length > 0
              ? parsed.settings.categories
              : seed.settings.categories,
          launchOfferActive:
            typeof parsed.settings?.launchOfferActive === 'boolean'
              ? parsed.settings.launchOfferActive
              : seed.settings.launchOfferActive,
          launchOfferLabel:
            typeof parsed.settings?.launchOfferLabel === 'string' &&
            parsed.settings.launchOfferLabel.trim().length > 0
              ? parsed.settings.launchOfferLabel
              : seed.settings.launchOfferLabel,
          priceFilterThresholds:
            Array.isArray(parsed.settings?.priceFilterThresholds) &&
            parsed.settings.priceFilterThresholds.length === 2 &&
            Number.isFinite(Number(parsed.settings.priceFilterThresholds[0])) &&
            Number.isFinite(Number(parsed.settings.priceFilterThresholds[1]))
              ? [
                  Math.max(0, Math.round(Number(parsed.settings.priceFilterThresholds[0]))),
                  Math.max(
                    Math.max(0, Math.round(Number(parsed.settings.priceFilterThresholds[0]))) + 1,
                    Math.round(Number(parsed.settings.priceFilterThresholds[1])),
                  ),
                ]
              : seed.settings.priceFilterThresholds,
          manualSlotsOnly:
            typeof parsed.settings?.manualSlotsOnly === 'boolean'
              ? parsed.settings.manualSlotsOnly
              : true,
          openSlots: Array.isArray(parsed.settings?.openSlots)
            ? parsed.settings.openSlots.filter(
                (slot): slot is { id: string; date: string; startTime: string } =>
                  Boolean(
                    slot &&
                      typeof slot.id === 'string' &&
                      typeof slot.date === 'string' &&
                      typeof slot.startTime === 'string',
                  ),
              )
            : [],
          rules: {
            ...seed.settings.rules,
            ...(parsed.settings?.rules ?? {}),
            depositInstructions: (
              parsed.settings?.rules?.depositInstructions ??
              seed.settings.rules.depositInstructions
            ).replace('@artbylya.nails', '@artbylyas'),
          },
        },
        services: Array.isArray(parsed.services) ? parsed.services : seed.services,
        addons: Array.isArray(parsed.addons) ? parsed.addons : seed.addons,
        gallery: Array.isArray(parsed.gallery) ? parsed.gallery : seed.gallery,
        blockedPeriods: Array.isArray(parsed.blockedPeriods) ? parsed.blockedPeriods : seed.blockedPeriods,
        clients: Array.isArray(parsed.clients)
          ? parsed.clients.filter((c) => !DEMO_CLIENT_IDS.has(c.id))
          : [],
        bookings: Array.isArray(parsed.bookings)
          ? parsed.bookings.filter((b) => !DEMO_BOOKING_IDS.has(b.id))
          : [],
        reviews: Array.isArray(parsed.reviews)
          ? parsed.reviews.filter((r) => !DEMO_REVIEW_IDS.has(r.id))
          : [],
      };
    } catch {
      return createSeedData();
    }
  }

  saveState(state: SalonState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceeded silently — state stays active in memory
    }
  }

  resetDemoData(): SalonState {
    const seed = createSeedData();
    this.saveState(seed);
    return seed;
  }

  createBooking(state: SalonState, input: CreateBookingInput): { state: SalonState; booking: BookingRecord } {
    const service = state.services.find((s) => s.id === input.serviceId);
    if (!service) {
      throw new Error('Prestation introuvable.');
    }
    const addons = state.addons.filter((a) => input.addonIds.includes(a.id));
    const useModelRate = Boolean(input.isModelRate && service.modelModeEnabled && service.modelPrice !== undefined);
    const basePrice = useModelRate ? service.modelPrice! : service.price;
    const addonsPrice = addons.reduce((acc, a) => acc + a.price, 0);
    const totalDurationMin = service.durationMin + addons.reduce((acc, a) => acc + a.durationMin, 0);
    const subtotalPrice = basePrice + addonsPrice;
    const endTime = minutesToTime(timeToMinutes(input.startTime) + totalDurationMin);

    const normalizedInputPhone = normalizePhone(input.clientPhone);
    const normalizedName = input.clientName.trim().toLowerCase();
    const normalizedIg = input.clientInstagram.trim().toLowerCase().replace(/^@/, '');

    let existingClient = state.clients.find((c) => {
      const cPhone = normalizePhone(c.phone);
      const cIg = c.instagram.trim().toLowerCase().replace(/^@/, '');
      if (normalizedInputPhone && cPhone && cPhone === normalizedInputPhone) return true;
      if (normalizedIg && cIg && cIg === normalizedIg) return true;
      return c.name.trim().toLowerCase() === normalizedName;
    });

    const nowISO = new Date().toISOString();
    let clients = [...state.clients];
    const igHandle = input.clientInstagram.trim()
      ? input.clientInstagram.trim().startsWith('@')
        ? input.clientInstagram.trim()
        : `@${input.clientInstagram.trim()}`
      : '';

    const canUseReward =
      Boolean(input.applyLoyaltyReward) &&
      existingClient !== undefined &&
      existingClient.loyaltyPoints >= state.settings.loyaltyTarget;

    const discountApplied = canUseReward
      ? Math.min(state.settings.loyaltyDiscountAmount, subtotalPrice)
      : 0;

    if (!existingClient) {
      existingClient = {
        id: makeId('cli'),
        name: input.clientName.trim(),
        phone: input.clientPhone.trim(),
        instagram: igHandle,
        loyaltyPoints: 0,
        completedVisits: 0,
        privateNotes: '',
        createdAt: nowISO,
      };
      clients = [existingClient, ...clients];
    } else {
      clients = clients.map((c) =>
        c.id === existingClient!.id
          ? {
              ...c,
              phone: input.clientPhone.trim() || c.phone,
              instagram: igHandle || c.instagram,
              loyaltyPoints: canUseReward
                ? Math.max(0, c.loyaltyPoints - state.settings.loyaltyTarget)
                : c.loyaltyPoints,
            }
          : c,
      );
    }

    const booking: BookingRecord = {
      id: makeId('bk'),
      reference: makeReference(),
      clientId: existingClient.id,
      clientName: input.clientName.trim(),
      clientPhone: input.clientPhone.trim(),
      clientInstagram: igHandle,
      serviceId: service.id,
      serviceName: service.name,
      serviceCategory: service.category,
      isModelRate: Boolean(useModelRate || service.isModelOnly),
      addonIds: addons.map((a) => a.id),
      addonNames: addons.map((a) => a.name),
      date: input.date,
      startTime: input.startTime,
      endTime,
      totalDurationMin,
      subtotalPrice,
      discountApplied,
      loyaltyRewardUsed: canUseReward,
      totalPrice: Math.max(0, subtotalPrice - discountApplied),
      depositAmount: state.settings.rules.depositAmount,
      notes: input.notes.trim(),
      inspirationImage: input.inspirationImage,
      status: 'pending_deposit',
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    const nextState: SalonState = {
      ...state,
      clients,
      bookings: [booking, ...state.bookings],
    };
    this.saveState(nextState);
    return { state: nextState, booking };
  }

  validateBooking(state: SalonState, bookingId: string): SalonState {
    const nowISO = new Date().toISOString();
    const nextState: SalonState = {
      ...state,
      bookings: state.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'confirmed',
              unlockedAddress: state.settings.secretAddress,
              declineReason: undefined,
              updatedAt: nowISO,
            }
          : b,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  declineBooking(state: SalonState, bookingId: string, reason?: string): SalonState {
    const nowISO = new Date().toISOString();
    const target = state.bookings.find((b) => b.id === bookingId);
    const refundPoints = target?.loyaltyRewardUsed ? state.settings.loyaltyTarget : 0;
    const nextState: SalonState = {
      ...state,
      clients:
        refundPoints && target
          ? state.clients.map((c) =>
              c.id === target.clientId
                ? { ...c, loyaltyPoints: c.loyaltyPoints + refundPoints }
                : c,
            )
          : state.clients,
      bookings: state.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'declined',
              declineReason: reason?.trim() || 'Créneau ou acompte non validé.',
              updatedAt: nowISO,
            }
          : b,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  completeBooking(state: SalonState, bookingId: string): SalonState {
    const nowISO = new Date().toISOString();
    const target = state.bookings.find((b) => b.id === bookingId);
    if (!target || target.status === 'completed') return state;

    const nextState: SalonState = {
      ...state,
      bookings: state.bookings.map((b) =>
        b.id === bookingId ? { ...b, status: 'completed', changeRequest: undefined, updatedAt: nowISO } : b,
      ),
      clients: state.clients.map((c) =>
        c.id === target.clientId
          ? {
              ...c,
              completedVisits: c.completedVisits + 1,
              loyaltyPoints: c.loyaltyPoints + 1,
            }
          : c,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  submitChangeRequest(
    state: SalonState,
    bookingId: string,
    type: 'reschedule' | 'cancel',
    message: string,
  ): SalonState {
    const nowISO = new Date().toISOString();
    const nextState: SalonState = {
      ...state,
      bookings: state.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              changeRequest: {
                type,
                message: message.trim() || (type === 'cancel' ? 'Demande d’annulation.' : 'Souhaite déplacer le RDV.'),
                requestedAt: nowISO,
                status: 'open',
              },
              updatedAt: nowISO,
            }
          : b,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  resolveChangeRequest(state: SalonState, bookingId: string, cancelBooking: boolean): SalonState {
    const nowISO = new Date().toISOString();
    const target = state.bookings.find((b) => b.id === bookingId);
    const refundPoints = cancelBooking && target?.loyaltyRewardUsed ? state.settings.loyaltyTarget : 0;
    const nextState: SalonState = {
      ...state,
      clients:
        refundPoints && target
          ? state.clients.map((c) =>
              c.id === target.clientId
                ? { ...c, loyaltyPoints: c.loyaltyPoints + refundPoints }
                : c,
            )
          : state.clients,
      bookings: state.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: cancelBooking ? 'cancelled' : b.status,
              changeRequest: b.changeRequest ? { ...b.changeRequest, status: 'resolved' } : undefined,
              updatedAt: nowISO,
            }
          : b,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  updateWeeklySchedule(state: SalonState, schedule: WorkingDaySchedule[]): SalonState {
    const nextState: SalonState = {
      ...state,
      settings: { ...state.settings, weeklySchedule: schedule },
    };
    this.saveState(nextState);
    return nextState;
  }

  addBlockedPeriod(state: SalonState, block: Omit<BlockedPeriod, 'id'>): SalonState {
    const nextState: SalonState = {
      ...state,
      blockedPeriods: [{ ...block, id: makeId('blk') }, ...state.blockedPeriods],
    };
    this.saveState(nextState);
    return nextState;
  }

  removeBlockedPeriod(state: SalonState, blockId: string): SalonState {
    const nextState: SalonState = {
      ...state,
      blockedPeriods: state.blockedPeriods.filter((b) => b.id !== blockId),
    };
    this.saveState(nextState);
    return nextState;
  }

  upsertService(state: SalonState, service: ServiceItem): SalonState {
    const exists = state.services.some((s) => s.id === service.id);
    const services = exists
      ? state.services.map((s) => (s.id === service.id ? service : s))
      : [...state.services, { ...service, id: service.id || makeId('srv') }];
    const nextState = { ...state, services };
    this.saveState(nextState);
    return nextState;
  }

  deleteService(state: SalonState, serviceId: string): SalonState {
    const nextState = {
      ...state,
      services: state.services.filter((s) => s.id !== serviceId),
    };
    this.saveState(nextState);
    return nextState;
  }

  upsertAddon(state: SalonState, addon: AddonOption): SalonState {
    const exists = state.addons.some((a) => a.id === addon.id);
    const addons = exists
      ? state.addons.map((a) => (a.id === addon.id ? addon : a))
      : [...state.addons, { ...addon, id: addon.id || makeId('add') }];
    const nextState = { ...state, addons };
    this.saveState(nextState);
    return nextState;
  }

  deleteAddon(state: SalonState, addonId: string): SalonState {
    const nextState = {
      ...state,
      addons: state.addons.filter((a) => a.id !== addonId),
    };
    this.saveState(nextState);
    return nextState;
  }

  upsertGalleryItem(state: SalonState, item: GalleryItem): SalonState {
    const exists = state.gallery.some((g) => g.id === item.id);
    const gallery = exists
      ? state.gallery.map((g) => (g.id === item.id ? item : g))
      : [{ ...item, id: item.id || makeId('gal') }, ...state.gallery];
    const nextState = { ...state, gallery };
    this.saveState(nextState);
    return nextState;
  }

  deleteGalleryItem(state: SalonState, itemId: string): SalonState {
    const nextState = {
      ...state,
      gallery: state.gallery.filter((g) => g.id !== itemId),
    };
    this.saveState(nextState);
    return nextState;
  }

  updateClient(state: SalonState, clientId: string, patch: Partial<ClientCRM>): SalonState {
    const nextState: SalonState = {
      ...state,
      clients: state.clients.map((c) => (c.id === clientId ? { ...c, ...patch } : c)),
    };
    this.saveState(nextState);
    return nextState;
  }

  updateSettings(state: SalonState, patch: Partial<StudioSettings>): SalonState {
    const nextState: SalonState = {
      ...state,
      settings: {
        ...state.settings,
        ...patch,
        rules: patch.rules ? { ...state.settings.rules, ...patch.rules } : state.settings.rules,
      },
    };
    this.saveState(nextState);
    return nextState;
  }

  addReview(
    state: SalonState,
    input: CreateReviewInput,
    explicitId?: string,
  ): { state: SalonState; review: ReviewRecord } {
    const nowISO = new Date().toISOString();
    const cleanId = explicitId || makeId('rev');
    const review: ReviewRecord = {
      id: cleanId,
      bookingId: input.bookingId,
      clientId: input.clientId,
      authorUid: input.authorUid,
      authorName: formatPublicAuthorName(input.authorName),
      serviceId: input.serviceId,
      serviceName: input.serviceName.trim().slice(0, REVIEW_LIMITS.serviceNameMax),
      serviceCategory: input.serviceCategory,
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      comment: input.comment.trim().slice(0, REVIEW_LIMITS.commentMax),
      highlights: (input.highlights ?? []).slice(0, REVIEW_LIMITS.maxHighlights),
      verified: true,
      visible: true,
      serviceDate: input.serviceDate,
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    const filtered = state.reviews.filter(
      (r) => r.bookingId !== review.bookingId && r.id !== review.id,
    );
    const nextState: SalonState = {
      ...state,
      reviews: [review, ...filtered],
    };
    this.saveState(nextState);
    return { state: nextState, review };
  }

  updateReview(
    state: SalonState,
    reviewId: string,
    patch: Partial<Pick<ReviewRecord, 'rating' | 'comment' | 'highlights' | 'visible' | 'studioReply'>>,
  ): SalonState {
    const nowISO = new Date().toISOString();
    const nextState: SalonState = {
      ...state,
      reviews: state.reviews.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              ...patch,
              comment:
                patch.comment !== undefined
                  ? patch.comment.trim().slice(0, REVIEW_LIMITS.commentMax)
                  : r.comment,
              studioReply:
                patch.studioReply !== undefined
                  ? patch.studioReply.trim().slice(0, REVIEW_LIMITS.replyMax) || undefined
                  : r.studioReply,
              updatedAt: nowISO,
            }
          : r,
      ),
    };
    this.saveState(nextState);
    return nextState;
  }

  deleteReview(state: SalonState, reviewId: string): SalonState {
    const nextState: SalonState = {
      ...state,
      reviews: state.reviews.filter((r) => r.id !== reviewId),
    };
    this.saveState(nextState);
    return nextState;
  }

  replaceReviews(state: SalonState, reviews: ReviewRecord[]): SalonState {
    const nextState: SalonState = {
      ...state,
      reviews,
    };
    this.saveState(nextState);
    return nextState;
  }
}

export const salonRepo: SalonRepository = new LocalStorageSalonRepository();
