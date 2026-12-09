import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canInvert, fitsLength, masked, pages, shuffle } from './blur.js';

test('canInvert needs some words left in clear: no blur all, or a length filter', () => {
  const rule = { blurAll: true, blurMinLetters: 1, blurMaxLetters: 0, blurMinDigits: 1, blurMaxDigits: 0 };
  assert.equal(canInvert(rule), false);
  assert.equal(canInvert({ ...rule, blurAll: false }), true);
  assert.equal(canInvert({ ...rule, blurMinLetters: 2 }), true);
  assert.equal(canInvert({ ...rule, blurMaxLetters: 5 }), true);
  assert.equal(canInvert({ ...rule, blurMinDigits: 2 }), true);
  assert.equal(canInvert({ ...rule, blurMaxDigits: 3 }), true);
});

test('fitsLength keeps the words from N to M letters and the numbers from N to M digits, without upper limit when M is 0', () => {
  const texts = ['à', 'le', 'chat', 'élève', 'paisiblement', '7', '42', '1789'];
  const all = { blurMinLetters: 1, blurMaxLetters: 0, blurMinDigits: 1, blurMaxDigits: 0 };
  const fits = (changes) => texts.filter((text) => fitsLength(text, { ...all, ...changes }));
  assert.deepEqual(fits({}), texts);
  assert.deepEqual(fits({ blurMinLetters: 3 }), ['chat', 'élève', 'paisiblement', '7', '42', '1789']);
  assert.deepEqual(fits({ blurMinLetters: 2, blurMaxLetters: 5 }), ['le', 'chat', 'élève', '7', '42', '1789']);
  assert.deepEqual(fits({ blurMinDigits: 2, blurMaxDigits: 3 }), ['à', 'le', 'chat', 'élève', 'paisiblement', '42']);
  assert.deepEqual(fits({ blurMinLetters: 6, blurMaxLetters: 5, blurMinDigits: 5 }), []);
});

test('masked picks the blurred words of a block between its margins, rules adding up, or the others when inverted', () => {
  const rule = {
    blurAll: false, blurStart: 1, blurEnd: 1, blurFirst: 0, blurLast: 0, blurEvery: 0, blurFrom: 1, blurInvert: false,
    blurMinLetters: 1, blurMaxLetters: 0, blurMinDigits: 1, blurMaxDigits: 0,
  };
  const show = (count, changes) => masked(Array(count).fill('x'), { ...rule, ...changes }).map(Number).join('');
  assert.equal(show(8, { blurAll: true, blurFirst: 2, blurInvert: true }), '11111111');
  assert.equal(show(8), '00000000');
  assert.equal(show(8, { blurInvert: true }), '11111111');
  assert.equal(show(8, { blurFirst: 2 }), '01100000');
  assert.equal(show(8, { blurLast: 1 }), '00000010');
  assert.equal(show(8, { blurFirst: 2, blurLast: 1 }), '01100010');
  assert.equal(show(8, { blurEvery: 2 }), '01010100');
  assert.equal(show(8, { blurEvery: 3, blurFrom: 2 }), '00100100');
  assert.equal(show(8, { blurEvery: 3, blurFrom: 2, blurInvert: true }), '11011011');
  assert.equal(show(2, { blurFirst: 2 }), '00');
  assert.equal(show(1, { blurFirst: 2, blurStart: 3 }), '0');
  assert.equal(show(0, { blurAll: true }), '');
  const texts = ['le', 'chat', 'dort', '14', 'heures'];
  const filtered = (changes) => masked(texts, { ...rule, blurAll: true, ...changes }).map(Number).join('');
  assert.equal(filtered({ blurMinLetters: 4 }), '01111');
  assert.equal(filtered({ blurMinLetters: 4, blurInvert: true }), '10000');
  assert.equal(filtered({ blurMaxDigits: 1, blurInvert: true }), '00010');
  assert.equal(filtered({ blurFirst: 1, blurMinLetters: 4 }), '01111');
  assert.equal(masked(texts, { ...rule, blurFirst: 2, blurMinLetters: 3, blurInvert: true }).map(Number).join(''), '10011');
});

test('pages cut the words into runs of a given number of distinct words, repeats counting once', () => {
  assert.deepEqual(pages(['a', 'b', 'a', 'c', 'b', 'd', 'e'], 2), [[0, 3], [3, 5], [5, 7]]);
  assert.deepEqual(pages(['a', 'b'], 12), [[0, 2]]);
  assert.deepEqual(pages([], 12), []);
  assert.deepEqual(pages(['a', 'b', 'c'], Infinity), [[0, 3]]);
});

const seed = 42;

test('shuffle keeps every item, depends on the seed and leaves the input untouched', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = shuffle(items, seed);
  assert.deepEqual([...result].sort((a, b) => a - b), items);
  assert.deepEqual(shuffle(items, seed), result);
  assert.notDeepEqual(shuffle(items, seed + 1), result);
  assert.deepEqual(items, Array.from({ length: 20 }, (_, i) => i));
});
