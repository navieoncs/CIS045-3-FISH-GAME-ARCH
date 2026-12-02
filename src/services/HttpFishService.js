/**
 * @fileoverview HTTP/JSON client and response mapper for the external Marc Conrad Fish Game API.
 * @references
 *  - External API: Marc Conrad Fish Game API (https://marcconrad.com/uob/fish/api.php, docs: https://marcconrad.com/uob/fish/doc.php).
 *  - AI Assistance (Claude Sonnet / Gemini): fetch client with AbortController timeout, retry, proxy fallback, and mapApiResponseToPuzzle adapter.
 *  - By Me: Tested live API integration via local/Netlify CORS proxies and verified schema mapping in tests/mapper.test.js.
 */
import { FishService } from './FishService.js';
import { MockFishService } from './MockFishService.js';
import { CONFIG } from '../config.js';

export function mapApiResponseToPuzzle(raw) {
  if (!raw) throw new Error('Invalid Fish API response: empty');

  const imageSrc = raw.question || raw.image || raw.url || raw.imageUrl;
  if (!imageSrc) throw new Error('Invalid Fish API response: missing question/image field');

  const countRaw = raw.fish !== undefined ? raw.fish : (raw.solution !== undefined ? raw.solution : raw.count);
  let expectedCount = null;
  if (typeof countRaw === 'number') {
    expectedCount = countRaw;
  } else if (countRaw !== undefined && countRaw !== null && String(countRaw).trim() !== '') {
    const parsed = parseInt(countRaw, 10);
    expectedCount = Number.isNaN(parsed) ? null : parsed;
  }

  return {
    id: `fish-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    imageSrc,
    expectedCount,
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
    const targetUrl = (typeof window !== 'undefined' && window.location?.origin) ? '/api/fish' : this.#apiUrl;

    while (attempts <= maxRetries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CONFIG.FISH_TIMEOUT_MS || 4000);

      try {
        const fetchUrl = attempts === 0 ? targetUrl : this.#apiUrl;
        const response = await fetch(fetchUrl, {
          method: 'GET',
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const text = await response.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (jsonErr) {
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            data = JSON.parse(jsonMatch[0]);
          } else {
            throw jsonErr;
          }
        }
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
