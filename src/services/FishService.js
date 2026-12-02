/**
 * @fileoverview Abstract Fish puzzle service interface decoupling respawn logic from transport/API details.
 * @references
 *  - Marc Conrad Fish Game API specification: https://marcconrad.com/uob/fish/doc.php
 *  - Generated with AI assistance (Claude Sonnet); reviewed by student (see AI_USAGE.md).
 */
export class FishService {

  async getPuzzle() { throw new Error('FishService.getPuzzle not implemented'); }

  async checkAnswer(puzzle, guess) { throw new Error('FishService.checkAnswer not implemented'); }
}
