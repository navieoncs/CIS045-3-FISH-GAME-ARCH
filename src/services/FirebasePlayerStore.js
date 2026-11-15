/**
 * FirebasePlayerStore.js
 * Purpose: Production profile & high score persistence via Firebase Cloud Firestore.
 * Themes: Virtual identity (scores bound to auth.uid in Firestore security rules), Interoperability.
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  query as fsQuery,
  orderBy,
  limit as fsLimit,
  getDocs
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { PlayerStore } from './PlayerStore.js';

export class FirebasePlayerStore extends PlayerStore {
  #firestore;

  constructor(firebaseConfig) {
    super();
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    try {
      this.#firestore = getFirestore(app);
    } catch (e) {
      console.warn('[FirebasePlayerStore] Could not init Firestore:', e);
      this.#firestore = null;
    }
  }

  /**
   * Loads player profile from Cloud Firestore (collection: 'players', doc: uid).
   * @param {string} uid
   * @returns {Promise<Object>}
   */
  async loadProfile(uid) {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');

    // 1. Primary: Cloud Firestore
    try {
      if (this.#firestore) {
        const userRef = doc(this.#firestore, 'players', cleanUid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const profile = snap.data();
          localStorage.setItem(`fs_profile_${cleanUid}`, JSON.stringify(profile));
          return profile;
        }
      }
    } catch (err) {
      console.warn('[FirebasePlayerStore/Firestore] loadProfile error:', err);
    }

    // 2. Server API fallback
    try {
      if (typeof fetch === 'function') {
        const resp = await fetch(`/api/players/${encodeURIComponent(cleanUid)}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && json.profile) {
            localStorage.setItem(`fs_profile_${cleanUid}`, JSON.stringify(json.profile));
            return json.profile;
          }
        }
      }
    } catch {}

    // 3. Fallback to localStorage cache
    const cacheKey = `fs_profile_${cleanUid}`;
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (cached) return cached;

    const def = {
      uid: cleanUid,
      displayName: cleanUid,
      highScore: 0,
      gamesPlayed: 0,
      bestPower: 1,
      createdAt: new Date().toISOString(),
    };
    try { localStorage.setItem(cacheKey, JSON.stringify(def)); } catch {}
    return def;
  }

  /**
   * Initializes or updates player profile in Cloud Firestore.
   * @param {string} uid
   * @param {string} displayName
   * @param {string} [email]
   */
  async initProfile(uid, displayName, email = '') {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');
    const profile = {
      uid: cleanUid,
      displayName: displayName || cleanUid,
      email: email || '',
      highScore: 0,
      gamesPlayed: 0,
      bestPower: 1,
      createdAt: new Date().toISOString(),
      lastPlayed: new Date().toISOString(),
    };

    // 1. Primary: Cloud Firestore
    try {
      if (this.#firestore) {
        const userRef = doc(this.#firestore, 'players', cleanUid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          // If already exists, update display name and email if available
          const updates = {};
          if (displayName) updates.displayName = displayName;
          if (email) updates.email = email;
          updates.lastPlayed = new Date().toISOString();
          await setDoc(userRef, updates, { merge: true });
        } else {
          // New document in Firestore 'players' collection
          await setDoc(userRef, profile, { merge: true });
        }
        console.log(`[Firestore] Profile registered in 'players' collection for: ${displayName} (${cleanUid})`);
      }
    } catch (err) {
      console.warn('[FirebasePlayerStore/Firestore] initProfile error:', err);
    }

    // 2. Also sync to Server REST API
    try {
      if (typeof fetch === 'function') {
        await fetch('/api/players/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: cleanUid, displayName, email }),
        });
      }
    } catch {}

    localStorage.setItem(`fs_profile_${cleanUid}`, JSON.stringify(profile));
    return profile;
  }

  /**
   * Updates player profile with new game score and power directly in Cloud Firestore.
   * @param {string} uid
   * @param {number} score
   * @param {number} power
   * @param {string} [displayName]
   */
  async saveScore(uid, score, power, displayName = null) {
    const cleanUid = String(uid).replace(/[.#$\[\]]/g, '_');
    const numScore = parseInt(score, 10) || 0;
    const numPower = parseInt(power, 10) || 1;

    let updated = null;

    // 1. Primary: Cloud Firestore
    try {
      if (this.#firestore) {
        const userRef = doc(this.#firestore, 'players', cleanUid);
        const snap = await getDoc(userRef);
        const existing = snap.exists() ? snap.data() : {};

        const newHighScore = Math.max(existing.highScore || 0, numScore);
        const newBestPower = Math.max(existing.bestPower || 1, numPower);
        const newGames = (existing.gamesPlayed || 0) + 1;
        const finalName = displayName || existing.displayName || cleanUid;

        updated = {
          uid: cleanUid,
          displayName: finalName,
          highScore: newHighScore,
          bestPower: newBestPower,
          gamesPlayed: newGames,
          lastPlayed: new Date().toISOString(),
        };
        if (existing.email) updated.email = existing.email;
        if (!existing.createdAt) updated.createdAt = new Date().toISOString();

        await setDoc(userRef, updated, { merge: true });
        console.log(`[Firestore] High Score saved to Cloud Firestore for "${finalName}": ${newHighScore} pts`);
      }
    } catch (err) {
      console.warn('[FirebasePlayerStore/Firestore] saveScore error:', err);
    }

    // 2. Also sync with server REST API
    try {
      if (typeof fetch === 'function') {
        const resp = await fetch('/api/players/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: cleanUid, displayName, score: numScore, power: numPower }),
        });
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && json.profile && !updated) {
            updated = json.profile;
          }
        }
      }
    } catch {}

    // 3. Fallback cache
    if (!updated) {
      const cached = JSON.parse(localStorage.getItem(`fs_profile_${cleanUid}`) || '{}');
      updated = {
        uid: cleanUid,
        displayName: displayName || cached.displayName || cleanUid,
        highScore: Math.max(cached.highScore || 0, numScore),
        bestPower: Math.max(cached.bestPower || 1, numPower),
        gamesPlayed: (cached.gamesPlayed || 0) + 1,
        lastPlayed: new Date().toISOString(),
      };
    }

    localStorage.setItem(`fs_profile_${cleanUid}`, JSON.stringify(updated));
    return updated;
  }

  /**
   * Fetches top scores directly from Cloud Firestore ordered by highScore descending.
   * @param {number} limitCount
   * @returns {Promise<Array>}
   */
  async topScores(limitCount = 10) {
    // 1. Primary: Cloud Firestore
    try {
      if (this.#firestore) {
        const playersCol = collection(this.#firestore, 'players');
        const q = fsQuery(playersCol, orderBy('highScore', 'desc'), fsLimit(limitCount));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const list = [];
          snap.forEach(d => {
            const data = d.data();
            list.push({
              uid: data.uid || d.id,
              displayName: data.displayName || data.uid || d.id,
              highScore: data.highScore || 0,
              bestPower: data.bestPower || 1,
              gamesPlayed: data.gamesPlayed || 0,
              lastPlayed: data.lastPlayed || '',
            });
          });
          if (list.length > 0) {
            console.log(`[Firestore] Retrieved ${list.length} leaderboard records from Cloud Firestore`);
            return list;
          }
        }
      }
    } catch (err) {
      console.warn('[FirebasePlayerStore/Firestore] topScores error:', err);
    }

    // 2. Server API fallback
    try {
      if (typeof fetch === 'function') {
        const resp = await fetch(`/api/leaderboard?limit=${limitCount}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json.success && Array.isArray(json.leaderboard) && json.leaderboard.length > 0) {
            return json.leaderboard;
          }
        }
      }
    } catch {}

    // 3. Local fallback
    try {
      const local = JSON.parse(localStorage.getItem('mermaid_arena_profiles') || '{}');
      return Object.values(local).sort((a, b) => (b.highScore || 0) - (a.highScore || 0)).slice(0, limitCount);
    } catch {
      return [];
    }
  }
}
