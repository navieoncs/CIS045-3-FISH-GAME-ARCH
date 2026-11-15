/**
 * HybridRoomService.js
 * Purpose: Unified multiplayer synchronization supporting:
 *          1. Local dev server HTTP relay (instant multi-browser/Incognito sync)
 *          2. Local BroadcastChannel (instant zero-latency multi-tab on same browser)
 *          3. localStorage event fallback
 *          4. Firebase Realtime Database (for cloud deployments)
 * Themes: Interoperability (Multiple transport protocols), Software design principles (Adapter / Hybrid pattern).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { RoomService } from './RoomService.js';
import { CONFIG } from '../config.js';
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase,
  ref,
  set,
  onValue,
  onDisconnect,
  remove
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export class HybridRoomService extends RoomService {
  #channels = new Map();
  #firebaseDb = null;
  #firebaseAvailable = false;
  #isPublishingHttp = false;
  #pendingHttpState = null;

  async #flushHttpPublish() {
    if (this.#isPublishingHttp || !this.#pendingHttpState) return;
    this.#isPublishingHttp = true;
    const payload = this.#pendingHttpState;
    this.#pendingHttpState = null;
    try {
      await fetch('/api/room/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (_) {
    } finally {
      this.#isPublishingHttp = false;
      if (this.#pendingHttpState) {
        this.#flushHttpPublish();
      }
    }
  }

  constructor(firebaseConfig = null) {
    super();
    if (firebaseConfig && firebaseConfig.apiKey) {
      try {
        const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
        const dbUrl = firebaseConfig.databaseURL || `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;
        this.#firebaseDb = getDatabase(app, dbUrl);
        this.#firebaseAvailable = true;
      } catch (e) {
        console.warn('[HybridRoomService] Firebase Realtime DB unavailable, using local relay transport:', e.message);
      }
    }
  }

  #getChannel(roomId) {
    if (!this.#channels.has(roomId)) {
      const channel = new BroadcastChannel(`mermaid_arena_room_${roomId}`);
      this.#channels.set(roomId, channel);
    }
    return this.#channels.get(roomId);
  }

  async createRoom(roomId, hostData) {
    return this.joinRoom(roomId, hostData);
  }

  async joinRoom(roomId, playerData) {
    // 1. Post to local server HTTP relay (works across different browsers & Incognito)
    try {
      fetch('/api/room/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, uid: playerData.uid, data: playerData })
      }).catch(() => {});
    } catch (_) {}

    // 2. Broadcast locally for instant multi-tab communication
    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'player:joined', roomId, uid: playerData.uid, data: playerData });

    // 3. localStorage fallback for multi-window sync with isolated per-user keys
    try {
      localStorage.setItem(`mermaid_sync_${roomId}_${playerData.uid}`, JSON.stringify({
        type: 'player:joined',
        roomId,
        uid: playerData.uid,
        data: playerData,
        time: Date.now(),
      }));
    } catch (_) {}

    // 4. Also register in Firebase Realtime DB if available
    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playerRef = ref(this.#firebaseDb, `rooms/${roomId}/players/${playerData.uid}`);
        await set(playerRef, {
          name: playerData.name || 'Fighter',
          x: playerData.x || 1000,
          y: playerData.y || 1000,
          facing: playerData.facing || 0,
          health: playerData.health || 100,
          maxHealth: playerData.maxHealth || 100,
          power: playerData.power || 1,
          isAttacking: false,
          lastSeen: Date.now(),
        });
        try { onDisconnect(playerRef).remove(); } catch (_) {}
      } catch (err) {
        // non-blocking
      }
    }
    return roomId;
  }

  async publishState(roomId, uid, state) {
    if (!roomId || !uid) return;

    // 1. Post to local server HTTP relay with zero-queue coalescing (prevents socket congestion)
    this.#pendingHttpState = { roomId, uid, data: state };
    this.#flushHttpPublish();

    // 2. Local BroadcastChannel (immediate zero-latency event dispatch)
    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'state', roomId, uid, data: state });

    // 3. localStorage fallback
    try {
      localStorage.setItem(`mermaid_sync_${roomId}_${uid}`, JSON.stringify({
        type: 'state',
        roomId,
        uid,
        data: state,
        time: Date.now(),
      }));
    } catch (_) {}

    // 4. Firebase
    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playerRef = ref(this.#firebaseDb, `rooms/${roomId}/players/${uid}`);
        set(playerRef, { ...state, lastSeen: Date.now() });
      } catch (_) {}
    }
  }

  /**
   * Listen for other players' state updates and join announcements in a room.
   */
  onRemoteState(roomId, myUid, callback) {
    const unsubs = [];

    // 1. Local HTTP relay poll at 60Hz (~16.67ms) with non-overlapping flight guard
    let isPolling = false;
    const pollInterval = Math.round(CONFIG.NETWORK_SYNC_INTERVAL_MS || (1000 / 60)); // ~16ms (60Hz)
    const pollTimer = setInterval(async () => {
      if (isPolling) return;
      isPolling = true;
      try {
        const res = await fetch(`/api/room/${encodeURIComponent(roomId)}?uid=${encodeURIComponent(myUid)}`);
        if (res.ok) {
          const json = await res.json();
          if (json.players) {
            for (const [remoteUid, pData] of Object.entries(json.players)) {
              if (remoteUid !== myUid) {
                callback(remoteUid, pData);
              }
            }
          }
        }
      } catch (_) {
      } finally {
        isPolling = false;
      }
    }, pollInterval);
    unsubs.push(() => clearInterval(pollTimer));

    // 2. Check existing cached state in localStorage for instant presence
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`mermaid_sync_${roomId}_`)) {
          const val = JSON.parse(localStorage.getItem(key));
          if (val && val.uid !== myUid && Date.now() - val.time < 5000) {
            callback(val.uid, val.data);
          }
        }
      }
    } catch (_) {}

    // 3. BroadcastChannel listener (zero latency for same browser)
    const ch = this.#getChannel(roomId);
    const localHandler = (e) => {
      const msg = e.data;
      if (msg && msg.roomId === roomId && msg.uid !== myUid) {
        if (msg.type === 'state' || msg.type === 'player:joined') {
          callback(msg.uid, msg.data);
        }
      }
    };
    ch.addEventListener('message', localHandler);
    unsubs.push(() => ch.removeEventListener('message', localHandler));

    // 4. Storage event listener (multi-window same profile)
    const storageHandler = (e) => {
      if (e.key && e.key.startsWith(`mermaid_sync_${roomId}_`) && e.newValue) {
        try {
          const msg = JSON.parse(e.newValue);
          if (msg && msg.roomId === roomId && msg.uid !== myUid) {
            callback(msg.uid, msg.data);
          }
        } catch (_) {}
      }
    };
    window.addEventListener('storage', storageHandler);
    unsubs.push(() => window.removeEventListener('storage', storageHandler));

    // 5. Firebase listener
    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playersRef = ref(this.#firebaseDb, `rooms/${roomId}/players`);
        const fbUnsub = onValue(playersRef, (snapshot) => {
          if (!snapshot.exists()) return;
          const all = snapshot.val();
          for (const [uid, pData] of Object.entries(all)) {
            if (uid !== myUid) {
              callback(uid, pData);
            }
          }
        }, () => {});
        unsubs.push(() => fbUnsub());
      } catch (_) {}
    }

    return () => unsubs.forEach(fn => fn());
  }

  /**
   * Listen specifically for when a friend joins the room (for auto-launching host into the game).
   */
  onFriendJoined(roomId, myUid, callback) {
    const unsubs = [];
    let triggered = false;
    const onceCallback = (uid, data) => {
      if (triggered) return;
      triggered = true;
      unsubs.forEach(fn => fn());
      callback(uid, data);
    };

    // 1. Poll local dev server relay every 250ms for instant cross-browser / Incognito detection!
    const pollRelay = async () => {
      if (triggered) return;
      try {
        const res = await fetch(`/api/room/${encodeURIComponent(roomId)}?uid=${encodeURIComponent(myUid)}`);
        if (res.ok) {
          const json = await res.json();
          if (json.players) {
            for (const [remoteUid, pData] of Object.entries(json.players)) {
              if (remoteUid !== myUid) {
                onceCallback(remoteUid, pData);
                break;
              }
            }
          }
        }
      } catch (_) {}
    };
    const pollTimer = setInterval(pollRelay, 250);
    unsubs.push(() => clearInterval(pollTimer));
    pollRelay();

    // 2. Check if friend already announced join in localStorage
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`mermaid_sync_${roomId}_`)) {
          const val = JSON.parse(localStorage.getItem(key));
          if (val && val.uid !== myUid && Date.now() - val.time < 15000) {
            onceCallback(val.uid, val.data || val);
            break;
          }
        }
      }
    } catch (_) {}

    // 3. BroadcastChannel
    const ch = this.#getChannel(roomId);
    const localHandler = (e) => {
      const msg = e.data;
      if (msg && msg.roomId === roomId && msg.uid !== myUid) {
        onceCallback(msg.uid, msg.data || msg);
      }
    };
    ch.addEventListener('message', localHandler);
    unsubs.push(() => ch.removeEventListener('message', localHandler));

    // 4. Storage event listener (multi-window)
    const storageHandler = (e) => {
      if (e.key && e.key.startsWith(`mermaid_sync_${roomId}_`) && e.newValue) {
        try {
          const msg = JSON.parse(e.newValue);
          if (msg && msg.roomId === roomId && msg.uid !== myUid) {
            onceCallback(msg.uid, msg.data || msg);
          }
        } catch (_) {}
      }
    };
    window.addEventListener('storage', storageHandler);
    unsubs.push(() => window.removeEventListener('storage', storageHandler));

    // 5. Firebase
    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playersRef = ref(this.#firebaseDb, `rooms/${roomId}/players`);
        const fbUnsub = onValue(playersRef, (snapshot) => {
          if (!snapshot.exists()) return;
          const all = snapshot.val();
          for (const [uid, pData] of Object.entries(all)) {
            if (uid !== myUid) {
              onceCallback(uid, pData);
            }
          }
        }, () => {});
        unsubs.push(() => fbUnsub());
      } catch (_) {}
    }

    return () => unsubs.forEach(fn => fn());
  }

  async leaveRoom(roomId, uid) {
    try {
      fetch('/api/room/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, uid })
      }).catch(() => {});
    } catch (_) {}

    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'leave', roomId, uid });

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playerRef = ref(this.#firebaseDb, `rooms/${roomId}/players/${uid}`);
        await remove(playerRef);
      } catch (_) {}
    }
  }
}
