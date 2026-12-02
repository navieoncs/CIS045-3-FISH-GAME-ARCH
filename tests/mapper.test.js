/**
 * @fileoverview Unit tests for HttpFishService.mapApiResponseToPuzzle response normalization.
 * @references
 *  - Built-in Node.js test runner (node:test, node:assert/strict)
 *  - Marc Conrad Fish Game API response format (https://marcconrad.com/uob/fish/doc.php)
 *  - Test cases drafted with AI assistance (Claude Sonnet); reviewed and verified by student.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapApiResponseToPuzzle } from '../src/services/HttpFishService.js';

test('mapper correctly transforms real Fish API JSON sample with solution field', () => {
  const sampleApiData = {
    question: 'https://marcconrad.com/uob/fish/images/sample1.png',
    solution: 4,
    state: 'success',
  };

  const puzzle = mapApiResponseToPuzzle(sampleApiData);
  assert.ok(puzzle.id);
  assert.equal(puzzle.imageSrc, 'https://marcconrad.com/uob/fish/images/sample1.png');
  assert.equal(puzzle.expectedCount, 4);
});

test('mapper correctly transforms live Marc Conrad Fish API format with fish field', () => {
  const liveApiData = {
    question: 'https://www.sanfoh.com/uob/fish/data/ch_28188b_233064_007x004.png',
    fish: 6,
    chest: 5,
  };

  const puzzle = mapApiResponseToPuzzle(liveApiData);
  assert.ok(puzzle.id);
  assert.equal(puzzle.imageSrc, 'https://www.sanfoh.com/uob/fish/data/ch_28188b_233064_007x004.png');
  assert.equal(puzzle.expectedCount, 6);
});

test('mapper handles 0 fish without converting to null', () => {
  const zeroFishData = {
    question: 'https://www.sanfoh.com/uob/fish/data/zero.png',
    fish: 0,
    chest: 3,
  };

  const puzzle = mapApiResponseToPuzzle(zeroFishData);
  assert.equal(puzzle.expectedCount, 0);
});

test('mapper handles string fish count', () => {
  const stringFishData = {
    question: 'https://www.sanfoh.com/uob/fish/data/str.png',
    fish: '7',
  };

  const puzzle = mapApiResponseToPuzzle(stringFishData);
  assert.equal(puzzle.expectedCount, 7);
});

test('mapper throws error when question/image is missing', () => {
  assert.throws(() => mapApiResponseToPuzzle({}), /missing question\/image/);
  assert.throws(() => mapApiResponseToPuzzle(null), /empty/);
});
