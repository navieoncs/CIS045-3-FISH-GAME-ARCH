/**
 * AuthService.js
 * Purpose: Abstract interface for authentication. Real impl uses Firebase, mock uses localStorage.
 * Themes: Virtual identity, Design principles (interface abstracts auth mechanism).
 * Generated with Claude Sonnet and reviewed by the student.
 */
export class AuthService {
  async register(email, password, displayName) { throw new Error('not implemented'); }
  async login(email, password) { throw new Error('not implemented'); }
  async logout() { throw new Error('not implemented'); }
  get currentUser() { throw new Error('not implemented'); }
  onAuthChange(callback) { throw new Error('not implemented'); }
}
