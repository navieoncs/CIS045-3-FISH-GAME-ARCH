/**
 * @fileoverview Abstract player persistence interface for profiles, high scores, and leaderboards.
 * @references
 *  - AI Assistance (Claude Sonnet): Abstract persistence contract (loadProfile, saveScore, topScores).
 *  - By Me: Reviewed persistence interface shared by Firestore and local stores.
 */
export class PlayerStore {
  async loadProfile(uid) { throw new Error('not implemented'); }
  async saveScore(uid, score, power) { throw new Error('not implemented'); }
  async topScores(limit = 10) { throw new Error('not implemented'); }
}
