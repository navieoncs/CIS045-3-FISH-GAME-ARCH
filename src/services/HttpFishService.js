/**
 * HttpFishService.js
 * Purpose: Real HTTP client for the University of Bedfordshire Fish Game API.
 * Themes: Interoperability (HTTP protocol, JSON exchange, timeout, retry, mapper isolation).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { FishService } from './FishService.js';
import { MockFishService } from './MockFishService.js';
import { CONFIG } from '../config.js';

/**
 * Isolated mapper: maps the raw Fish API JSON payload to our standardized Puzzle format.
 * Isolating this function ensures only one place in the entire codebase knows the API's schema.
 */
export function mapApiResponseToPuzzle(raw) {
  if (!raw) throw new Error('Invalid Fish API response: empty');

  // The Fish API response format:
  // e.g. { "question": "https://marcconrad.com/uob/fish/...", "solution": 4, "state": "success" }
  // or URL in raw, image URL or base64
  const imageSrc = raw.question || raw.image || raw.url || raw.imageUrl;
  if (!imageSrc) throw new Error('Invalid Fish API response: missing question/image field');

  return {
    id: `fish-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    imageSrc,
    expectedCount: typeof raw.solution === 'number' ? raw.solution : (parseInt(raw.solution ?? raw.count) || null),
  };
}

export class HttpFishService extends FishService {
  #apiUrl;
  #mockFallback;

  constructor(apiUrl = CONFIG.FISH_API_URL) {
    super();
    this.#apiUrl = apiUrl;
    this.#mockFallback = new MockFishService();
  }

  async getPuzzle() {
    let attempts = 0;
    const maxRetries = CONFIG.FISH_RETRY_COUNT || 1;

    while (attempts <= maxRetries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CONFIG.FISH_TIMEOUT_MS || 4000);

      try {
        const response = await fetch(this.#apiUrl, {
          method: 'GET',
          signal: controller.signal,
          headers: { 'Accept': 'application/json' },
        });

        clearTimeout(timer);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        const puzzle = mapApiResponseToPuzzle(data);
        return puzzle;
      } catch (err) {
        clearTimeout(timer);
        attempts++;
        console.warn(`[HttpFishService] Attempt ${attempts} failed:`, err.message);

        if (attempts > maxRetries) {
          console.warn('[HttpFishService] Falling back to MockFishService (offline mode).');
          const mockPuzzle = await this.#mockFallback.getPuzzle();
          mockPuzzle.isFallback = true;
          return mockPuzzle;
        }
      }
    }
  }

  async checkAnswer(puzzle, guess) {
    const numGuess = parseInt(guess, 10);
    if (isNaN(numGuess)) return false;
    if (puzzle.expectedCount !== null && puzzle.expectedCount !== undefined) {
      return numGuess === puzzle.expectedCount;
    }
    return false;
  }
}

