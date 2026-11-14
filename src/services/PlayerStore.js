/**
 * PlayerStore.js
 * Purpose: Abstract interface for player profile and score persistence.
 * Themes: Virtual identity (scores tied to authenticated user), Design principles.
 * Generated with Claude Sonnet and reviewed by the student.
 */
export class PlayerStore {
  async loadProfile(uid) { throw new Error('not implemented'); }
  async saveScore(uid, score, power) { throw new Error('not implemented'); }
  async topScores(limit = 10) { throw new Error('not implemented'); }
}
