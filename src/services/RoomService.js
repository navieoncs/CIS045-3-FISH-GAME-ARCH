/**
 * RoomService.js
 * Purpose: Abstract interface for multiplayer room lifecycle and real-time state synchronization.
 * Themes: Software design principles (Dependency Inversion), Virtual identity (rooms bound to authenticated sessions).
 * Generated with Claude Sonnet and reviewed by the student.
 */
export class RoomService {
  async createRoom(roomId, hostData) { throw new Error('not implemented'); }
  async joinRoom(roomId, playerData) { throw new Error('not implemented'); }
  async publishState(roomId, uid, state) { throw new Error('not implemented'); }
  onRemoteState(roomId, myUid, callback) { throw new Error('not implemented'); }
  async leaveRoom(roomId, uid) { throw new Error('not implemented'); }
}

