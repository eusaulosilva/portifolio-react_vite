import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore/lite';

export const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const DEFAULT_ADMIN_EMAILS = [
    'saulo.oliveira209939@gmail.com',
    'eusaulosilva@gmail.com',
    'saulo.silva209939@gmail.com',
];

const envAdminEmails = (import.meta.env.VITE_ADMIN_EMAIL || '')
    .split(/[,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

export const ADMIN_EMAILS = Array.from(new Set([...DEFAULT_ADMIN_EMAILS, ...envAdminEmails]));
export const ADMIN_EMAIL = envAdminEmails[0] || DEFAULT_ADMIN_EMAILS[0];

export const isFirebaseConfigured = Boolean(
    firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let cachedDb = null;

export function getFirebaseApp() {
    if (!isFirebaseConfigured) return null;
    return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseDb() {
    if (!isFirebaseConfigured) return null;
    if (!cachedDb) {
        const app = getFirebaseApp();
        if (!app) return null;
        cachedDb = getFirestore(app);
    }
    return cachedDb;
}

export function isAuthorizedAdmin(user) {
    if (!user) return false;
    if (ADMIN_EMAILS.length === 0) return true;
    return ADMIN_EMAILS.includes((user.email || '').trim().toLowerCase());
}
