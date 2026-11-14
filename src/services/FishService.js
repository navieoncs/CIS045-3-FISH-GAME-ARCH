/**
 * FishService.js
 * Purpose: Abstract base class (interface) for the Fish API puzzle service.
 * Themes: Interoperability (interface hides HTTP details), Design principles (dependency inversion).
 * Generated with Claude Sonnet and reviewed by the student.
 */
export class FishService {
  /** @returns {Promise<{id:string, imageSrc:string, expectedCount:number|null}>} */
  async getPuzzle() { throw new Error('FishService.getPuzzle not implemented'); }

  /** @returns {Promise<boolean>} */
  async checkAnswer(puzzle, guess) { throw new Error('FishService.checkAnswer not implemented'); }
}
