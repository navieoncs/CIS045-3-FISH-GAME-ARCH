/**
 * @fileoverview Firebase Authentication service (Email/Password + Google OAuth + Anonymous sign-in + session observer).
 * @references
 *  - External Software: Firebase JS SDK v10.12.2 Auth (https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js).
 *  - AI Assistance (Claude Sonnet / Gemini): Modular Firebase Auth wrapper, GoogleAuthProvider popup login, and error formatting.
 *  - By Me: Configured Firebase Auth providers in Firebase Console and tested Email, Google, and Guest sign-in.
 */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  signOut,
  updateProfile,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { AuthService } from './AuthService.js';

export class FirebaseAuthService extends AuthService {
  #auth;

  constructor(firebaseConfig) {
    super();
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    this.#auth = getAuth(app);
  }

  get currentUser() {
    const user = this.#auth.currentUser;
    if (!user) return null;
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || user.email?.split('@')[0] || 'Player',
    };
  }

  #formatError(err) {
    if (!err) return 'Authentication error';
    const code = err.code || '';
    if (code === 'auth/configuration-not-found') {
      return 'Email/Password sign-in is not enabled in Firebase Console. Go to Console → Authentication → Sign-in method and enable "Email/Password".';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password. If you are new, click Register above to create an account.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'This email is already registered. Switch to the Login tab.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 8 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google sign-in popup was closed before completing.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Google sign-in is not enabled in Firebase Console → Authentication → Sign-in method.';
    }
    return err.message?.replace(/^Firebase:\s*/, '') || 'Authentication failed.';
  }

  async register(email, password, displayName) {
    try {
      const cred = await createUserWithEmailAndPassword(this.#auth, email, password);
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
      return {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: displayName || cred.user.email?.split('@')[0] || 'Player',
      };
    } catch (err) {
      throw new Error(this.#formatError(err));
    }
  }

  async login(email, password) {
    try {
      const cred = await signInWithEmailAndPassword(this.#auth, email, password);
      return {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'Player',
      };
    } catch (err) {
      throw new Error(this.#formatError(err));
    }
  }

  async loginWithGoogle() {
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(this.#auth, provider);
      return {
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'Player',
      };
    } catch (err) {
      throw new Error(this.#formatError(err));
    }
  }

  async loginAnonymous() {
    try {
      const cred = await signInAnonymously(this.#auth);
      return {
        uid: cred.user.uid,
        email: null,
        displayName: 'Guest Mermaid',
        isGuest: true,
      };
    } catch (err) {
      console.warn('[FirebaseAuthService] Anonymous sign-in not enabled:', err);
      return null;
    }
  }

  async logout() {
    await signOut(this.#auth);
  }

  onAuthChange(callback) {
    return onAuthStateChanged(this.#auth, (user) => {
      if (user) {
        callback({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email?.split('@')[0] || 'Player',
        });
      } else {
        callback(null);
      }
    });
  }
}
