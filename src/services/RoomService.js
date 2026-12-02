/**
 * @fileoverview Abstract multiplayer room synchronization interface.
 * @references
 *  - Generated with AI assistance (Claude Sonnet / Gemini); reviewed by student (see AI_USAGE.md).
 */
export class RoomService {
  async createRoom(roomId, hostData) { throw new Error('not implemented'); }
  async joinRoom(roomId, playerData) { throw new Error('not implemented'); }
  async publishState(roomId, uid, state) { throw new Error('not implemented'); }
  onRemoteState(roomId, myUid, callback) { throw new Error('not implemented'); }
  async leaveRoom(roomId, uid) { throw new Error('not implemented'); }
}
