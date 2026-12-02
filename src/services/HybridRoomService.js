/**
 * @fileoverview Multi-transport room synchronization (HTTP relay, BroadcastChannel, localStorage, Firebase RTDB).
 * @references
 *  - Firebase JS SDK v10.12.2 Realtime Database (https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js)
 *  - Generated with AI assistance (Claude Sonnet / Gemini); reviewed and tested by student (see AI_USAGE.md).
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

    try {
      fetch('/api/room/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, uid: playerData.uid, data: playerData })
      }).catch(() => {});
    } catch (_) {}

    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'player:joined', roomId, uid: playerData.uid, data: playerData });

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

      }
    }
    return roomId;
  }

  async publishState(roomId, uid, state) {
    if (!roomId || !uid) return;

    this.#pendingHttpState = { roomId, uid, data: state };
    this.#flushHttpPublish();

    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'state', roomId, uid, data: state });

    try {
      localStorage.setItem(`mermaid_sync_${roomId}_${uid}`, JSON.stringify({
        type: 'state',
        roomId,
        uid,
        data: state,
        time: Date.now(),
      }));
    } catch (_) {}

    if (this.#firebaseAvailable && this.#firebaseDb) {
      try {
        const playerRef = ref(this.#firebaseDb, `rooms/${roomId}/players/${uid}`);
        set(playerRef, { ...state, lastSeen: Date.now() });
      } catch (_) {}
    }
  }

  onRemoteState(roomId, myUid, callback) {
    const unsubs = [];

    let isPolling = false;
    const pollInterval = Math.round(CONFIG.NETWORK_SYNC_INTERVAL_MS || (1000 / 60));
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

  onFriendJoined(roomId, myUid, callback) {
    const unsubs = [];
    let triggered = false;
    const onceCallback = (uid, data) => {
      if (triggered) return;
      triggered = true;
      unsubs.forEach(fn => fn());
      callback(uid, data);
    };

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
    const localHandler = (e) => {
      const msg = e.data;
      if (msg && msg.roomId === roomId && msg.uid !== myUid) {
        onceCallback(msg.uid, msg.data || msg);
      }
    };
    ch.addEventListener('message', localHandler);
    unsubs.push(() => ch.removeEventListener('message', localHandler));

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
