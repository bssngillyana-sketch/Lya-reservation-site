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
import { BookingRecord, CreateBookingInput, CreateReviewInput, SalonState } from './types/salon';
import { salonRepo } from './lib/repository';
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
  deleteStudioServiceFromFirestore,
  pushInitialStudioCatalog,
  saveStudioConfigToFirestore,
  saveStudioServiceToFirestore,
  StudioSlotRecord,
  submitStudioBookingChangeRequestInFirestore,
  subscribeStudioBookings,
  subscribeStudioConfig,
  subscribeStudioServices,
  subscribeStudioSlots,
  updateStudioBookingStatusInFirestore,
} from './lib/studioSync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthScreen } from './components/auth/AuthScreen';
import { CatalogGalleryView } from './components/client/CatalogGalleryView';
import { MyBookingsView } from './components/client/MyBookingsView';
import { BookingTunnel } from './components/client/BookingTunnel';
import { AdminDashboard } from './components/admin/AdminDashboard';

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
  const [scrolled, setScrolled] = useState(false);
  const pendingProfileInfoRef = useRef<{
    displayName?: string;
    phone?: string;
    instagram?: string;
  }>({});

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

    return () => {
      unsubServices();
      unsubConfig();
      unsubSlots();
    };
  }, []);

  // Real-time sync of verified reviews (public visible reviews for everyone; all reviews for admin)
  useEffect(() => {
    const unsubscribe = subscribeReviews(
      { isAdmin, uid: currentUser?.uid ?? '' },
      (remoteReviews) => {
        if (remoteReviews.length === 0) return;
        setState((prev) => {
          const merged = mergeReviews(prev.reviews, remoteReviews);
          const next = { ...prev, reviews: merged };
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
      return;
    }
    const unsubscribe = subscribeStudioBookings(
      { isAdmin, uid: currentUser.uid },
      (list) => setRemoteBookings(list),
      () => {
        // Keep cached bookings if offline
      },
    );
    return unsubscribe;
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
      byId.set(b.id, b);
    }
    for (const rb of remoteBookings) {
      const local = byId.get(rb.id);
      byId.set(rb.id, {
        ...rb,
        ...(local?.inspirationImage ? { inspirationImage: local.inspirationImage } : {}),
      });
    }
    return Array.from(byId.values());
  }, [state.bookings, remoteBookings]);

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

  const adminState = useMemo(
    () => ({ ...state, bookings: mergedBookings }),
    [state, mergedBookings],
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
              {effectiveMode === 'client' ? (
                clientTab === 'catalog' ? (
                  <CatalogGalleryView
                    settings={state.settings}
                    services={state.services}
                    addons={state.addons}
                    gallery={state.gallery}
                    reviews={state.reviews}
                    bookings={bookingsForAvailability}
                    hasEligibleBooking={hasEligibleBooking}
                    searchQuery={searchQuery}
                    canEdit={isAdmin}
                    onClearSearch={() => setSearchQuery('')}
                    onGoToLeaveReview={handleOpenAppointments}
                    onStartBooking={handleOpenBooking}
                    onUpdateHeroImage={(dataUrl) =>
                      setState(salonRepo.updateSettings(state, { heroImage: dataUrl }))
                    }
                    onUpdateCollectionBannerImage={(dataUrl) =>
                      setState(
                        salonRepo.updateSettings(state, { collectionBannerImage: dataUrl }),
                      )
                    }
                    onUpdateGalleryImage={(itemId, dataUrl) => {
                      const item = state.gallery.find((g) => g.id === itemId);
                      if (!item) return;
                      setState(salonRepo.upsertGalleryItem(state, { ...item, image: dataUrl }));
                    }}
                    onUpdateServiceImage={(serviceId, dataUrl) => {
                      const srv = state.services.find((s) => s.id === serviceId);
                      if (!srv) return;
                      setState(salonRepo.upsertService(state, { ...srv, image: dataUrl }));
                    }}
                  />
                ) : (
                  <MyBookingsView
                    settings={state.settings}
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
                      state.services,
                      state.settings,
                      state.blockedPeriods,
                      state.addons,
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
                    }
                  }}
                  onDeleteService={(id) => {
                    setState(salonRepo.deleteService(state, id));
                    void deleteStudioServiceFromFirestore(id).catch((err) =>
                      console.warn('Unable to delete service:', err),
                    );
                  }}
                  onDeleteCategory={(cat) => {
                    const servicesToRemove = state.services.filter((s) => s.category === cat);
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
                    }
                  }}
                  onDeleteCategory={(cat) => {
                    const servicesToRemove = state.services.filter((s) => s.category === cat);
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
                  onUpsertGalleryItem={(item) =>
                    setState(salonRepo.upsertGalleryItem(state, item))
                  }
                  onDeleteGalleryItem={(id) =>
                    setState(salonRepo.deleteGalleryItem(state, id))
                  }
                  onUpdateClient={(clientId, patch) =>
                    setState(salonRepo.updateClient(state, clientId, patch))
                  }
                  onUpdateSettings={(patch) => {
                    const next = salonRepo.updateSettings(state, patch);
                    setState(next);
                    syncConfig(next);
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
            settings={state.settings}
            services={state.services}
            addons={state.addons}
            blockedPeriods={state.blockedPeriods}
            bookings={bookingsForAvailability}
            clients={state.clients}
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
