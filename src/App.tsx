import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import {
  Calendar,
  CalendarPlus,
  LayoutGrid,
  LogIn,
  LogOut,
  Search,
  Shield,
  Store,
  X,
} from 'lucide-react';
import { SocialPillLinks } from './components/SocialLinks';
import {
  BookingRecord,
  ClientCRM,
  CreateBookingInput,
  CreateReviewInput,
  SalonState,
} from './types/salon';
import { salonRepo } from './lib/repository';
import { minutesToTime, timeToMinutes } from './lib/availability';
import { canReviewBooking, computeReviewStats, formatRatingFr, mergeReviews } from './lib/reviews';
import {
  auth,
  checkIsAdminUser,
  deleteReviewFromFirestore,
  getOrCreateUserProfile,
  saveReviewToFirestore,
  subscribeReviews,
  testConnection,
  updateReviewInFirestore,
  UserProfileRecord,
} from './lib/firebase';
import {
  createStudioBookingInFirestore,
  deleteStudioGalleryItemFromFirestore,
  deleteStudioMediaFromFirestore,
  deleteStudioServiceFromFirestore,
  getStudioMediaId,
  pushInitialStudioCatalog,
  rescheduleStudioBookingInFirestore,
  saveStudioClientToFirestore,
  saveStudioConfigToFirestore,
  saveStudioGalleryItemToFirestore,
  saveStudioMediaToFirestore,
  saveStudioServiceToFirestore,
  StudioMediaKind,
  StudioMediaRecord,
  StudioSlotRecord,
  submitStudioBookingChangeRequestInFirestore,
  subscribeStudioBookingMedia,
  subscribeStudioBookings,
  subscribeStudioClients,
  subscribeStudioConfig,
  subscribeStudioGallery,
  subscribeStudioMedia,
  subscribeStudioServices,
  subscribeStudioSlots,
  updateStudioBookingStatusInFirestore,
} from './lib/studioSync';
import { deriveClientsWithBookings } from './lib/bookingExtras';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthScreen } from './components/auth/AuthScreen';
import { CatalogGalleryView } from './components/client/CatalogGalleryView';
import { MyBookingsView } from './components/client/MyBookingsView';
import { BookingTunnel } from './components/client/BookingTunnel';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ManualBookingFormPayload } from './components/admin/AgendaBookingModal';

type AppMode = 'client' | 'admin';
type ClientTab = 'catalog' | 'appointments';
type BookingPreset = { serviceId?: string; addonIds?: string[]; isModelRate?: boolean };
type PendingIntent =
  | { type: 'booking'; preset?: BookingPreset }
  | { type: 'appointments' }
  | null;

export default function App() {
  const [state, setState] = useState<SalonState>(() => salonRepo.loadState());
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [mode, setMode] = useState<AppMode>('client');
  const [clientTab, setClientTab] = useState<ClientTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeClientId, setActiveClientId] = useState<string>(
    () => state.clients[0]?.id ?? '',
  );
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingPreset, setBookingPreset] = useState<BookingPreset | undefined>(undefined);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMessage, setAuthModalMessage] = useState<string | undefined>(undefined);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent>(null);
  const [studioSlots, setStudioSlots] = useState<StudioSlotRecord[]>([]);
  const [remoteBookings, setRemoteBookings] = useState<BookingRecord[]>([]);
  const [bookingMediaById, setBookingMediaById] = useState<Record<string, string>>({});
  const [remoteClients, setRemoteClients] = useState<ClientCRM[]>([]);
  const [studioMedia, setStudioMedia] = useState<Record<string, StudioMediaRecord>>({});
  const [mediaSyncError, setMediaSyncError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const clientNoteSaveTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingProfileInfoRef = useRef<{
    displayName?: string;
    phone?: string;
    instagram?: string;
  }>({});

  useEffect(() => {
    const timers = clientNoteSaveTimerRef.current;
    return () => {
      for (const timer of Object.values(timers)) {
        clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const hydrateAuthenticatedUser = async (user: User) => {
    setCurrentUser(user);
    if (!user.emailVerified) {
      setIsAdmin(false);
      setMode('client');
      setUserProfile(null);
      setRemoteBookings([]);
      setBookingMediaById({});
      setRemoteClients([]);
      setAuthReady(true);
      return;
    }

    const adminFlag = await checkIsAdminUser(user);
    setIsAdmin(adminFlag);
    setMode('client');

    try {
      const profile = await getOrCreateUserProfile(user, pendingProfileInfoRef.current);
      if (profile) {
        setUserProfile(profile);
        pendingProfileInfoRef.current = {};
      }
    } catch (err) {
      console.error('Unable to sync user profile:', err);
    } finally {
      setAuthReady(true);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setCurrentUser(null);
        setUserProfile(null);
        setIsAdmin(false);
        setMode('client');
        setClientTab('catalog');
        setRemoteBookings([]);
        setBookingMediaById({});
        setRemoteClients([]);
        setAuthReady(true);
        return;
      }
      void hydrateAuthenticatedUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Automatically close the sign-in modal and resume the visitor's action once verified
  useEffect(() => {
    if (!currentUser || !currentUser.emailVerified) return;
    setAuthModalOpen(false);
    setAuthModalMessage(undefined);
    if (!pendingIntent) return;
    if (pendingIntent.type === 'booking') {
      setBookingPreset(pendingIntent.preset);
      setBookingOpen(true);
    } else if (pendingIntent.type === 'appointments') {
      setMode('client');
      setClientTab('appointments');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setPendingIntent(null);
  }, [currentUser, pendingIntent]);

  // Public real-time sync: services, public config (schedule/rules/addons/blocked), slots & visible reviews
  useEffect(() => {
    let serverHasServices = false;
    const unsubServices = subscribeStudioServices(
      (remoteServices, meta) => {
        if (remoteServices.length > 0) {
          serverHasServices = true;
        } else if (meta.fromCache || !serverHasServices) {
          return;
        }
        setState((prev) => {
          const localImageById = new Map(prev.services.map((s) => [s.id, s.image]));
          const merged = remoteServices.map((srv) => ({
            ...srv,
            image: localImageById.get(srv.id),
          }));
          const next = { ...prev, services: merged };
          salonRepo.saveState(next);
          return next;
        });
      },
      () => {
        // Keep cached/local catalog if offline
      },
    );

    const unsubConfig = subscribeStudioConfig(
      (config) => {
        if (!config) return;
        setState((prev) => {
          const next: SalonState = {
            ...prev,
            settings: {
              ...prev.settings,
              brandName: config.brandName || prev.settings.brandName,
              tagline: config.tagline ?? prev.settings.tagline,
              heroHeadline: config.heroHeadline ?? prev.settings.heroHeadline,
              heroSubheadline: config.heroSubheadline ?? prev.settings.heroSubheadline,
              storyText: config.storyText ?? prev.settings.storyText,
              collectionTitle: config.collectionTitle ?? prev.settings.collectionTitle,
              collectionSubtitle: config.collectionSubtitle ?? prev.settings.collectionSubtitle,
              announcement: config.announcement ?? prev.settings.announcement,
              addressAreaHint: config.addressAreaHint || prev.settings.addressAreaHint,
              instagramHandle: config.instagramHandle || prev.settings.instagramHandle,
              snapchatHandle: config.snapchatHandle || prev.settings.snapchatHandle,
              studioPhone: config.studioPhone ?? prev.settings.studioPhone,
              loyaltyTarget: config.loyaltyTarget || prev.settings.loyaltyTarget,
              loyaltyDiscountAmount:
                config.loyaltyDiscountAmount ?? prev.settings.loyaltyDiscountAmount,
              loyaltyRewardLabel: config.loyaltyRewardLabel || prev.settings.loyaltyRewardLabel,
              slotIntervalMin: config.slotIntervalMin || prev.settings.slotIntervalMin,
              categories: config.categories?.length ? config.categories : prev.settings.categories,
              launchOfferActive:
                typeof config.launchOfferActive === 'boolean'
                  ? config.launchOfferActive
                  : prev.settings.launchOfferActive,
              launchOfferLabel:
                typeof config.launchOfferLabel === 'string' &&
                config.launchOfferLabel.trim().length > 0
                  ? config.launchOfferLabel
                  : prev.settings.launchOfferLabel,
              priceFilterThresholds:
                config.priceFilterThresholds ?? prev.settings.priceFilterThresholds,
              paymentLink: config.paymentLink ?? prev.settings.paymentLink,
              paymentLinkLabel: config.paymentLinkLabel ?? prev.settings.paymentLinkLabel,
              manualSlotsOnly:
                typeof config.manualSlotsOnly === 'boolean'
                  ? config.manualSlotsOnly
                  : prev.settings.manualSlotsOnly ?? true,
              openSlots: Array.isArray(config.openSlots)
                ? config.openSlots
                : prev.settings.openSlots ?? [],
              rules: { ...prev.settings.rules, ...config.rules },
              weeklySchedule: config.weeklySchedule.length
                ? config.weeklySchedule
                : prev.settings.weeklySchedule,
            },
            blockedPeriods: config.blockedPeriods,
            addons: config.addons.length ? config.addons : prev.addons,
          };
          salonRepo.saveState(next);
          return next;
        });
      },
      () => {
        // Keep cached/local settings if offline
      },
    );

    const unsubSlots = subscribeStudioSlots(
      (slots) => setStudioSlots(slots),
      () => {
        // Keep existing slots if offline
      },
    );

    let serverHasGallery = false;
    const unsubGallery = subscribeStudioGallery(
      (remoteGallery, meta) => {
        if (remoteGallery.length > 0) {
          serverHasGallery = true;
        } else if (meta.fromCache || !serverHasGallery) {
          return;
        }
        setState((prev) => {
          const localImageById = new Map(prev.gallery.map((g) => [g.id, g.image]));
          const merged = remoteGallery.map((item) => ({
            ...item,
            image: localImageById.get(item.id),
          }));
          const next = { ...prev, gallery: merged };
          salonRepo.saveState(next);
          return next;
        });
      },
      () => {
        // Keep cached/local gallery if offline
      },
    );

    const unsubMedia = subscribeStudioMedia(
      (mediaMap) => {
        setStudioMedia(mediaMap);
      },
      () => {
        // Keep cached/local media if offline
      },
    );

    return () => {
      unsubServices();
      unsubConfig();
      unsubSlots();
      unsubGallery();
      unsubMedia();
    };
  }, []);

  // Real-time sync of verified reviews (public visible reviews for everyone; all reviews for admin)
  useEffect(() => {
    const unsubscribe = subscribeReviews(
      { isAdmin, uid: currentUser?.uid ?? '' },
      (remoteReviews, meta) => {
        if (remoteReviews.length === 0 && meta.fromCache) return;
        setState((prev) => {
          const nextReviews =
            remoteReviews.length > 0
              ? mergeReviews([], remoteReviews)
              : [];
          const next = { ...prev, reviews: nextReviews };
          salonRepo.saveState(next);
          return next;
        });
      },
      () => {
        // Keep cached/local reviews silently if offline
      },
    );
    return unsubscribe;
  }, [currentUser?.uid, isAdmin]);

  // Real-time sync of bookings when signed in & verified (own bookings for clients, all for admin)
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified) {
      setRemoteBookings([]);
      setBookingMediaById({});
      setRemoteClients([]);
      return;
    }
    const unsubBookings = subscribeStudioBookings(
      { isAdmin, uid: currentUser.uid },
      (list) => setRemoteBookings(list),
      () => {
        // Keep cached bookings if offline
      },
    );
    const unsubBookingMedia = subscribeStudioBookingMedia(
      { isAdmin, uid: currentUser.uid },
      (map) => setBookingMediaById(map),
      () => {
        // Keep cached inspiration photos if offline
      },
    );
    const unsubClients = isAdmin
      ? subscribeStudioClients(
          (list) => setRemoteClients(list),
          () => {
            // Keep cached CRM clients if offline
          },
        )
      : () => {
          setRemoteClients([]);
        };
    return () => {
      unsubBookings();
      unsubBookingMedia();
      unsubClients();
    };
  }, [authReady, currentUser?.uid, currentUser?.emailVerified, isAdmin]);

  const handleVerificationConfirmed = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await hydrateAuthenticatedUser(auth.currentUser);
  };

  const handleSignOut = async () => {
    setBookingOpen(false);
    setAuthModalOpen(false);
    setPendingIntent(null);
    setRemoteBookings([]);
    setBookingMediaById({});
    setRemoteClients([]);
    setSearchQuery('');
    await signOut(auth);
  };

  const openSignInModal = (message: string, intent: PendingIntent = null) => {
    setPendingIntent(intent);
    setAuthModalMessage(message);
    setAuthModalOpen(true);
  };

  const handleOpenBooking = (preset?: BookingPreset) => {
    if (!currentUser || !currentUser.emailVerified) {
      openSignInModal(
        currentUser
          ? 'Confirmez votre adresse e-mail pour finaliser votre réservation.'
          : 'Connectez-vous ou créez votre compte pour réserver votre créneau.',
        { type: 'booking', preset },
      );
      return;
    }
    setBookingPreset(preset);
    setBookingOpen(true);
  };

  const handleOpenAppointments = () => {
    if (!currentUser || !currentUser.emailVerified) {
      openSignInModal(
        currentUser
          ? 'Confirmez votre adresse e-mail pour consulter vos rendez-vous.'
          : 'Connectez-vous pour retrouver vos rendez-vous et laisser un avis.',
        { type: 'appointments' },
      );
      return;
    }
    setMode('client');
    setClientTab('appointments');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitBooking = (input: CreateBookingInput): BookingRecord => {
    const { state: next, booking } = salonRepo.createBooking(state, input);
    const ownedBooking: BookingRecord = currentUser
      ? { ...booking, ownerUid: currentUser.uid }
      : booking;
    const syncedState: SalonState = {
      ...next,
      bookings: next.bookings.map((b) => (b.id === booking.id ? ownedBooking : b)),
    };
    salonRepo.saveState(syncedState);
    setState(syncedState);
    setActiveClientId(ownedBooking.clientId);
    if (currentUser?.emailVerified) {
      setRemoteBookings((prev) => [ownedBooking, ...prev.filter((b) => b.id !== ownedBooking.id)]);
      if (ownedBooking.inspirationImage) {
        setBookingMediaById((prev) => ({
          ...prev,
          [ownedBooking.id]: ownedBooking.inspirationImage!,
        }));
      }
      void createStudioBookingInFirestore(ownedBooking).catch((err) => {
        console.warn('Unable to sync booking to Firestore:', err);
      });
    }
    return ownedBooking;
  };

  const handleCreateReview = async (input: CreateReviewInput) => {
    const { state: next, review } = salonRepo.addReview(state, {
      ...input,
      authorUid: currentUser?.uid,
    });
    setState(next);
    if (currentUser?.emailVerified) {
      try {
        await saveReviewToFirestore(review);
      } catch (err) {
        console.warn('Unable to sync review to Firestore:', err);
      }
    }
  };

  const handleUpdateReview = async (
    reviewId: string,
    patch: { rating?: number; comment?: string; highlights?: string[]; visible?: boolean; studioReply?: string },
  ) => {
    const next = salonRepo.updateReview(state, reviewId, patch);
    setState(next);
    if (currentUser?.emailVerified && !reviewId.startsWith('rev-seed-')) {
      try {
        await updateReviewInFirestore(reviewId, patch);
      } catch (err) {
        console.warn('Unable to sync review update to Firestore:', err);
      }
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    const next = salonRepo.deleteReview(state, reviewId);
    setState(next);
    if (currentUser?.emailVerified && !reviewId.startsWith('rev-seed-')) {
      try {
        await deleteReviewFromFirestore(reviewId);
      } catch (err) {
        console.warn('Unable to delete review from Firestore:', err);
      }
    }
  };

  const mergedBookings = useMemo(() => {
    const byId = new Map<string, BookingRecord>();
    for (const b of state.bookings) {
      const cloudInspo = bookingMediaById[b.id];
      byId.set(b.id, cloudInspo ? { ...b, inspirationImage: cloudInspo } : b);
    }
    for (const rb of remoteBookings) {
      const local = byId.get(rb.id);
      const inspo = bookingMediaById[rb.id] ?? local?.inspirationImage;
      byId.set(rb.id, {
        ...rb,
        ...(inspo ? { inspirationImage: inspo } : {}),
      });
    }
    return Array.from(byId.values());
  }, [state.bookings, remoteBookings, bookingMediaById]);

  const bookingsForAvailability = useMemo(() => {
    const byId = new Map<string, BookingRecord>();
    for (const b of mergedBookings) {
      byId.set(b.id, b);
    }
    for (const slot of studioSlots) {
      if (byId.has(slot.bookingId)) continue;
      byId.set(slot.bookingId, {
        id: slot.bookingId,
        reference: '',
        clientId: '',
        clientName: '',
        clientPhone: '',
        clientInstagram: '',
        serviceId: '',
        serviceName: '',
        serviceCategory: '',
        isModelRate: false,
        addonIds: [],
        addonNames: [],
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        totalDurationMin: slot.totalDurationMin,
        subtotalPrice: 0,
        discountApplied: 0,
        loyaltyRewardUsed: false,
        totalPrice: 0,
        depositAmount: 0,
        notes: '',
        status: slot.status,
        createdAt: '',
        updatedAt: '',
      });
    }
    return Array.from(byId.values());
  }, [mergedBookings, studioSlots]);

  const clientOwnedBookings = useMemo(
    () =>
      currentUser?.emailVerified
        ? mergedBookings.filter((b) => b.ownerUid === currentUser.uid)
        : [],
    [mergedBookings, currentUser?.uid, currentUser?.emailVerified],
  );

  const effectiveSettings = useMemo(() => {
    const hero = studioMedia[getStudioMediaId('hero', 'hero')]?.dataUrl;
    const banner = studioMedia[getStudioMediaId('banner', 'banner')]?.dataUrl;
    return {
      ...state.settings,
      heroImage: hero ?? state.settings.heroImage,
      collectionBannerImage: banner ?? state.settings.collectionBannerImage,
    };
  }, [state.settings, studioMedia]);

  const effectiveServices = useMemo(
    () =>
      state.services.map((srv) => {
        const cloudImg = studioMedia[getStudioMediaId('service', srv.id)]?.dataUrl;
        return cloudImg ? { ...srv, image: cloudImg } : srv;
      }),
    [state.services, studioMedia],
  );

  const effectiveGallery = useMemo(
    () =>
      state.gallery.map((item) => {
        const cloudImg = studioMedia[getStudioMediaId('gallery', item.id)]?.dataUrl;
        return cloudImg ? { ...item, image: cloudImg } : item;
      }),
    [state.gallery, studioMedia],
  );

  const derivedClients = useMemo(() => {
    const byId = new Map<string, ClientCRM>();
    for (const c of state.clients) {
      byId.set(c.id, c);
    }
    // Authoritative Firestore CRM docs override local notes/loyalty/visits
    for (const rc of remoteClients) {
      byId.set(rc.id, rc);
    }
    return deriveClientsWithBookings(Array.from(byId.values()), mergedBookings);
  }, [state.clients, remoteClients, mergedBookings]);

  const adminState = useMemo(
    () => ({
      ...state,
      settings: effectiveSettings,
      services: effectiveServices,
      gallery: effectiveGallery,
      clients: derivedClients,
      bookings: mergedBookings,
    }),
    [state, effectiveSettings, effectiveServices, effectiveGallery, derivedClients, mergedBookings],
  );

  const effectiveMode: AppMode = isAdmin ? mode : 'client';
  const reviewStats = computeReviewStats(state.reviews);
  const hasEligibleBooking = clientOwnedBookings.some((b) => canReviewBooking(b, state.reviews));

  const pendingBadgeCount = isAdmin
    ? mergedBookings.filter((b) => b.status === 'pending_deposit').length +
      mergedBookings.filter((b) => b.changeRequest?.status === 'open').length
    : 0;

  const marqueeItems = [
    state.settings.announcement,
    'Gel-X · Polygel · Manucure Russe · Nail Art Douyin',
    `${state.settings.loyaltyTarget} poses = ${state.settings.loyaltyRewardLabel}`,
    state.settings.instagramHandle,
  ];

  const syncConfig = (nextState: SalonState) => {
    if (!isAdmin || !currentUser?.emailVerified) return;
    void saveStudioConfigToFirestore(
      nextState.settings,
      nextState.blockedPeriods,
      nextState.addons,
    ).catch((err) => console.warn('Unable to sync studio config:', err));
  };

  const syncMedia = (kind: StudioMediaKind, targetId: string, dataUrl?: string) => {
    if (!isAdmin || !currentUser?.emailVerified) return;
    const mediaId = getStudioMediaId(kind, targetId);
    setMediaSyncError(null);
    if (dataUrl) {
      setStudioMedia((prev) => ({
        ...prev,
        [mediaId]: { id: mediaId, kind, targetId, dataUrl },
      }));
      void saveStudioMediaToFirestore(kind, targetId, dataUrl).catch((err) => {
        console.warn('Unable to sync studio media:', err);
        setMediaSyncError(
          'Impossible d’envoyer la photo en ligne. Essayez une image plus légère ou vérifiez votre connexion.',
        );
      });
    } else {
      setStudioMedia((prev) => {
        const next = { ...prev };
        delete next[mediaId];
        return next;
      });
      void deleteStudioMediaFromFirestore(kind, targetId).catch((err) =>
        console.warn('Unable to delete studio media:', err),
      );
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <div className="relative min-h-screen lya-frame-backdrop px-2 sm:px-6 lg:px-10 py-2 sm:py-6 pb-24 md:pb-12">
          {/* Delicate vertical margin signature on desktop */}
          <span
            aria-hidden="true"
            className="hidden xl:block fixed left-3 top-1/2 -translate-y-1/2 -rotate-90 origin-center text-[11px] font-medium tracking-[0.38em] uppercase text-white/75 select-none pointer-events-none"
          >
            {state.settings.brandName} · Studio Privé
          </span>

          <div className="mx-auto max-w-[1220px] rounded-[24px] sm:rounded-[30px] bg-white shadow-[0_22px_60px_-24px_rgba(128,48,82,0.22)] border border-white/80 overflow-clip">
            {/* Animated Announcement Ribbon */}
            <div className="bg-[#ECAFC8] text-white overflow-hidden py-2 text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase">
              <div className="animate-lya-marquee flex items-center gap-12 whitespace-nowrap">
                {[...marqueeItems, ...marqueeItems].map((item, idx) => (
                  <span key={idx} className="inline-flex items-center gap-4 shrink-0">
                    <span className="w-1 h-1 rounded-full bg-white/80" />
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Sticky Floating Pill Header */}
            <header
              className={`sticky top-0 z-30 transition-all duration-300 px-3 sm:px-6 ${
                scrolled ? 'py-2 bg-white/90 backdrop-blur-md border-b border-black/6' : 'py-3.5 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 sm:gap-4 rounded-full border border-black/8 bg-white px-3 sm:px-5 py-2 shadow-[0_6px_22px_-12px_rgba(0,0,0,0.12)]">
                {/* Brand */}
                <button
                  type="button"
                  onClick={() => {
                    setMode(isAdmin ? effectiveMode : 'client');
                    setClientTab('catalog');
                    setSearchQuery('');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <span className="font-clio text-sm sm:text-lg font-normal tracking-[0.18em] uppercase text-zinc-900">
                    {state.settings.brandName}
                  </span>
                </button>

                {/* Desktop Client Nav + Search Bar */}
                {effectiveMode === 'client' && (
                  <div className="hidden md:flex items-center gap-3 flex-1 max-w-lg mx-2">
                    <nav className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setClientTab('catalog')}
                        className={`px-3 py-1 rounded-full text-xs transition-colors cursor-pointer ${
                          clientTab === 'catalog'
                            ? 'text-zinc-900 font-semibold underline underline-offset-4 decoration-[#D485A4]'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        catalogue
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAppointments}
                        className={`px-3 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          clientTab === 'appointments'
                            ? 'text-zinc-900 font-semibold underline underline-offset-4 decoration-[#D485A4]'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        mes rdv
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClientTab('catalog');
                          setTimeout(() => {
                            document.getElementById('avis')?.scrollIntoView({ behavior: 'smooth' });
                          }, 60);
                        }}
                        className="px-3 py-1 rounded-full text-xs text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        avis
                      </button>
                    </nav>

                    {clientTab === 'catalog' && (
                      <div className="relative flex-1 min-w-[140px]">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="rechercher…"
                          className="w-full rounded-full border border-black/14 bg-white pl-8 pr-7 py-1 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-[#D485A4]"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Effacer"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Right Controls (Admin switch strictly invisible to clients!) */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setMode((prev) => (prev === 'admin' ? 'client' : 'admin'))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-black/12 bg-[#FCF4F7] text-[#8F425D] text-[11px] font-medium hover:bg-[#F7E5EE] transition-colors cursor-pointer shrink-0"
                    >
                      {effectiveMode === 'admin' ? (
                        <>
                          <Store className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Voir le site</span>
                        </>
                      ) : (
                        <>
                          <Shield className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Admin</span>
                          {pendingBadgeCount > 0 && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D485A4]" />
                          )}
                        </>
                      )}
                    </button>
                  )}

                  <PWAInstallButton compact />

                  {effectiveMode === 'client' && (
                    <button
                      type="button"
                      onClick={() => handleOpenBooking()}
                      className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Réserver</span>
                    </button>
                  )}

                  {currentUser && currentUser.emailVerified ? (
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      aria-label="Se déconnecter"
                      title="Se déconnecter"
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-black/10 bg-white text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 text-[11px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden lg:inline">Déconnexion</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openSignInModal(
                          currentUser
                            ? 'Confirmez votre adresse e-mail pour accéder à votre espace.'
                            : 'Connectez-vous ou créez votre compte pour réserver.',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-black/12 bg-white text-zinc-800 hover:bg-[#FCF3F7] hover:border-[#D9A7BA] text-[11px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{currentUser ? 'Vérifier' : 'Connexion'}</span>
                    </button>
                  )}
                </div>
              </div>
            </header>

            {/* Main Content */}
            <main className="px-4 sm:px-8 pt-4 pb-8 min-h-[68vh]">
              {mediaSyncError && isAdmin && (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-3"
                >
                  <span>{mediaSyncError}</span>
                  <button
                    type="button"
                    onClick={() => setMediaSyncError(null)}
                    className="font-semibold text-red-700 hover:underline cursor-pointer shrink-0"
                  >
                    Fermer
                  </button>
                </div>
              )}
              {effectiveMode === 'client' ? (
                clientTab === 'catalog' ? (
                  <CatalogGalleryView
                    settings={effectiveSettings}
                    services={effectiveServices}
                    addons={state.addons}
                    gallery={effectiveGallery}
                    reviews={state.reviews}
                    bookings={bookingsForAvailability}
                    hasEligibleBooking={hasEligibleBooking}
                    searchQuery={searchQuery}
                    canEdit={isAdmin}
                    onClearSearch={() => setSearchQuery('')}
                    onGoToLeaveReview={handleOpenAppointments}
                    onStartBooking={handleOpenBooking}
                    onUpdateHeroImage={(dataUrl) => {
                      setState(salonRepo.updateSettings(state, { heroImage: dataUrl }));
                      syncMedia('hero', 'hero', dataUrl);
                    }}
                    onUpdateCollectionBannerImage={(dataUrl) => {
                      setState(
                        salonRepo.updateSettings(state, { collectionBannerImage: dataUrl }),
                      );
                      syncMedia('banner', 'banner', dataUrl);
                    }}
                    onUpdateGalleryImage={(itemId, dataUrl) => {
                      const item = effectiveGallery.find((g) => g.id === itemId);
                      if (!item) return;
                      const updatedItem = { ...item, image: dataUrl };
                      setState(salonRepo.upsertGalleryItem(state, updatedItem));
                      if (isAdmin && currentUser?.emailVerified) {
                        void saveStudioGalleryItemToFirestore(updatedItem).catch((err) =>
                          console.warn('Unable to sync gallery item:', err),
                        );
                        syncMedia('gallery', itemId, dataUrl);
                      }
                    }}
                    onUpdateServiceImage={(serviceId, dataUrl) => {
                      const srv = effectiveServices.find((s) => s.id === serviceId);
                      if (!srv) return;
                      setState(salonRepo.upsertService(state, { ...srv, image: dataUrl }));
                      syncMedia('service', serviceId, dataUrl);
                    }}
                  />
                ) : (
                  <MyBookingsView
                    settings={effectiveSettings}
                    bookings={clientOwnedBookings}
                    reviews={state.reviews}
                    authorUid={currentUser?.uid}
                    userDisplayName={
                      userProfile?.displayName || currentUser?.displayName || undefined
                    }
                    onSubmitChangeRequest={(bookingId, type, message) => {
                      const next = salonRepo.submitChangeRequest(
                        adminState,
                        bookingId,
                        type,
                        message,
                      );
                      setState(next);
                      const updated = next.bookings.find((b) => b.id === bookingId);
                      if (updated?.changeRequest && currentUser?.emailVerified) {
                        setRemoteBookings((prev) =>
                          prev.map((b) => (b.id === bookingId ? updated : b)),
                        );
                        void submitStudioBookingChangeRequestInFirestore(
                          bookingId,
                          updated.changeRequest,
                        ).catch((err) =>
                          console.warn('Unable to sync change request:', err),
                        );
                      }
                    }}
                    onCreateReview={handleCreateReview}
                    onUpdateReview={(reviewId, patch) => handleUpdateReview(reviewId, patch)}
                    onStartBooking={() => handleOpenBooking()}
                  />
                )
              ) : (
                <AdminDashboard
                  state={adminState}
                  onLock={() => void handleSignOut()}
                  onPublishCatalog={() =>
                    pushInitialStudioCatalog(
                      effectiveServices,
                      effectiveSettings,
                      state.blockedPeriods,
                      state.addons,
                      effectiveGallery,
                    )
                  }
                  onValidateBooking={(id) => {
                    const next = salonRepo.validateBooking(adminState, id);
                    setState(next);
                    const updated = next.bookings.find((b) => b.id === id);
                    if (updated) {
                      setRemoteBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
                      void updateStudioBookingStatusInFirestore(id, 'confirmed', {
                        unlockedAddress: state.settings.secretAddress,
                      }).catch((err) => console.warn('Unable to validate booking:', err));
                    }
                  }}
                  onDeclineBooking={(id, reason) => {
                    const next = salonRepo.declineBooking(adminState, id, reason);
                    setState(next);
                    const updated = next.bookings.find((b) => b.id === id);
                    if (updated) {
                      setRemoteBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
                      void updateStudioBookingStatusInFirestore(id, 'declined', {
                        declineReason: updated.declineReason,
                      }).catch((err) => console.warn('Unable to decline booking:', err));
                    }
                  }}
                  onCompleteBooking={(id) => {
                    const next = salonRepo.completeBooking(adminState, id);
                    setState(next);
                    const updated = next.bookings.find((b) => b.id === id);
                    if (updated) {
                      setRemoteBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
                      void updateStudioBookingStatusInFirestore(id, 'completed').catch((err) =>
                        console.warn('Unable to complete booking:', err),
                      );
                      const updatedClient = next.clients.find((c) => c.id === updated.clientId);
                      if (updatedClient && isAdmin && currentUser?.emailVerified) {
                        setRemoteClients((prev) => [
                          updatedClient,
                          ...prev.filter((c) => c.id !== updatedClient.id),
                        ]);
                        void saveStudioClientToFirestore(updatedClient).catch((err) =>
                          console.warn('Unable to sync client loyalty after completion:', err),
                        );
                      }
                    }
                  }}
                  onCreateManualBooking={(payload: ManualBookingFormPayload) => {
                    const { state: nextLocal, booking } = salonRepo.createBooking(adminState, {
                      serviceId: payload.serviceId,
                      addonIds: payload.addonIds,
                      isModelRate: payload.isModelRate,
                      date: payload.date,
                      startTime: payload.startTime,
                      clientName: payload.clientName,
                      clientPhone: payload.clientPhone,
                      clientInstagram: payload.clientInstagram,
                      notes: payload.notes,
                      applyLoyaltyReward: false,
                    });
                    const manualBooking: BookingRecord = {
                      ...booking,
                      ownerUid: currentUser?.uid,
                      status: payload.status,
                      depositAmount: payload.depositAmount,
                      unlockedAddress:
                        payload.status === 'confirmed'
                          ? effectiveSettings.secretAddress
                          : undefined,
                    };
                    const nextState: SalonState = {
                      ...state,
                      clients: nextLocal.clients,
                      bookings: [manualBooking, ...state.bookings],
                    };
                    salonRepo.saveState(nextState);
                    setState(nextState);
                    if (isAdmin && currentUser?.emailVerified) {
                      setRemoteBookings((prev) => [
                        manualBooking,
                        ...prev.filter((b) => b.id !== manualBooking.id),
                      ]);
                      void createStudioBookingInFirestore(manualBooking, {
                        allowConfirmed: true,
                      }).catch((err) =>
                        console.warn('Unable to create manual booking in Firestore:', err),
                      );
                      const manualClient = nextLocal.clients.find(
                        (c) => c.id === manualBooking.clientId,
                      );
                      if (manualClient) {
                        setRemoteClients((prev) => [
                          manualClient,
                          ...prev.filter((c) => c.id !== manualClient.id),
                        ]);
                        void saveStudioClientToFirestore(manualClient).catch((err) =>
                          console.warn('Unable to sync manual client to Firestore:', err),
                        );
                      }
                    }
                  }}
                  onRescheduleBooking={(bookingId, newDate, newStartTime) => {
                    const target = mergedBookings.find((b) => b.id === bookingId);
                    if (!target) return;
                    const endTime = minutesToTime(
                      timeToMinutes(newStartTime) + target.totalDurationMin,
                    );
                    const updatedAt = new Date().toISOString();
                    const nextState: SalonState = {
                      ...state,
                      bookings: state.bookings.map((b) =>
                        b.id === bookingId
                          ? { ...b, date: newDate, startTime: newStartTime, endTime, updatedAt }
                          : b,
                      ),
                    };
                    salonRepo.saveState(nextState);
                    setState(nextState);
                    setRemoteBookings((prev) =>
                      prev.map((b) =>
                        b.id === bookingId
                          ? { ...b, date: newDate, startTime: newStartTime, endTime, updatedAt }
                          : b,
                      ),
                    );
                    if (isAdmin && currentUser?.emailVerified) {
                      void rescheduleStudioBookingInFirestore(
                        bookingId,
                        newDate,
                        newStartTime,
                        endTime,
                        target.status,
                      ).catch((err) =>
                        console.warn('Unable to reschedule booking in Firestore:', err),
                      );
                    }
                  }}
                  onResolveChangeRequest={(id, cancel) => {
                    const next = salonRepo.resolveChangeRequest(adminState, id, cancel);
                    setState(next);
                    const updated = next.bookings.find((b) => b.id === id);
                    if (updated) {
                      setRemoteBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
                      void updateStudioBookingStatusInFirestore(id, updated.status, {
                        changeRequest: updated.changeRequest,
                        skipSlotUpdate: !cancel,
                      }).catch((err) =>
                        console.warn('Unable to resolve change request:', err),
                      );
                    }
                  }}
                  onUpdateSchedule={(schedule) => {
                    const next = salonRepo.updateWeeklySchedule(state, schedule);
                    setState(next);
                    syncConfig(next);
                  }}
                  onAddBlock={(block) => {
                    const next = salonRepo.addBlockedPeriod(state, block);
                    setState(next);
                    syncConfig(next);
                  }}
                  onRemoveBlock={(id) => {
                    const next = salonRepo.removeBlockedPeriod(state, id);
                    setState(next);
                    syncConfig(next);
                  }}
                  onUpsertService={(srv) => {
                    const next = salonRepo.upsertService(state, srv);
                    setState(next);
                    const saved = srv.id
                      ? next.services.find((s) => s.id === srv.id)
                      : next.services[next.services.length - 1];
                    if (saved) {
                      void saveStudioServiceToFirestore(saved).catch((err) =>
                        console.warn('Unable to sync service:', err),
                      );
                      if (srv.image !== undefined) {
                        syncMedia('service', saved.id, srv.image || undefined);
                      }
                    }
                  }}
                  onDeleteService={(id) => {
                    setState(salonRepo.deleteService(state, id));
                    void deleteStudioServiceFromFirestore(id).catch((err) =>
                      console.warn('Unable to delete service:', err),
                    );
                    syncMedia('service', id, undefined);
                  }}
                  onDeleteCategory={(cat) => {
                    const servicesToRemove = state.services.filter((s) => s.category === cat);
                    const galleryToRemove = state.gallery.filter((g) => g.category === cat);
                    const nextServices = state.services.filter((s) => s.category !== cat);
                    const nextGallery = state.gallery.filter((g) => g.category !== cat);
                    const currentCats =
                      state.settings.categories && state.settings.categories.length > 0
                        ? state.settings.categories
                        : ['Gel-X', 'Polygel', 'Manucure Russe', 'Nail Art Douyin'];
                    const nextCategories = currentCats.filter((c) => c !== cat);
                    const next: SalonState = {
                      ...state,
                      services: nextServices,
                      gallery: nextGallery,
                      settings: {
                        ...state.settings,
                        categories: nextCategories.length > 0 ? nextCategories : ['Gel-X'],
                      },
                    };
                    salonRepo.saveState(next);
                    setState(next);
                    syncConfig(next);
                    for (const srv of servicesToRemove) {
                      void deleteStudioServiceFromFirestore(srv.id).catch((err) =>
                        console.warn('Unable to delete service:', err),
                      );
                      syncMedia('service', srv.id, undefined);
                    }
                    for (const gal of galleryToRemove) {
                      void deleteStudioGalleryItemFromFirestore(gal.id).catch((err) =>
                        console.warn('Unable to delete gallery item:', err),
                      );
                      syncMedia('gallery', gal.id, undefined);
                    }
                  }}
                  onUpsertAddon={(addon) => {
                    const next = salonRepo.upsertAddon(state, addon);
                    setState(next);
                    syncConfig(next);
                  }}
                  onDeleteAddon={(id) => {
                    const next = salonRepo.deleteAddon(state, id);
                    setState(next);
                    syncConfig(next);
                  }}
                  onUpsertGalleryItem={(item) => {
                    const next = salonRepo.upsertGalleryItem(state, item);
                    setState(next);
                    const saved = item.id
                      ? next.gallery.find((g) => g.id === item.id)
                      : next.gallery[0];
                    if (saved && isAdmin && currentUser?.emailVerified) {
                      void saveStudioGalleryItemToFirestore(saved).catch((err) =>
                        console.warn('Unable to sync gallery item:', err),
                      );
                      if (item.image !== undefined) {
                        syncMedia('gallery', saved.id, item.image || undefined);
                      }
                    }
                  }}
                  onDeleteGalleryItem={(id) => {
                    setState(salonRepo.deleteGalleryItem(state, id));
                    if (isAdmin && currentUser?.emailVerified) {
                      void deleteStudioGalleryItemFromFirestore(id).catch((err) =>
                        console.warn('Unable to delete gallery item:', err),
                      );
                      syncMedia('gallery', id, undefined);
                    }
                  }}
                  onUpdateClient={(clientId, patch) => {
                    const baseClient =
                      derivedClients.find((c) => c.id === clientId) ??
                      state.clients.find((c) => c.id === clientId);
                    if (!baseClient) return;
                    const updatedClient: ClientCRM = { ...baseClient, ...patch };
                    const existsInState = state.clients.some((c) => c.id === clientId);
                    const nextBaseState = existsInState
                      ? state
                      : { ...state, clients: [baseClient, ...state.clients] };
                    setState(salonRepo.updateClient(nextBaseState, clientId, patch));
                    setRemoteClients((prev) => [
                      updatedClient,
                      ...prev.filter((c) => c.id !== clientId),
                    ]);

                    if (isAdmin && currentUser?.emailVerified) {
                      const isNoteOnlyPatch =
                        'privateNotes' in patch && !('loyaltyPoints' in patch);
                      const existingTimer = clientNoteSaveTimerRef.current[clientId];
                      if (existingTimer) {
                        clearTimeout(existingTimer);
                        delete clientNoteSaveTimerRef.current[clientId];
                      }
                      if (isNoteOnlyPatch) {
                        clientNoteSaveTimerRef.current[clientId] = setTimeout(() => {
                          delete clientNoteSaveTimerRef.current[clientId];
                          void saveStudioClientToFirestore(updatedClient).catch((err) =>
                            console.warn('Unable to save client note:', err),
                          );
                        }, 900);
                      } else {
                        void saveStudioClientToFirestore(updatedClient).catch((err) =>
                          console.warn('Unable to save client CRM update:', err),
                        );
                      }
                    }
                  }}
                  onUpdateSettings={(patch) => {
                    const next = salonRepo.updateSettings(state, patch);
                    setState(next);
                    syncConfig(next);
                    if ('heroImage' in patch) {
                      syncMedia('hero', 'hero', patch.heroImage || undefined);
                    }
                    if ('collectionBannerImage' in patch) {
                      syncMedia('banner', 'banner', patch.collectionBannerImage || undefined);
                    }
                  }}
                  onToggleReviewVisible={(reviewId, nextVisible) =>
                    void handleUpdateReview(reviewId, { visible: nextVisible })
                  }
                  onReplyReview={(reviewId, reply) =>
                    void handleUpdateReview(reviewId, { studioReply: reply })
                  }
                  onDeleteReview={(reviewId) => void handleDeleteReview(reviewId)}
                  onResetDemoData={() => {
                    const fresh = salonRepo.resetDemoData();
                    setState(fresh);
                    setActiveClientId(fresh.clients[0]?.id ?? '');
                  }}
                />
              )}
            </main>

            {/* Minimal Editorial Footer */}
            <footer className="px-6 sm:px-8 py-6 border-t border-black/6 bg-[#FCF9FA] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-500">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-xl uppercase tracking-[0.12em] text-zinc-900">
                  {state.settings.brandName}
                </span>
                <span className="text-zinc-300">·</span>
                <span className="text-[11px]">{state.settings.addressAreaHint}</span>
              </div>
              <SocialPillLinks
                instagramHandle={state.settings.instagramHandle}
                snapchatHandle={state.settings.snapchatHandle}
                className="justify-start sm:justify-end"
              />
            </footer>
          </div>

          {/* Mobile Bottom Navigation (Client mode only) */}
          {effectiveMode === 'client' && (
            <nav className="md:hidden fixed bottom-3 left-3 right-3 z-40 rounded-full bg-zinc-900/95 backdrop-blur-md text-white px-2 py-2 flex items-center justify-around shadow-xl border border-white/10">
              <button
                type="button"
                onClick={() => setClientTab('catalog')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                  clientTab === 'catalog'
                    ? 'bg-white text-zinc-900'
                    : 'text-white/75'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Galerie</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenBooking()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D98CA5] text-zinc-950 text-[11px] font-semibold cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Réserver</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAppointments}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                  clientTab === 'appointments'
                    ? 'bg-white text-zinc-900'
                    : 'text-white/75'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Mes RDV</span>
              </button>
            </nav>
          )}

          {/* 6-step Booking Tunnel Modal */}
          <BookingTunnel
            open={bookingOpen}
            onClose={() => setBookingOpen(false)}
            settings={effectiveSettings}
            services={effectiveServices}
            addons={state.addons}
            blockedPeriods={state.blockedPeriods}
            bookings={bookingsForAvailability}
            clients={derivedClients}
            initialPreset={bookingPreset}
            defaultClient={{
              name: userProfile?.displayName || currentUser?.displayName || '',
              phone: userProfile?.phone || '',
              instagram: userProfile?.instagram || '',
            }}
            onSubmitBooking={handleSubmitBooking}
            onGoToMyBookings={(clientId) => {
              setActiveClientId(clientId);
              setMode('client');
              setClientTab('appointments');
            }}
          />

          {/* Sign-in / Verification Modal (opens on booking, Mes RDV, or header Connexion) */}
          {authModalOpen && (
            <AuthScreen
              isModal
              contextMessage={authModalMessage}
              onClose={() => {
                setAuthModalOpen(false);
                setPendingIntent(null);
              }}
              brandName={state.settings.brandName}
              areaHint={state.settings.addressAreaHint}
              reviewSummary={
                reviewStats.total > 0
                  ? { averageLabel: formatRatingFr(reviewStats.average), count: reviewStats.total }
                  : undefined
              }
              unverifiedUser={currentUser && !currentUser.emailVerified ? currentUser : null}
              onVerificationConfirmed={handleVerificationConfirmed}
              onPendingProfileInfo={(info) => {
                pendingProfileInfoRef.current = info;
              }}
            />
          )}

          <OfflineIndicator />
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}
