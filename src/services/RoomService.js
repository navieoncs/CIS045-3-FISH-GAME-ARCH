/**
 * @fileoverview Abstract multiplayer room synchronization interface.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Abstract room contract (createRoom, joinRoom, publishState, onRemoteState, leaveRoom).
 *  - By Me: Reviewed interface for multi-player room lifecycle.
 */
export class RoomService {
  async createRoom(roomId, hostData) { throw new Error('not implemented'); }
  async joinRoom(roomId, playerData) { throw new Error('not implemented'); }
  async publishState(roomId, uid, state) { throw new Error('not implemented'); }
  onRemoteState(roomId, myUid, callback) { throw new Error('not implemented'); }
  async leaveRoom(roomId, uid) { throw new Error('not implemented'); }
}
