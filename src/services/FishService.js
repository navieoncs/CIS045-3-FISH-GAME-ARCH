/**
 * @fileoverview Abstract Fish puzzle service interface decoupling respawn logic from transport/API details.
 * @references
 *  - External API: Marc Conrad Fish Game API specification (https://marcconrad.com/uob/fish/doc.php).
 *  - AI Assistance (Claude Sonnet): Abstract service interface (getPuzzle, checkAnswer).
 *  - By Me: Reviewed service abstraction for live HTTP and offline mock modes.
 */
export class FishService {

  async getPuzzle() { throw new Error('FishService.getPuzzle not implemented'); }

  async checkAnswer(puzzle, guess) { throw new Error('FishService.checkAnswer not implemented'); }
}
