/**
 * @fileoverview Multi-transport room synchronization (HTTP relay, BroadcastChannel, localStorage, Firebase RTDB).
 * @references
 *  - External Software: Firebase JS SDK v10.12.2 Realtime Database (https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js).
 *  - AI Assistance (Claude Sonnet / Gemini): Multi-transport relay, single-flight Firebase publish queue, and periodic RTDB snapshot resync.
 *  - By Me: Configured asia-southeast1 RTDB instance, database.rules.json, and tested multi-player invite-link synchronization.
 */
import { RoomService } from './RoomService.js';
import { CONFIG } from '../config.js';
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  onDisconnect,
  remove
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export class HybridRoomService extends RoomService {
  #channels = new Map();
  #firebaseDb = null;
  #firebaseAvailable = false;
  #httpRelayAvailable = true;
  #isPublishingHttp = false;
  #pendingHttpState = null;
  #isPublishingFirebase = false;
  #pendingFirebaseState = null;
  #loggedRtdbWriteError = false;
  #lastLocalStorageWriteAt = 0;

  #safeUid(uid) {
    return String(uid || 'guest').replace(/[.#$\[\]\/]/g, '_');
  }

  #safeRoomId(roomId) {
    return String(roomId || 'default').trim().replace(/[.#$\[\]\/]/g, '_');
  }

  async #flushHttpPublish() {
    if (!this.#httpRelayAvailable || this.#isPublishingHttp || !this.#pendingHttpState) return;
    this.#isPublishingHttp = true;
    const payload = this.#pendingHttpState;
    this.#pendingHttpState = null;
    try {
      const res = await fetch('/api/room/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.status === 404 || res.status === 405) {
        this.#httpRelayAvailable = false;
      }
    } catch (_) {
    } finally {
      this.#isPublishingHttp = false;
      if (this.#httpRelayAvailable && this.#pendingHttpState) {
        this.#flushHttpPublish();
      }
    }
  }

  async #flushFirebasePublish() {
    if (!this.#firebaseAvailable || !this.#firebaseDb || this.#isPublishingFirebase || !this.#pendingFirebaseState) {
      return;
    }
    this.#isPublishingFirebase = true;
    const { roomId, uid, state } = this.#pendingFirebaseState;
    this.#pendingFirebaseState = null;
    try {
      const safeRoom = this.#safeRoomId(roomId);
      const safeUid = this.#safeUid(uid);
      const playerRef = ref(this.#firebaseDb, `rooms/${safeRoom}/players/${safeUid}`);
      await set(playerRef, { ...state, lastSeen: Date.now() });
    } catch (err) {
      if (!this.#loggedRtdbWriteError) {
        this.#loggedRtdbWriteError = true;
        console.warn('[HybridRoomService/RTDB] publishState failed:', err?.code || err?.message);
      }
    } finally {
      this.#isPublishingFirebase = false;
      if (this.#pendingFirebaseState) {
        this.#flushFirebasePublish();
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
    if (typeof BroadcastChannel === 'undefined') return null;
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
    if (this.#httpRelayAvailable) {
      try {
        fetch('/api/room/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, uid: playerData.uid, data: playerData })
        }).then((res) => {
          if (res.status === 404 || res.status === 405) {
            this.#httpRelayAvailable = false;
          }
        }).catch(() => {});
      } catch (_) {}
    }

    const ch = this.#getChannel(roomId);
    ch?.postMessage({ type: 'player:joined', roomId, uid: playerData.uid, data: playerData });

    try {
      localStorage.setItem(`mermaid_sync_${roomId}_${playerData.uid}`, JSON.stringify({
        type: 'player:joined',
        roomId,
        uid: playerData.uid,
        data: playerData,
        time: Date.now(),
      }));
    } catch (_) {}

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const safeRoom = this.#safeRoomId(roomId);
        const safeUid = this.#safeUid(playerData.uid);
        const playerRef = ref(this.#firebaseDb, `rooms/${safeRoom}/players/${safeUid}`);
        await set(playerRef, {
          name: playerData.name || 'Fighter',
          x: playerData.x || 1000,
          y: playerData.y || 1000,
          facing: playerData.facing || 0,
          health: playerData.health || 100,
          maxHealth: playerData.maxHealth || 100,
          power: playerData.power || 1,
          skinIndex: playerData.skinIndex ?? (playerData.isHost ? 0 : 1),
          isAttacking: false,
          lastSeen: Date.now(),
        });
        try { onDisconnect(playerRef).remove(); } catch (_) {}
      } catch (err) {
        console.warn('[HybridRoomService/RTDB] joinRoom failed:', err?.code || err?.message);
      }
    }
    return roomId;
  }

  async publishState(roomId, uid, state) {
    if (!roomId || !uid) return;

    if (this.#httpRelayAvailable) {
      this.#pendingHttpState = { roomId, uid, data: state };
      this.#flushHttpPublish();
    }

    const ch = this.#getChannel(roomId);
    ch?.postMessage({ type: 'state', roomId, uid, data: state });

    const now = Date.now();
    if (now - this.#lastLocalStorageWriteAt >= 250) {
      this.#lastLocalStorageWriteAt = now;
      try {
        localStorage.setItem(`mermaid_sync_${roomId}_${uid}`, JSON.stringify({
          type: 'state',
          roomId,
          uid,
          data: state,
          time: now,
        }));
      } catch (_) {}
    }

    if (this.#firebaseAvailable && this.#firebaseDb) {
      this.#pendingFirebaseState = { roomId, uid, state };
      this.#flushFirebasePublish();
    }
  }

  onRemoteState(roomId, myUid, callback) {
    const unsubs = [];
    const mySafeUid = this.#safeUid(myUid);

    let isPolling = false;
    const pollInterval = Math.round(CONFIG.NETWORK_SYNC_INTERVAL_MS || (1000 / 60));
    const pollTimer = setInterval(async () => {
      if (!this.#httpRelayAvailable || isPolling) return;
      isPolling = true;
      try {
        const res = await fetch(`/api/room/${encodeURIComponent(roomId)}?uid=${encodeURIComponent(myUid)}`);
        if (res.status === 404 || res.status === 405) {
          this.#httpRelayAvailable = false;
          clearInterval(pollTimer);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (json.players) {
            for (const [remoteUid, pData] of Object.entries(json.players)) {
              const safeRemote = this.#safeUid(remoteUid);
              if (safeRemote !== mySafeUid) {
                callback(safeRemote, pData);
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

    const ch = this.#getChannel(roomId);
    if (ch) {
      const localHandler = (e) => {
        const msg = e.data;
        if (msg && msg.roomId === roomId && this.#safeUid(msg.uid) !== mySafeUid) {
          const safeRemote = this.#safeUid(msg.uid);
          if (msg.type === 'state' || msg.type === 'player:joined') {
            callback(safeRemote, msg.data);
          } else if (msg.type === 'leave') {
            callback(safeRemote, { _removed: true });
          }
        }
      };
      ch.addEventListener('message', localHandler);
      unsubs.push(() => ch.removeEventListener('message', localHandler));
    }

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

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const safeRoom = this.#safeRoomId(roomId);
        const playersRef = ref(this.#firebaseDb, `rooms/${safeRoom}/players`);
        const knownFirebaseUids = new Set();
        const syncSnapshot = (snapshot) => {
          const all = snapshot.exists() ? snapshot.val() : {};
          const currentUids = new Set();
          for (const [uid, pData] of Object.entries(all)) {
            if (uid !== mySafeUid) {
              currentUids.add(uid);
              knownFirebaseUids.add(uid);
              callback(uid, pData);
            }
          }
          for (const prevUid of knownFirebaseUids) {
            if (!currentUids.has(prevUid)) {
              knownFirebaseUids.delete(prevUid);
              callback(prevUid, { _removed: true });
            }
          }
        };
        const fbUnsub = onValue(playersRef, syncSnapshot, (err) => {
          console.warn('[HybridRoomService/RTDB] onRemoteState error:', err?.code || err?.message);
        });
        unsubs.push(() => fbUnsub());

        // Periodic snapshot resync every 3s in case an initial onValue event was missed
        const resyncTimer = setInterval(() => {
          get(playersRef).then(syncSnapshot).catch(() => {});
        }, 3000);
        unsubs.push(() => clearInterval(resyncTimer));
      } catch (_) {}
    }

    return () => unsubs.forEach(fn => fn());
  }

  onFriendJoined(roomId, myUid, callback) {
    const unsubs = [];
    const mySafeUid = this.#safeUid(myUid);
    let triggered = false;
    const onceCallback = (uid, data) => {
      if (triggered) return;
      triggered = true;
      unsubs.forEach(fn => fn());
      callback(uid, data);
    };

    const pollRelay = async () => {
      if (triggered || !this.#httpRelayAvailable) return;
      try {
        const res = await fetch(`/api/room/${encodeURIComponent(roomId)}?uid=${encodeURIComponent(myUid)}`);
        if (res.status === 404 || res.status === 405) {
          this.#httpRelayAvailable = false;
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (json.players) {
            for (const [remoteUid, pData] of Object.entries(json.players)) {
              if (remoteUid !== myUid && this.#safeUid(remoteUid) !== mySafeUid) {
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

    const ch = this.#getChannel(roomId);
    if (ch) {
      const localHandler = (e) => {
        const msg = e.data;
        if (msg && msg.roomId === roomId && msg.uid !== myUid) {
          onceCallback(msg.uid, msg.data || msg);
        }
      };
      ch.addEventListener('message', localHandler);
      unsubs.push(() => ch.removeEventListener('message', localHandler));
    }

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

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const safeRoom = this.#safeRoomId(roomId);
        const playersRef = ref(this.#firebaseDb, `rooms/${safeRoom}/players`);
        const fbUnsub = onValue(playersRef, (snapshot) => {
          if (!snapshot.exists()) return;
          const all = snapshot.val();
          for (const [uid, pData] of Object.entries(all)) {
            if (uid !== mySafeUid) {
              onceCallback(uid, pData);
            }
          }
        }, (err) => {
          console.warn('[HybridRoomService/RTDB] onFriendJoined error:', err?.code || err?.message);
        });
        unsubs.push(() => fbUnsub());
      } catch (_) {}
    }

    return () => unsubs.forEach(fn => fn());
  }

  async leaveRoom(roomId, uid) {
    if (this.#httpRelayAvailable) {
      try {
        fetch('/api/room/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, uid })
        }).catch(() => {});
      } catch (_) {}
    }

    const ch = this.#getChannel(roomId);
    ch?.postMessage({ type: 'leave', roomId, uid });
    try { localStorage.removeItem(`mermaid_sync_${roomId}_${uid}`); } catch (_) {}

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const safeRoom = this.#safeRoomId(roomId);
        const safeUid = this.#safeUid(uid);
        const playerRef = ref(this.#firebaseDb, `rooms/${safeRoom}/players/${safeUid}`);
        await remove(playerRef);
      } catch (_) {}
    }
  }
}
