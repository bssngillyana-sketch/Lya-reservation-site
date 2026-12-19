import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import {
  Calendar,
  CalendarPlus,
  LayoutGrid,
  LogOut,
  Search,
  Shield,
  Store,
  X,
} from 'lucide-react';
import { SocialPillLinks } from './components/SocialLinks';
import { CreateBookingInput, CreateReviewInput, SalonState } from './types/salon';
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
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthScreen } from './components/auth/AuthScreen';
import { CatalogGalleryView } from './components/client/CatalogGalleryView';
import { MyBookingsView } from './components/client/MyBookingsView';
import { BookingTunnel } from './components/client/BookingTunnel';
import { AdminDashboard } from './components/admin/AdminDashboard';
import lyaGlassLogo from './assets/images/lya_glass_logo_1797628643735.jpg';

type AppMode = 'client' | 'admin';
type ClientTab = 'catalog' | 'appointments';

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
  const [bookingPreset, setBookingPreset] = useState<
    { serviceId?: string; addonIds?: string[]; isModelRate?: boolean } | undefined
  >(undefined);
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
      setAuthReady(true);
      return;
    }

    const adminFlag = await checkIsAdminUser(user);
    setIsAdmin(adminFlag);
    setMode(adminFlag ? 'admin' : 'client');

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
        setAuthReady(true);
        return;
      }
      void hydrateAuthenticatedUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Real-time sync of verified reviews from Firestore when authenticated & verified
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified) return;
    const unsubscribe = subscribeReviews(
      { isAdmin, uid: currentUser.uid },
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
        // Keep cached/local reviews silently if offline or rules still propagating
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
    setSearchQuery('');
    await signOut(auth);
  };

  const handleOpenBooking = (preset?: {
    serviceId?: string;
    addonIds?: string[];
    isModelRate?: boolean;
  }) => {
    setBookingPreset(preset);
    setBookingOpen(true);
  };

  const handleSubmitBooking = (input: CreateBookingInput) => {
    const { state: next, booking } = salonRepo.createBooking(state, input);
    setState(next);
    setActiveClientId(booking.clientId);
    return booking;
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

  const effectiveMode: AppMode = isAdmin ? mode : 'client';
  const reviewStats = computeReviewStats(state.reviews);
  const hasEligibleBooking = state.bookings.some(
    (b) => b.clientId === activeClientId && canReviewBooking(b, state.reviews),
  );

  const pendingBadgeCount = isAdmin
    ? state.bookings.filter((b) => b.status === 'pending_deposit').length +
      state.bookings.filter((b) => b.changeRequest?.status === 'open').length
    : 0;

  const marqueeItems = [
    state.settings.announcement,
    'Gel-X · Polygel · Manucure Russe · Nail Art Douyin',
    `${state.settings.loyaltyTarget} poses = ${state.settings.loyaltyRewardLabel}`,
    state.settings.instagramHandle,
  ];

  // 1. Minimal auth loading gate
  if (!authReady) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen lya-frame-backdrop flex items-center justify-center p-6">
          <div className="rounded-[28px] bg-white px-10 py-8 shadow-[0_22px_60px_-24px_rgba(128,48,82,0.22)] border border-white/80 flex flex-col items-center gap-3">
            <img
              src={lyaGlassLogo}
              alt="lya"
              className="w-[140px] h-auto object-contain mix-blend-multiply select-none pointer-events-none"
            />
            <span className="w-5 h-5 rounded-full border-2 border-[#EBCAD8] border-t-[#A95E76] animate-spin" />
          </div>
        </div>
      </MotionConfig>
    );
  }

  // 2. Authentication gate (signed out OR waiting for email verification)
  if (!currentUser || !currentUser.emailVerified) {
    return (
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>
          <AuthScreen
            brandName={state.settings.brandName}
            areaHint={state.settings.addressAreaHint}
            reviews={state.reviews}
            categories={state.settings.categories ?? []}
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
          <OfflineIndicator />
        </ErrorBoundary>
      </MotionConfig>
    );
  }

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
                        onClick={() => setClientTab('appointments')}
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

                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    aria-label="Se déconnecter"
                    title="Se déconnecter"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-black/10 bg-white text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 text-[11px] font-medium transition-colors cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">Déconnexion</span>
                  </button>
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
                    hasEligibleBooking={hasEligibleBooking}
                    searchQuery={searchQuery}
                    canEdit={isAdmin}
                    onClearSearch={() => setSearchQuery('')}
                    onGoToLeaveReview={() => {
                      setClientTab('appointments');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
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
                    clients={state.clients}
                    bookings={state.bookings}
                    reviews={state.reviews}
                    activeClientId={activeClientId}
                    authorUid={currentUser.uid}
                    onSelectClient={setActiveClientId}
                    onSubmitChangeRequest={(bookingId, type, message) =>
                      setState(
                        salonRepo.submitChangeRequest(state, bookingId, type, message),
                      )
                    }
                    onCreateReview={handleCreateReview}
                    onUpdateReview={(reviewId, patch) => handleUpdateReview(reviewId, patch)}
                    onStartBooking={() => handleOpenBooking()}
                  />
                )
              ) : (
                <AdminDashboard
                  state={state}
                  onLock={() => void handleSignOut()}
                  onValidateBooking={(id) => setState(salonRepo.validateBooking(state, id))}
                  onDeclineBooking={(id, reason) =>
                    setState(salonRepo.declineBooking(state, id, reason))
                  }
                  onCompleteBooking={(id) => setState(salonRepo.completeBooking(state, id))}
                  onResolveChangeRequest={(id, cancel) =>
                    setState(salonRepo.resolveChangeRequest(state, id, cancel))
                  }
                  onUpdateSchedule={(schedule) =>
                    setState(salonRepo.updateWeeklySchedule(state, schedule))
                  }
                  onAddBlock={(block) => setState(salonRepo.addBlockedPeriod(state, block))}
                  onRemoveBlock={(id) => setState(salonRepo.removeBlockedPeriod(state, id))}
                  onUpsertService={(srv) => setState(salonRepo.upsertService(state, srv))}
                  onDeleteService={(id) => setState(salonRepo.deleteService(state, id))}
                  onUpsertAddon={(addon) => setState(salonRepo.upsertAddon(state, addon))}
                  onDeleteAddon={(id) => setState(salonRepo.deleteAddon(state, id))}
                  onUpsertGalleryItem={(item) =>
                    setState(salonRepo.upsertGalleryItem(state, item))
                  }
                  onDeleteGalleryItem={(id) =>
                    setState(salonRepo.deleteGalleryItem(state, id))
                  }
                  onUpdateClient={(clientId, patch) =>
                    setState(salonRepo.updateClient(state, clientId, patch))
                  }
                  onUpdateSettings={(patch) =>
                    setState(salonRepo.updateSettings(state, patch))
                  }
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
                onClick={() => setClientTab('appointments')}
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
            bookings={state.bookings}
            clients={state.clients}
            initialPreset={bookingPreset}
            defaultClient={{
              name: userProfile?.displayName || currentUser.displayName || '',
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

          <OfflineIndicator />
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}
