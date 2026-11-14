/**
 * MockRoomService.js
 * Purpose: Local browser BroadcastChannel implementation of RoomService for offline multi-window testing.
 * Themes: Software design principles (Drop-in replacement for FirebaseRoomService).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { RoomService } from './RoomService.js';

export class MockRoomService extends RoomService {
  #channels = new Map();

  #getChannel(roomId) {
    if (!this.#channels.has(roomId)) {
      const channel = new BroadcastChannel(`arena_room_${roomId}`);
      this.#channels.set(roomId, channel);
    }
    return this.#channels.get(roomId);
  }

  async createRoom(roomId, hostData) {
    return this.joinRoom(roomId, hostData);
  }

  async joinRoom(roomId, playerData) {
    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'join', uid: playerData.uid, data: playerData });
    return roomId;
  }

  async publishState(roomId, uid, state) {
    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'state', uid, data: state });
  }

  onRemoteState(roomId, myUid, callback) {
    const ch = this.#getChannel(roomId);
    const handler = (e) => {
      const msg = e.data;
      if (msg && msg.uid !== myUid && (msg.type === 'state' || msg.type === 'join')) {
        callback(msg.uid, msg.data);
      }
    };
    ch.addEventListener('message', handler);
    return () => ch.removeEventListener('message', handler);
  }

  async leaveRoom(roomId, uid) {
    const ch = this.#getChannel(roomId);
    ch.postMessage({ type: 'leave', uid });
  }
}

