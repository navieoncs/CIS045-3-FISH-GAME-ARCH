/**
 * @fileoverview Firebase Authentication service (Email/Password + Anonymous sign-in + session observer).
 * @references
 *  - Firebase JS SDK v10.12.2 Auth (https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js)
 *  - Generated with AI assistance (Claude Sonnet / Gemini); reviewed by student (see AI_USAGE.md).
 */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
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
