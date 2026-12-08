const { test } = require('node:test');
const assert = require('node:assert/strict');
const { locate } = require('../media/anchors');

test('quote survives insertion and movement, not old line coordinates', () => {
  const comment = { selectedText: 'Important passage', startLine: 0 };
  const text = 'New introduction. Another chapter. Important passage';
  assert.deepEqual(locate(text, comment), { status: 'matched', start: 35, end: 52 });
});
test('whitespace and line wrapping do not break quotes', () => {
  assert.equal(locate('First\n  important\tpassage', { selectedText: 'important passage' }).status, 'matched');
});
test('context disambiguates repeated quotes', () => {
  const text = 'Chapter one: same quote. Chapter two: same quote.';
  assert.equal(locate(text, { selectedText: 'same quote', prefix: 'Chapter two:' }).start, text.lastIndexOf('same quote'));
});
test('duplicates without useful context are not silently attached to old lines', () => {
  assert.equal(locate('same quote and same quote', { selectedText: 'same quote', startLine: 0 }).status, 'ambiguous');
});
test('changed or removed quote stays missing, including blank quotes', () => {
  assert.equal(locate('Different paragraph', { selectedText: 'Original quote', startLine: 0 }).status, 'missing');
  assert.equal(locate('Different paragraph', { selectedText: '   ' }).status, 'missing');
});
