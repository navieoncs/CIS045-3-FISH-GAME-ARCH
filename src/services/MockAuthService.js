/**
 * @fileoverview Offline localStorage mock authentication service implementing AuthService.
 * @references
 *  - AI Assistance (Claude Sonnet): localStorage-backed mock auth for offline development.
 *  - By Me: Added mock Google login support and reviewed offline fallback behavior.
 */
import { AuthService } from './AuthService.js';

const USERS_KEY   = 'mermaid_arena_users';
const CURRENT_KEY = 'mermaid_arena_current_user';

export class MockAuthService extends AuthService {
  #listeners = [];

  #getUsers() {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '{}');
  }

  #saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  #setCurrentUser(user) {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(user));
    this.#listeners.forEach(cb => cb(user));
  }

  get currentUser() {
    return JSON.parse(localStorage.getItem(CURRENT_KEY)) || null;
  }

  async register(email, password, displayName) {
    const users = this.#getUsers();
    if (users[email]) throw new Error('Email already registered');
    const user = {
      uid: `mock-${Date.now()}`,
      email,
      displayName,
      password,
    };
    users[email] = user;
    this.#saveUsers(users);
    const publicUser = { uid: user.uid, email, displayName };
    this.#setCurrentUser(publicUser);
    return publicUser;
  }

  async login(email, password) {
    const users = this.#getUsers();
    const user = users[email];
    if (!user || user.password !== password) throw new Error('Invalid credentials');
    const publicUser = { uid: user.uid, email: user.email, displayName: user.displayName };
    this.#setCurrentUser(publicUser);
    return publicUser;
  }

  async loginWithGoogle() {
    const publicUser = {
      uid: 'mock-google-player',
      email: 'google.player@example.com',
      displayName: 'Google Mermaid',
    };
    this.#setCurrentUser(publicUser);
    return publicUser;
  }

  async logout() {
    this.#setCurrentUser(null);
  }

  onAuthChange(callback) {
    this.#listeners.push(callback);
    callback(this.currentUser);
    return () => {
      this.#listeners = this.#listeners.filter(cb => cb !== callback);
    };
  }
}
