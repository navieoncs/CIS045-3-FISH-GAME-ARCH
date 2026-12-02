/**
 * @fileoverview Abstract authentication service interface for virtual identity management.
 * @references
 *  - AI Assistance (Claude Sonnet): Abstract interface contract (register, login, loginWithGoogle, logout, onAuthChange).
 *  - By Me: Reviewed auth contract across Firebase and Mock implementations.
 */
export class AuthService {
  async register(email, password, displayName) { throw new Error('not implemented'); }
  async login(email, password) { throw new Error('not implemented'); }
  async loginWithGoogle() { throw new Error('not implemented'); }
  async logout() { throw new Error('not implemented'); }
  get currentUser() { throw new Error('not implemented'); }
  onAuthChange(callback) { throw new Error('not implemented'); }
}
