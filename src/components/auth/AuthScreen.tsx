import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { ArrowRight, Check, CheckCircle2, Copy, Eye, EyeOff, LogOut, Mail, RefreshCw, Star, X } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import { NailCategory, ReviewRecord } from '../../types/salon';
import { ReviewsSection } from '../client/ReviewsSection';
import lyaGlassLogo from '../../assets/images/lya_glass_logo_1797628643735.jpg';

interface AuthScreenProps {
  brandName: string;
  areaHint: string;
  reviews?: ReviewRecord[];
  categories?: NailCategory[];
  reviewSummary?: { averageLabel: string; count: number };
  unverifiedUser: User | null;
  onVerificationConfirmed: () => Promise<void>;
  onPendingProfileInfo?: (info: {
    displayName?: string;
    phone?: string;
    instagram?: string;
  }) => void;
  isModal?: boolean;
  contextMessage?: string;
  onClose?: () => void;
}

type AuthTab = 'login' | 'signup';

function getFriendlyAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou mot de passe incorrect.';
    case 'auth/invalid-email':
      return 'Cette adresse e-mail ne semble pas valide.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cet e-mail. Connectez-vous plutôt.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
    case 'auth/popup-closed-by-user':
      return 'Connexion Google annulée. Connectez-vous directement avec votre e-mail ci-dessus.';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par votre navigateur. Autorisez les pop-ups ou utilisez l’e-mail.';
    case 'auth/operation-not-allowed':
      return 'La connexion par e-mail et mot de passe n’est pas encore activée dans Firebase. Activez le fournisseur « E-mail/Mot de passe » dans la console Firebase Authentication.';
    case 'auth/unauthorized-domain':
      return 'Ce nom de domaine n’est pas encore autorisé dans Firebase. Ajoutez-le dans Authentication → Settings → Authorized domains.';
    case 'auth/network-request-failed':
      return 'Problème de connexion réseau. Vérifiez votre accès internet.';
    default:
      return 'Impossible de finaliser la connexion pour le moment. Réessayez.';
  }
}

function detectInAppBrowser(): string | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/Snapchat/i.test(ua)) return 'Snapchat';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/BytedanceWebview|TikTok|musical_ly/i.test(ua)) return 'TikTok';
  if (/FBAN|FBAV/i.test(ua)) return 'Facebook';
  return null;
}

export function AuthScreen({
  brandName,
  areaHint,
  reviews = [],
  categories = [],
  reviewSummary,
  unverifiedUser,
  onVerificationConfirmed,
  onPendingProfileInfo,
  isModal = false,
  contextMessage,
  onClose,
}: AuthScreenProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const inAppBrowser = useMemo(() => detectInAppBrowser(), []);

  useEffect(() => {
    if (!isModal || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModal, onClose]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setInfoMsg(`Copiez ce lien et ouvrez-le dans Safari ou Chrome : ${window.location.href}`);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleError(null);
    setInfoMsg(null);
    setGoogleBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setGoogleError(getFriendlyAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Veuillez renseigner votre e-mail et votre mot de passe.');
      return;
    }

    if (tab === 'signup' && !displayName.trim()) {
      setError('Veuillez indiquer votre prénom ou nom.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        onPendingProfileInfo?.({
          displayName: displayName.trim(),
          phone: phone.trim(),
        });
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can request resend on verification screen
        }
        setInfoMsg(
          'Compte créé ! Un lien de confirmation vient d’être envoyé à votre adresse e-mail.',
        );
      }
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Saisissez d’abord votre adresse e-mail pour recevoir un lien de réinitialisation.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMsg('Un e-mail de réinitialisation vient d’être envoyé si ce compte existe.');
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfoMsg('Nouveau lien de vérification envoyé. Pensez à vérifier vos spams.');
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!unverifiedUser) return;
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await onVerificationConfirmed();
      if (!auth.currentUser?.emailVerified) {
        setInfoMsg('Votre e-mail n’est pas encore confirmé. Cliquez sur le lien reçu dans votre boîte mail.');
      }
    } catch {
      setError('Impossible de vérifier le statut pour le moment.');
    } finally {
      setBusy(false);
    }
  };

  const shortArea = areaHint.split('·')[0]?.trim() || areaHint;

  const authCard = (
    <div
      className={`relative mx-auto w-full max-w-[460px] rounded-[28px] bg-white shadow-[0_24px_64px_-24px_rgba(128,48,82,0.28)] border border-white/80 overflow-hidden ${
        isModal ? 'max-h-[92vh] overflow-y-auto' : ''
      }`}
    >
      {/* Top pink strip */}
      <div className="bg-[#ECAFC8] text-white text-center px-10 py-2 text-[10px] font-medium tracking-[0.2em] uppercase whitespace-nowrap truncate">
        {brandName} · {shortArea}
      </div>

      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la fenêtre de connexion"
          className="absolute top-10 right-4 z-10 w-8 h-8 rounded-full border border-black/10 bg-white/95 hover:bg-zinc-50 text-zinc-500 hover:text-zinc-900 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="px-6 sm:px-8 pt-6 pb-8 space-y-6">
        {/* Personalized glass logo */}
        <div className="flex flex-col items-center text-center">
          <img
            src={lyaGlassLogo}
            alt="lya"
            className={`${isModal ? 'w-[130px] sm:w-[150px]' : 'w-[155px] sm:w-[180px]'} h-auto object-contain mix-blend-multiply brightness-[1.06] contrast-[1.05] select-none pointer-events-none`}
          />
          <p className="mt-1 text-xs text-zinc-600 max-w-xs leading-relaxed">
            {unverifiedUser
              ? 'Confirmez votre adresse pour accéder à votre espace.'
              : contextMessage || 'Connectez-vous ou créez votre compte pour réserver.'}
          </p>
          {!isModal && reviewSummary && reviewSummary.count > 0 && (
            <a
              href="#avis"
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-zinc-600 hover:text-[#A95E76] transition-colors tabular-nums"
            >
              <Star className="w-3.5 h-3.5 fill-[#C87797] text-[#C87797]" aria-hidden="true" />
              <span className="font-semibold text-zinc-900">{reviewSummary.averageLabel}/5</span>
              <span aria-hidden="true">·</span>
              <span>
                {reviewSummary.count} avis client{reviewSummary.count > 1 ? 's' : ''} vérifié
                {reviewSummary.count > 1 ? 's' : ''}
              </span>
            </a>
          )}
        </div>

            {unverifiedUser ? (
              /* Verification Waiting Card */
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FCF4F7] border border-[#EBCAD8] p-5 text-center space-y-2.5">
                  <div className="mx-auto w-11 h-11 rounded-full bg-white border border-[#EBCAD8] flex items-center justify-center text-[#A95E76]">
                    <Mail className="w-5 h-5" />
                  </div>
                  <h1 className="font-display text-2xl text-zinc-900">
                    Vérifiez votre e-mail
                  </h1>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Un lien de confirmation a été envoyé à{' '}
                    <strong className="text-zinc-900">{unverifiedUser.email}</strong>.
                    Ouvrez-le puis revenez ici (pensez à vérifier vos spams).
                  </p>
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                    {error}
                  </p>
                )}
                {infoMsg && (
                  <p className="rounded-xl bg-[#E9F7EF] border border-[#C1E8D2] px-3.5 py-2.5 text-xs text-[#1D6B42] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMsg}</span>
                  </p>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerified}
                  className="w-full py-3 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>J’ai vérifié mon e-mail</span>
                </button>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResendVerification}
                    className="text-xs font-medium text-[#A95E76] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Renvoyer le lien
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut(auth)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Changer de compte</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Sign-in / Sign-up Card */
              <div className="space-y-5">
                {/* Segmented Toggle */}
                <div
                  role="tablist"
                  aria-label="Connexion ou création de compte"
                  className="grid grid-cols-2 rounded-full bg-[#FCF4F7] border border-[#EFE0E7] p-1 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'login'}
                    onClick={() => {
                      setTab('login');
                      setError(null);
                      setGoogleError(null);
                      setInfoMsg(null);
                    }}
                    className={`py-2 rounded-full font-medium transition-all cursor-pointer ${
                      tab === 'login'
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    Connexion
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signup'}
                    onClick={() => {
                      setTab('signup');
                      setError(null);
                      setGoogleError(null);
                      setInfoMsg(null);
                    }}
                    className={`py-2 rounded-full font-medium transition-all cursor-pointer ${
                      tab === 'signup'
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    Créer un compte
                  </button>
                </div>

                {/* Email & Password Form (primary — works everywhere without redirects) */}
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {tab === 'signup' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-[11px] font-medium text-zinc-700">Prénom & nom *</span>
                        <input
                          type="text"
                          autoComplete="name"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Ex. Camille"
                          className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#D485A4] focus:ring-2 focus:ring-[#D485A4]/20"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-zinc-700">Téléphone</span>
                        <input
                          type="tel"
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="06 00 00 00 00"
                          className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#D485A4] focus:ring-2 focus:ring-[#D485A4]/20"
                        />
                      </label>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label
                      htmlFor="auth-email-input"
                      className="block text-[11px] font-medium text-zinc-700"
                    >
                      Adresse e-mail *
                    </label>
                    <input
                      id="auth-email-input"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (googleError) setGoogleError(null);
                      }}
                      placeholder="votre@email.com"
                      className="w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#D485A4] focus:ring-2 focus:ring-[#D485A4]/20"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-password-input"
                        className="text-[11px] font-medium text-zinc-700"
                      >
                        Mot de passe *
                      </label>
                      {tab === 'login' && (
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          className="text-[11px] text-[#A95E76] hover:underline cursor-pointer"
                        >
                          Oublié ?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (googleError) setGoogleError(null);
                        }}
                        placeholder={tab === 'login' ? '••••••••' : '6 caractères minimum'}
                        className="w-full rounded-xl border border-black/12 bg-white pl-3.5 pr-10 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#D485A4] focus:ring-2 focus:ring-[#D485A4]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed">
                      {error}
                    </p>
                  )}

                  {infoMsg && (
                    <p className="rounded-xl bg-[#E9F7EF] border border-[#C1E8D2] px-3.5 py-2.5 text-xs text-[#1D6B42] leading-relaxed">
                      {infoMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || googleBusy}
                    className="w-full py-3 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <span>
                      {busy
                        ? 'Chargement...'
                        : tab === 'login'
                        ? 'Se connecter'
                        : 'Créer mon compte'}
                    </span>
                    {!busy && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </form>

                <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                  <span className="h-px flex-1 bg-black/8" />
                  <span>ou</span>
                  <span className="h-px flex-1 bg-black/8" />
                </div>

                {/* In-app browser notice (Snapchat/Instagram/TikTok block Google OAuth popups) */}
                {inAppBrowser && (
                  <div className="rounded-2xl bg-[#FCF4F7] border border-[#EBCAD8] px-3.5 py-3 text-xs text-zinc-700 space-y-2">
                    <p className="leading-relaxed">
                      Dans <strong>{inAppBrowser}</strong>, utilisez plutôt votre{' '}
                      <strong>e-mail ci-dessus</strong> ou ouvrez le lien dans{' '}
                      <strong>Safari / Chrome</strong> pour Google.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Lien copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copier le lien pour Safari / Chrome</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Secondary Google sign-in */}
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={googleBusy || busy}
                    onClick={handleGoogleSignIn}
                    className="w-full py-2.5 px-4 rounded-full border border-black/14 bg-white hover:bg-[#FCF8FA] text-zinc-900 text-xs font-medium inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>{googleBusy ? 'Connexion...' : 'Continuer avec Google'}</span>
                  </button>
                  {googleError && (
                    <p className="rounded-xl bg-[#FCF4F7] border border-[#EBCAD8] px-3.5 py-2 text-[11px] text-[#8F425D] leading-relaxed text-center">
                      {googleError}
                    </p>
                  )}
                </div>
              </div>
            )}
        </div>
      </div>
  );

  if (isModal) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connexion Art by Lya"
        className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-3 sm:p-6"
        onClick={() => onClose?.()}
      >
        <div className="w-full max-w-[460px]" onClick={(e) => e.stopPropagation()}>
          {authCard}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen lya-frame-backdrop px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-[960px] space-y-8 sm:space-y-10">
        {authCard}

        {/* Public Verified Reviews Showcase for new clients before sign-in */}
        {reviews.length > 0 && (
          <div className="rounded-[28px] bg-white shadow-[0_22px_60px_-24px_rgba(128,48,82,0.22)] border border-white/80 p-5 sm:p-8 lg:p-10">
            <ReviewsSection reviews={reviews} categories={categories} />
          </div>
        )}
      </div>
    </div>
  );
}
