/**
 * @fileoverview Firebase Realtime Database room synchronization implementation of RoomService.
 * @references
 *  - Firebase JS SDK v10.12.2 Realtime Database (https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js)
 *  - Generated with AI assistance (Claude Sonnet / Gemini); reviewed by student (see AI_USAGE.md).
 */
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
import { RoomService } from './RoomService.js';

export class FirebaseRoomService extends RoomService {
  #db;

  constructor(firebaseConfig) {
    super();
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    const dbUrl = firebaseConfig.databaseURL || `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;
    this.#db = getDatabase(app, dbUrl);
  }

  async createRoom(roomId, hostData) {
    const metaRef = ref(this.#db, `rooms/${roomId}/meta`);
    await set(metaRef, {
      host: hostData.uid,
      createdAt: new Date().toISOString(),
    });
    await this.joinRoom(roomId, hostData);
    return roomId;
  }

  async joinRoom(roomId, playerData) {
    const playerRef = ref(this.#db, `rooms/${roomId}/players/${playerData.uid}`);
    await set(playerRef, {
      name: playerData.name || 'Friend',
      x: playerData.x || 1000,
      y: playerData.y || 1000,
      facing: playerData.facing || 0,
      health: playerData.health || 100,
      maxHealth: playerData.maxHealth || 100,
      power: playerData.power || 1,
      isAttacking: false,
      lastSeen: Date.now(),
    });

    try {
      onDisconnect(playerRef).remove();
    } catch (e) {

    }
  }

  async publishState(roomId, uid, state) {
    if (!roomId || !uid) return;
    try {
      const playerRef = ref(this.#db, `rooms/${roomId}/players/${uid}`);
      await set(playerRef, {
        ...state,
        lastSeen: Date.now(),
      });
    } catch (err) {

    }
  }

  onRemoteState(roomId, myUid, callback) {
    const playersRef = ref(this.#db, `rooms/${roomId}/players`);
    return onValue(playersRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const allPlayers = snapshot.val();
      for (const [uid, pData] of Object.entries(allPlayers)) {
        if (uid !== myUid) {
          callback(uid, pData);
        }
      }
    });
  }

  async leaveRoom(roomId, uid) {
    if (!roomId || !uid) return;
    try {
      const playerRef = ref(this.#db, `rooms/${roomId}/players/${uid}`);
      await remove(playerRef);
    } catch (err) {

    }
  }
}
