// tests/mapper.test.js
// Purpose: Unit tests for the Fish API mapper (maps raw HTTP JSON to domain puzzle format).
// Run: node --test tests/mapper.test.js
// Generated with Claude Sonnet and reviewed by the student.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapApiResponseToPuzzle } from '../src/services/HttpFishService.js';

test('mapper correctly transforms real Fish API JSON sample', () => {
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

test('mapper throws error when question/image is missing', () => {
  assert.throws(() => mapApiResponseToPuzzle({}), /missing question\/image/);
  assert.throws(() => mapApiResponseToPuzzle(null), /empty/);
});

