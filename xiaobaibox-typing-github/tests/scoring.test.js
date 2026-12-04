import assert from 'node:assert/strict';
import test from 'node:test';
import { computeLCSAlignment } from '../src/scoring.js';

test('ignores punctuation and whitespace', () => {
  const result = computeLCSAlignment('你好，世界。', '你 好世界');
  assert.equal(result.matchedCount, 4);
  assert.equal(result.accuracy, 100);
});

test('aligns Chinese and Arabic numerals', () => {
  assert.equal(computeLCSAlignment('共十二人', '共12人').accuracy, 100);
});

test('reports omissions and extra characters', () => {
  const result = computeLCSAlignment('甲乙丙', '甲丁丙');
  assert.equal(result.missedCount, 1);
  assert.equal(result.extraCount, 1);
});

test('handles empty input', () => {
  assert.equal(computeLCSAlignment('甲', '').missedCount, 1);
  assert.equal(computeLCSAlignment('', '').accuracy, 0);
});

test('module graph loads with browser entry points stubbed', async () => {
  globalThis.Audio = class {};
  globalThis.window = { addEventListener() {} };
  await import('../src/main.js');
});
