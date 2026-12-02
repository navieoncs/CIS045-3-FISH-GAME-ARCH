/**
 * @fileoverview Abstract player persistence interface for profiles, high scores, and leaderboards.
 * @references
 *  - Generated with AI assistance (Claude Sonnet); reviewed by student (see AI_USAGE.md).
 */
export class PlayerStore {
  async loadProfile(uid) { throw new Error('not implemented'); }
  async saveScore(uid, score, power) { throw new Error('not implemented'); }
  async topScores(limit = 10) { throw new Error('not implemented'); }
}
