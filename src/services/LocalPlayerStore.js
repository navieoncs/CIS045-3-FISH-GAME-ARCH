/**
 * LocalPlayerStore.js
 * Purpose: localStorage-backed mock of PlayerStore — persists profiles and scores without Firebase.
 * Themes: Virtual identity (high scores tied to user uid), Design principles (drop-in replacement).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { PlayerStore } from './PlayerStore.js';

const PROFILES_KEY = 'mermaid_arena_profiles';

export class LocalPlayerStore extends PlayerStore {
  // ── helpers ──────────────────────────────────────────────────────────────

  #getProfiles() {
    return JSON.parse(localStorage.getItem(PROFILES_KEY) || '{}');
  }

  #saveProfiles(profiles) {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  }

  // ── PlayerStore interface ─────────────────────────────────────────────────

  /**
   * Returns the existing profile for uid, or creates and saves a default one.
   * @param {string} uid
   * @returns {Promise<Object>}
   */
  async loadProfile(uid) {
    const profiles = this.#getProfiles();
    if (!profiles[uid]) {
      profiles[uid] = {
        uid,
        displayName: uid,
        highScore: 0,
        gamesPlayed: 0,
        bestPower: 1,
        createdAt: new Date().toISOString(),
      };
      this.#saveProfiles(profiles);
    }
    return { ...profiles[uid] };
  }

  /**
   * Updates the profile for uid: increments gamesPlayed, updates highScore and bestPower if improved.
   * @param {string} uid
   * @param {number} score
   * @param {number} power
   */
  async saveScore(uid, score, power) {
    const profiles = this.#getProfiles();
    const profile = profiles[uid] ?? {
      uid,
      displayName: uid,
      highScore: 0,
      gamesPlayed: 0,
      bestPower: 1,
      createdAt: new Date().toISOString(),
    };
    profile.gamesPlayed += 1;
    if (score > profile.highScore) profile.highScore = score;
    if (power > profile.bestPower) profile.bestPower = power;
    profiles[uid] = profile;
    this.#saveProfiles(profiles);
  }

  /**
   * Returns up to `limit` profiles sorted by highScore descending.
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async topScores(limit = 10) {
    const profiles = this.#getProfiles();
    return Object.values(profiles)
      .sort((a, b) => b.highScore - a.highScore)
      .slice(0, limit);
  }
}
