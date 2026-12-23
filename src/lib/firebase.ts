import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { ReviewRecord } from '../types/salon';

// Admin email checked strictly internally (never displayed in client UI)
const ADMIN_EMAIL_NORMALIZED = 'bssngillyana@gmail.com';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  instagram: string;
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) {
    return false;
  }
  try {
    let tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims.email_verified !== true) {
      tokenResult = await user.getIdTokenResult(true);
    }
    if (tokenResult.claims.email_verified !== true) {
      return false;
    }
    const tokenEmail =
      typeof tokenResult.claims.email === 'string'
        ? tokenResult.claims.email.trim().toLowerCase()
        : '';
    if (tokenEmail === ADMIN_EMAIL_NORMALIZED) {
      return true;
    }
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code) === 'permission-denied';
  }
  return error instanceof Error && /Missing or insufficient permissions/i.test(error.message);
}

async function getVerifiedTokenEmail(user: User, forceRefresh = false): Promise<string | null> {
  let tokenResult = await user.getIdTokenResult(forceRefresh);
  if (tokenResult.claims.email_verified !== true && !forceRefresh) {
    tokenResult = await user.getIdTokenResult(true);
  }
  if (tokenResult.claims.email_verified !== true) {
    return null;
  }
  if (typeof tokenResult.claims.email === 'string' && tokenResult.claims.email.trim()) {
    return tokenResult.claims.email.trim();
  }
  return user.email?.trim() || null;
}

export async function getOrCreateUserProfile(
  user: User,
  extra?: { displayName?: string; phone?: string; instagram?: string },
): Promise<UserProfileRecord | null> {
  if (!user.emailVerified || !user.email) {
    return null;
  }

  const tokenEmail = await getVerifiedTokenEmail(user);
  if (!tokenEmail) {
    return null;
  }

  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const readProfile = async () => {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: user.uid,
      displayName:
        typeof data.displayName === 'string' && data.displayName.trim()
          ? data.displayName
          : user.displayName || tokenEmail.split('@')[0],
      email: typeof data.email === 'string' ? data.email : tokenEmail,
      phone: typeof data.phone === 'string' ? data.phone : '',
      instagram: typeof data.instagram === 'string' ? data.instagram : '',
    } satisfies UserProfileRecord;
  };

  let existingProfile: UserProfileRecord | null = null;
  try {
    existingProfile = await readProfile();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await user.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 250));
        existingProfile = await readProfile();
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.GET, path);
      }
    } else {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (existingProfile) {
    return existingProfile;
  }

  const fallbackName =
    extra?.displayName?.trim() ||
    user.displayName?.trim() ||
    tokenEmail.split('@')[0] ||
    'Cliente';
  const record: UserProfileRecord = {
    uid: user.uid,
    displayName: Array.from(fallbackName).slice(0, 100).join(''),
    email: tokenEmail.slice(0, 150),
    phone: (extra?.phone ?? '').trim().slice(0, 30),
    instagram: (extra?.instagram ?? '').trim().slice(0, 80),
  };

  const writeProfile = () =>
    setDoc(ref, {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

  try {
    await writeProfile();
    return record;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await user.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 250));
        await writeProfile();
        return record;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

export function subscribeReviews(
  options: { isAdmin: boolean; uid: string },
  onData: (reviews: ReviewRecord[], meta: { fromCache: boolean }) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'reviews';
  const baseRef = collection(db, path);
  const q = options.isAdmin
    ? query(baseRef, limit(80))
    : query(baseRef, where('visible', '==', true), limit(80));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ReviewRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          bookingId: typeof data.bookingId === 'string' ? data.bookingId : '',
          clientId: options.uid,
          authorUid: typeof data.authorUid === 'string' ? data.authorUid : undefined,
          authorName: typeof data.authorName === 'string' ? data.authorName : 'Cliente',
          serviceId: typeof data.serviceId === 'string' ? data.serviceId : '',
          serviceName: typeof data.serviceName === 'string' ? data.serviceName : 'Prestation',
          serviceCategory: typeof data.serviceCategory === 'string' ? data.serviceCategory : 'Gel-X',
          rating: typeof data.rating === 'number' ? data.rating : 5,
          comment: typeof data.comment === 'string' ? data.comment : '',
          highlights: Array.isArray(data.highlights)
            ? data.highlights.filter((h): h is string => typeof h === 'string').slice(0, 3)
            : [],
          verified: Boolean(data.verified),
          visible: data.visible !== false,
          studioReply: typeof data.studioReply === 'string' && data.studioReply.trim() ? data.studioReply : undefined,
          serviceDate: typeof data.serviceDate === 'string' ? data.serviceDate : '',
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      onData(list, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.warn('Reviews subscription error:', error);
      }
    },
  );
}

export async function saveReviewToFirestore(review: ReviewRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = review.id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const safeBookingId = review.bookingId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const safeServiceId = review.serviceId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(review.serviceDate)
    ? review.serviceDate
    : new Date().toISOString().slice(0, 10);
  const path = `reviews/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      bookingId: safeBookingId,
      authorUid: user.uid,
      authorName: review.authorName.trim().slice(0, 60),
      serviceId: safeServiceId,
      serviceName: review.serviceName.trim().slice(0, 100),
      serviceCategory: review.serviceCategory.trim().slice(0, 60),
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      comment: review.comment.trim().slice(0, 500),
      highlights: (review.highlights ?? [])
        .map((h) => h.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 3),
      verified: true,
      visible: true,
      serviceDate: safeDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'reviews', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReviewInFirestore(
  reviewId: string,
  patch: Partial<Pick<ReviewRecord, 'rating' | 'comment' | 'highlights' | 'visible' | 'studioReply'>>,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = reviewId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const path = `reviews/${safeId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.rating !== undefined) {
      payload.rating = Math.min(5, Math.max(1, Math.round(patch.rating)));
    }
    if (patch.comment !== undefined) {
      payload.comment = patch.comment.trim().slice(0, 500);
    }
    if (patch.highlights !== undefined) {
      payload.highlights = patch.highlights.slice(0, 3);
    }
    if (patch.visible !== undefined) {
      payload.visible = Boolean(patch.visible);
    }
    if (patch.studioReply !== undefined) {
      payload.studioReply = patch.studioReply.trim().slice(0, 300);
    }
    await updateDoc(doc(db, 'reviews', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReviewFromFirestore(reviewId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = reviewId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  const path = `reviews/${safeId}`;
  try {
    await deleteDoc(doc(db, 'reviews', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
