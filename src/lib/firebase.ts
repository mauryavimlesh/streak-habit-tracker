import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const apiKey = (import.meta as any).env?.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey || 'mock-key-to-prevent-crash';

const config = {
  ...firebaseConfig,
  apiKey
};

export const app = initializeApp(config);
export const auth = getAuth(app);
export const db = initializeFirestore(
  app,
  {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || 'ai-studio-streak-3f2772fc-2e01-4e9a-bb6c-f835e0775244',
);
