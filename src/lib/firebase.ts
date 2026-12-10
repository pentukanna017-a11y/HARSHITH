import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  RecaptchaVerifier,
  signInWithCustomToken,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();
export const appleAuthProvider = new OAuthProvider('apple.com');
appleAuthProvider.addScope('email');
appleAuthProvider.addScope('name');

export { RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult };
export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const signInWithApple = () => signInWithPopup(auth, appleAuthProvider);
export const logOut = () => signOut(auth);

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function optionalAuthHeaders(): Promise<Record<string, string>> {
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

export interface SavedWatchEntry {
  id: string;
  ownerId: string;
  itemName: string;
  category: string;
  campusZone: string;
  status: 'watching' | 'resolved';
  notes: string;
  createdAtMs: number;
}

export async function syncPrivateUserProfile(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const profilePath = `users/${user.uid}/private/info`;
  try {
    await setDoc(
      doc(db, 'users', user.uid, 'private', 'info'),
      {
        uid: user.uid,
        displayName: (user.displayName || 'Campus Member').slice(0, 80),
        email: (user.email || '').slice(0, 120),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function listSavedWatches(): Promise<SavedWatchEntry[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const watchesPath = 'savedWatches';
  try {
    const q = query(collection(db, watchesPath), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt as { toMillis?: () => number } | undefined;
        return {
          id: d.id,
          ownerId: String(data.ownerId || uid),
          itemName: String(data.itemName || ''),
          category: String(data.category || 'Other'),
          campusZone: String(data.campusZone || 'Library'),
          status: (data.status === 'resolved' ? 'resolved' : 'watching') as 'watching' | 'resolved',
          notes: String(data.notes || ''),
          createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : 0,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, watchesPath);
  }
}

export async function addSavedWatch(payload: {
  itemName: string;
  category: string;
  campusZone: string;
  notes: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google first to save watchlist items.');
  const watchesPath = 'savedWatches';
  try {
    const ref = await addDoc(collection(db, watchesPath), {
      ownerId: uid,
      itemName: payload.itemName.trim().slice(0, 100),
      category: payload.category.trim().slice(0, 40),
      campusZone: payload.campusZone.trim().slice(0, 40),
      status: 'watching',
      notes: payload.notes.trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, watchesPath);
  }
}

export async function resolveSavedWatch(watchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const watchPath = `savedWatches/${watchId}`;
  try {
    await updateDoc(doc(db, 'savedWatches', watchId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, watchPath);
  }
}

export async function removeSavedWatch(watchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const watchPath = `savedWatches/${watchId}`;
  try {
    await deleteDoc(doc(db, 'savedWatches', watchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, watchPath);
  }
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const PASSKEY_IDS_STORAGE = 'fb_passkey_ids_v1';

export function hasStoredFaceLock(): boolean {
  try {
    const raw = localStorage.getItem(PASSKEY_IDS_STORAGE);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    return Array.isArray(list) && list.length > 0;
  } catch {
    return false;
  }
}

export async function enrollFaceLock(): Promise<{ credentialId: string }> {
  if (!window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('WebAuthn Face Lock / Biometrics is not supported in this browser.');
  }
  const optRes = await authFetch('/api/auth/webauthn/register-options', { method: 'POST' });
  const optData = await optRes.json().catch(() => ({}));
  if (!optRes.ok) {
    throw new Error(optData?.error || 'Could not initialize Face Lock registration.');
  }

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToUint8Array(String(optData.challenge)).buffer as ArrayBuffer,
    rp: {
      name: 'FindBack Campus Recovery',
      id: window.location.hostname,
    },
    user: {
      id: new TextEncoder().encode(String(optData.uid)).buffer as ArrayBuffer,
      name: String(optData.email || optData.uid),
      displayName: String(optData.displayName || 'Campus Member'),
    },
    pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'preferred',
    },
    timeout: 60000,
  };

  const created = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  if (!created) {
    throw new Error('Face Lock enrollment was cancelled.');
  }

  const attResp = created.response as AuthenticatorAttestationResponse;
  const spkiBuffer = typeof attResp.getPublicKey === 'function' ? attResp.getPublicKey() : null;
  if (!spkiBuffer) {
    throw new Error('Your browser did not provide a platform public key for verification.');
  }

  const credentialId = arrayBufferToBase64Url(created.rawId);
  const clientDataJSON = arrayBufferToBase64(attResp.clientDataJSON);
  const spkiBase64 = arrayBufferToBase64(spkiBuffer);

  const verRes = await authFetch('/api/auth/webauthn/register-verify', {
    method: 'POST',
    body: JSON.stringify({
      credentialId,
      clientDataJSON,
      spkiBase64,
    }),
  });
  const verData = await verRes.json().catch(() => ({}));
  if (!verRes.ok) {
    throw new Error(verData?.error || 'Server verification of Face Lock failed.');
  }

  try {
    const existingRaw = localStorage.getItem(PASSKEY_IDS_STORAGE);
    const ids: string[] = existingRaw ? JSON.parse(existingRaw) : [];
    if (!ids.includes(credentialId)) {
      localStorage.setItem(PASSKEY_IDS_STORAGE, JSON.stringify([credentialId, ...ids].slice(0, 5)));
    }
  } catch {
    // ignore storage errors
  }

  return { credentialId };
}

export async function signInWithFaceLock(): Promise<void> {
  if (!window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('WebAuthn Face Lock / Biometrics is not supported in this browser.');
  }
  const optRes = await fetch('/api/auth/webauthn/login-options', { method: 'POST' });
  const optData = await optRes.json().catch(() => ({}));
  if (!optRes.ok) {
    throw new Error(optData?.error || 'Could not start Face Lock sign-in.');
  }

  let allowCredentials: PublicKeyCredentialDescriptor[] | undefined;
  try {
    const saved = localStorage.getItem(PASSKEY_IDS_STORAGE);
    const ids: string[] = saved ? JSON.parse(saved) : [];
    if (Array.isArray(ids) && ids.length > 0) {
      allowCredentials = ids.map((id) => ({
        id: base64UrlToUint8Array(id).buffer as ArrayBuffer,
        type: 'public-key' as const,
      }));
    }
  } catch {
    // allow resident passkey discovery if localStorage empty
  }

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToUint8Array(String(optData.challenge)).buffer as ArrayBuffer,
    rpId: window.location.hostname,
    userVerification: 'required',
    ...(allowCredentials ? { allowCredentials } : {}),
    timeout: 60000,
  };

  const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  if (!assertion) {
    throw new Error('Face Lock prompt was dismissed.');
  }

  const assertResp = assertion.response as AuthenticatorAssertionResponse;
  const verRes = await fetch('/api/auth/webauthn/login-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      credentialId: arrayBufferToBase64Url(assertion.rawId),
      clientDataJSON: arrayBufferToBase64(assertResp.clientDataJSON),
      authenticatorData: arrayBufferToBase64(assertResp.authenticatorData),
      signature: arrayBufferToBase64(assertResp.signature),
    }),
  });
  const verData = await verRes.json().catch(() => ({}));
  if (!verRes.ok || !verData?.customToken) {
    throw new Error(
      verData?.error ||
        'No Face Lock passkey matched on this server. Sign in once with Gmail, Apple, or Mobile OTP and enable Face Lock first.'
    );
  }

  await signInWithCustomToken(auth, String(verData.customToken));
}
