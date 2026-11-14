/**
 * MockFishService.js
 * Purpose: In-memory mock of FishService using inline SVG puzzles — no network needed.
 * Themes: Interoperability (drop-in replacement for HttpFishService), Design principles (dependency inversion).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { FishService } from './FishService.js';

/** Build an SVG data URI showing `count` simple fish arranged in a grid. */
function makeFishSvg(count) {
  const cols = Math.ceil(Math.sqrt(count));
  const cellSize = 60;
  const padding = 10;
  const width = cols * cellSize + padding * 2;
  const rows = Math.ceil(count / cols);
  const height = rows * cellSize + padding * 2;

  let fishShapes = '';
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = padding + col * cellSize + cellSize / 2;
    const cy = padding + row * cellSize + cellSize / 2;
    // Body: ellipse; Tail: a small polygon to the left
    fishShapes += `
      <ellipse cx="${cx}" cy="${cy}" rx="16" ry="10" fill="#4fc3f7" stroke="#0288d1" stroke-width="1.5"/>
      <polygon points="${cx - 16},${cy - 8} ${cx - 28},${cy} ${cx - 16},${cy + 8}" fill="#0288d1"/>
      <circle cx="${cx + 10}" cy="${cy - 3}" r="2" fill="#01579b"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="background:#e0f7fa">
    ${fishShapes}
  </svg>`;

  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

const MOCK_PUZZLES = [
  { id: 'mock-1', expectedCount: 2 },
  { id: 'mock-2', expectedCount: 4 },
  { id: 'mock-3', expectedCount: 3 },
  { id: 'mock-4', expectedCount: 5 },
  { id: 'mock-5', expectedCount: 1 },
].map(p => ({ ...p, imageSrc: makeFishSvg(p.expectedCount) }));

export class MockFishService extends FishService {
  /** Returns a random puzzle after a simulated 400 ms network delay. */
  getPuzzle() {
    return new Promise(resolve => {
      setTimeout(() => {
        const puzzle = MOCK_PUZZLES[Math.floor(Math.random() * MOCK_PUZZLES.length)];
        resolve({ ...puzzle });
      }, 400);
    });
  }

  /** Resolves true when the integer value of guess matches the puzzle's expectedCount. */
  async checkAnswer(puzzle, guess) {
    return parseInt(guess, 10) === puzzle.expectedCount;
  }
}
