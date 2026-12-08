import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, firebaseApp } from './auth';

export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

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

/**
 * Startup connectivity check against Firestore Enterprise database.
 */
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

function sanitizeDocId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `doc_${Date.now()}`;
}

export interface UserProfileDoc {
  ownerId: string;
  email: string;
  displayName?: string;
  theme: 'dark' | 'light';
  plan: 'free' | 'pro' | 'premium';
  digestTime: string;
  timezone: string;
  outputLanguage: string;
  interval: '6h' | '12h' | '24h';
  notificationsEnabled: boolean;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        email: email.slice(0, 254),
        displayName: (displayName || email.split('@')[0] || 'User').slice(0, 120),
        theme: 'dark',
        plan: 'free',
        digestTime: '08:00',
        timezone: 'IST',
        outputLanguage: 'English',
        interval: '12h',
        notificationsEnabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferencesInCloud(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileDoc,
      'displayName' | 'theme' | 'digestTime' | 'timezone' | 'outputLanguage' | 'interval' | 'notificationsEnabled'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDigestSummaryToCloud(
  uid: string,
  digest: {
    id: string;
    dateKey: string;
    windowLabel: string;
    header: string;
    source: 'gmail' | 'imap' | 'otp-imap' | 'imported' | 'sample';
    summaryText: string;
    worthyCount: number;
    neededCount: number;
    noiseCount: number;
    spamCount: number;
  }
): Promise<void> {
  const docId = sanitizeDocId(digest.id);
  const path = `users/${uid}/digests/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'digests', docId), {
      ownerId: uid,
      dateKey: digest.dateKey.slice(0, 16),
      windowLabel: digest.windowLabel.slice(0, 80),
      header: digest.header.slice(0, 160),
      source: digest.source,
      summaryText: digest.summaryText.slice(0, 2000),
      worthyCount: Math.max(0, Math.min(1000, Math.round(digest.worthyCount))),
      neededCount: Math.max(0, Math.min(1000, Math.round(digest.neededCount))),
      noiseCount: Math.max(0, Math.min(1000, Math.round(digest.noiseCount))),
      spamCount: Math.max(0, Math.min(1000, Math.round(digest.spamCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveDeadlineTaskToCloud(
  uid: string,
  task: {
    id: string;
    title: string;
    sender: string;
    sourceEmailId: string;
    sourceSubject: string;
    category: 'assignment' | 'payment' | 'meeting' | 'action';
    priority: 'critical' | 'high' | 'normal' | 'low';
    dueLabel: string;
    dueIso: string;
    completed: boolean;
    reminderMinutes: number;
  }
): Promise<void> {
  const docId = sanitizeDocId(task.id);
  const path = `users/${uid}/deadlines/${docId}`;
  const ref = doc(db, 'users', uid, 'deadlines', docId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        completed: task.completed,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        title: task.title.slice(0, 220),
        sender: task.sender.slice(0, 160),
        sourceEmailId: task.sourceEmailId.slice(0, 128),
        sourceSubject: task.sourceSubject.slice(0, 220),
        category: task.category,
        priority: task.priority,
        dueLabel: task.dueLabel.slice(0, 80),
        dueIso: task.dueIso.slice(0, 40),
        completed: Boolean(task.completed),
        reminderMinutes: Math.max(0, Math.min(10080, Math.round(task.reminderMinutes))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendChatTurnToCloud(
  uid: string,
  msg: {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    sourceEmailIds: string[];
  }
): Promise<void> {
  const docId = sanitizeDocId(msg.id);
  const path = `users/${uid}/chats/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', docId), {
      ownerId: uid,
      role: msg.role,
      text: msg.text.slice(0, 4000),
      sourceEmailIds: msg.sourceEmailIds.slice(0, 10).map((s) => s.slice(0, 128)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadRecentCloudDigests(uid: string): Promise<Array<Record<string, unknown>>> {
  const path = `users/${uid}/digests`;
  try {
    const q = query(
      collection(db, 'users', uid, 'digests'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Deletes all stored cloud data for the authenticated user (Settings -> Delete My Data).
 */
export async function deleteAllUserCloudData(uid: string): Promise<void> {
  const subcollections = ['digests', 'deadlines', 'chats'] as const;
  for (const sub of subcollections) {
    const path = `users/${uid}/${sub}`;
    try {
      const q = query(
        collection(db, 'users', uid, sub),
        where('ownerId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await deleteDoc(userRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}
