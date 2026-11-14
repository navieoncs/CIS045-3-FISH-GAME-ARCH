/**
 * FirebasePlayerStore.js
 * Purpose: Production profile & high score persistence via Firebase Realtime Database.
 * Themes: Virtual identity (scores bound to auth.uid in database security rules), Interoperability.
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  query,
  orderByChild,
  limitToLast
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { PlayerStore } from './PlayerStore.js';

export class FirebasePlayerStore extends PlayerStore {
  #db;

  constructor(firebaseConfig) {
    super();
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    const dbUrl = firebaseConfig.databaseURL || `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;
    this.#db = getDatabase(app, dbUrl);
  }

  /**
   * Loads player profile from players/{uid}. If not found, initializes default.
   * @param {string} uid
   * @returns {Promise<Object>}
   */
  async loadProfile(uid) {
    try {
      const playerRef = ref(this.#db, `players/${uid}`);
      const snapshot = await get(playerRef);

      if (snapshot.exists()) {
        return snapshot.val();
      }

      // Default profile
      const newProfile = {
        uid,
        displayName: uid,
        highScore: 0,
        gamesPlayed: 0,
        bestPower: 1,
        createdAt: new Date().toISOString(),
      };
      await set(playerRef, newProfile);
      return newProfile;
    } catch (err) {
      console.warn('[FirebasePlayerStore] Failed to load from Realtime DB, using local fallback:', err);
      const cacheKey = `fb_profile_${uid}`;
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached) return cached;
      const def = {
        uid,
        displayName: uid,
        highScore: 0,
        gamesPlayed: 0,
        bestPower: 1,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(cacheKey, JSON.stringify(def));
      return def;
    }
  }

  /**
   * Updates player profile with new game score and power.
   * @param {string} uid
   * @param {number} score
   * @param {number} power
   */
  async saveScore(uid, score, power) {
    try {
      const current = await this.loadProfile(uid);
      const updates = {
        gamesPlayed: (current.gamesPlayed || 0) + 1,
        highScore: Math.max(current.highScore || 0, score),
        bestPower: Math.max(current.bestPower || 1, power),
        lastPlayed: new Date().toISOString(),
      };

      const playerRef = ref(this.#db, `players/${uid}`);
      await update(playerRef, updates);
      return { ...current, ...updates };
    } catch (err) {
      console.warn('[FirebasePlayerStore] Failed to save to Realtime DB:', err);
      return null;
    }
  }

  /**
   * Fetches top scores from players ordered by highScore.
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async topScores(limit = 10) {
    try {
      const playersRef = query(
        ref(this.#db, 'players'),
        orderByChild('highScore'),
        limitToLast(limit)
      );
      const snapshot = await get(playersRef);
      if (!snapshot.exists()) return [];

      const list = [];
      snapshot.forEach((child) => {
        list.push(child.val());
      });
      return list.sort((a, b) => (b.highScore || 0) - (a.highScore || 0));
    } catch (err) {
      console.warn('[FirebasePlayerStore] Failed to fetch top scores from Realtime DB:', err);
      return [];
    }
  }
}

