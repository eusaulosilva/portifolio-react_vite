import {
    getAuth,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
} from 'firebase/auth';
import { getFirebaseApp, isFirebaseConfigured } from './firebase';

let cachedAuth = null;

export function getFirebaseAuth() {
    if (!isFirebaseConfigured) return null;
    if (!cachedAuth) {
        const app = getFirebaseApp();
        if (!app) return null;
        cachedAuth = getAuth(app);
    }
    return cachedAuth;
}

export function subscribeToAuth(callback) {
    const auth = getFirebaseAuth();
    if (!auth) {
        callback(null);
        return () => {};
    }
    return onAuthStateChanged(auth, callback);
}

export async function loginWithEmail(email, password) {
    const auth = getFirebaseAuth();
    if (!auth) {
        throw new Error('Firebase não está configurado neste ambiente.');
    }
    return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function loginWithGoogle() {
    const auth = getFirebaseAuth();
    if (!auth) {
        throw new Error('Firebase não está configurado neste ambiente.');
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(auth, provider);
}

export async function logoutAdmin() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
}

export function formatAuthError(error) {
    const code = error?.code || '';
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return 'E-mail ou senha incorretos.';
        case 'auth/invalid-email':
            return 'Informe um endereço de e-mail válido.';
        case 'auth/too-many-requests':
            return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
        case 'auth/popup-closed-by-user':
            return 'Login com Google cancelado.';
        case 'auth/popup-blocked':
            return 'O navegador bloqueou a janela do Google. Permita pop-ups ou entre com e-mail e senha.';
        case 'auth/unauthorized-domain':
            return 'Este domínio ainda não está autorizado no Firebase Authentication (Authorized domains).';
        case 'auth/operation-not-allowed':
            return 'Método de login não ativado no Firebase Authentication.';
        case 'auth/network-request-failed':
            return 'Falha de conexão com o Firebase. Verifique sua internet.';
        default:
            return error?.message || 'Não foi possível concluir a autenticação.';
    }
}
