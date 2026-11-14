/**
 * MockAuthService.js
 * Purpose: localStorage-backed mock of AuthService — no Firebase required during development.
 * Themes: Virtual identity (simulated user accounts), Design principles (drop-in replacement).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { AuthService } from './AuthService.js';

const USERS_KEY   = 'mermaid_arena_users';
const CURRENT_KEY = 'mermaid_arena_current_user';

export class MockAuthService extends AuthService {
  #listeners = [];

  // ── helpers ──────────────────────────────────────────────────────────────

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

  // ── AuthService interface ─────────────────────────────────────────────────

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
      password, // plaintext — mock only, never do this in production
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

  async logout() {
    this.#setCurrentUser(null);
  }

  /**
   * Registers a callback fired on every auth state change.
   * Immediately calls cb with the current user.
   * @returns {Function} unsubscribe
   */
  onAuthChange(callback) {
    this.#listeners.push(callback);
    callback(this.currentUser);
    return () => {
      this.#listeners = this.#listeners.filter(cb => cb !== callback);
    };
  }
}
