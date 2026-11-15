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
   * Initializes or updates profile for uid.
   * @param {string} uid
   * @param {string} displayName
   * @param {string} [email]
   */
  async initProfile(uid, displayName, email = '') {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');
    try {
      if (typeof fetch === 'function') {
        await fetch('/api/players/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: cleanUid, displayName, email }),
        });
      }
    } catch {}

    const profiles = this.#getProfiles();
    const existing = profiles[cleanUid] || {
      uid: cleanUid,
      displayName: displayName || cleanUid,
      highScore: 0,
      gamesPlayed: 0,
      bestPower: 1,
      createdAt: new Date().toISOString(),
    };
    if (displayName) existing.displayName = displayName;
    profiles[cleanUid] = existing;
    this.#saveProfiles(profiles);
    return existing;
  }

  /**
   * Returns the existing profile for uid, or creates and saves a default one.
   * @param {string} uid
   * @returns {Promise<Object>}
   */
  async loadProfile(uid) {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');
    try {
      if (typeof fetch === 'function') {
        const resp = await fetch(`/api/players/${encodeURIComponent(cleanUid)}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && json.profile) return json.profile;
        }
      }
    } catch {}

    const profiles = this.#getProfiles();
    if (!profiles[cleanUid]) {
      profiles[cleanUid] = {
        uid: cleanUid,
        displayName: cleanUid,
        highScore: 0,
        gamesPlayed: 0,
        bestPower: 1,
        createdAt: new Date().toISOString(),
      };
      this.#saveProfiles(profiles);
    }
    return { ...profiles[cleanUid] };
  }

  /**
   * Updates the profile for uid: increments gamesPlayed, updates highScore and bestPower if improved.
   * @param {string} uid
   * @param {number} score
   * @param {number} power
   * @param {string} [displayName]
   */
  async saveScore(uid, score, power, displayName = null) {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');
    try {
      if (typeof fetch === 'function') {
        await fetch('/api/players/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: cleanUid, displayName, score, power }),
        });
      }
    } catch {}

    const profiles = this.#getProfiles();
    const profile = profiles[cleanUid] ?? {
      uid: cleanUid,
      displayName: displayName || cleanUid,
      highScore: 0,
      gamesPlayed: 0,
      bestPower: 1,
      createdAt: new Date().toISOString(),
    };
    if (displayName) profile.displayName = displayName;
    profile.gamesPlayed += 1;
    if (score > profile.highScore) profile.highScore = score;
    if (power > profile.bestPower) profile.bestPower = power;
    profiles[cleanUid] = profile;
    this.#saveProfiles(profiles);
    return profile;
  }

  /**
   * Returns up to `limit` profiles sorted by highScore descending.
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async topScores(limit = 10) {
    try {
      if (typeof fetch === 'function') {
        const resp = await fetch(`/api/leaderboard?limit=${limit}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && Array.isArray(json.leaderboard) && json.leaderboard.length > 0) {
            return json.leaderboard;
          }
        }
      }
    } catch {}

    const profiles = this.#getProfiles();
    return Object.values(profiles)
      .sort((a, b) => b.highScore - a.highScore)
      .slice(0, limit);
  }
}
