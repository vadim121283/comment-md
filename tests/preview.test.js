const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { createRenderer } = require('../out/markdown');

function setup() {
  const ids = ['preview','sidebar','commentList','counter','title','floater','btnAdd','modal','modalTitle','modalSnippet','modalInput','modalSave','modalCancel','modalClose'];
  const dom = new JSDOM(ids.map(id => `<${id.startsWith('btn') ? 'button' : 'div'} id="${id}"></${id.startsWith('btn') ? 'button' : 'div'}>`).join(''), { runScripts: 'outside-only' });
  const messages = [];
  dom.window.acquireVsCodeApi = () => ({ postMessage: msg => messages.push(msg) });
  dom.window.eval(fs.readFileSync('media/anchors.js', 'utf8'));
  dom.window.eval(fs.readFileSync('media/preview.js', 'utf8'));
  const update = (source, comments) => dom.window.dispatchEvent(new dom.window.MessageEvent('message', { data: { type: 'update', html: createRenderer().render(source), comments, file: '/docs/spec.md', revision: 'test-revision' } }));
  return { dom, messages, update, doc: dom.window.document };
}

test('Copy per comment preserves notes and follows shifted rendered bold quote', () => {
  const { dom, doc, messages, update } = setup();
  const comments = [{ id: 'one', selectedText: 'Important passage', comment: 'Simplify', startLine: 0, endLine: 1 }];
  update('**Important** passage\n', comments);
  doc.querySelector('.comment-card .primary').click();
  assert.equal(messages.at(-1).type, 'copyComment');
  assert.equal(messages.at(-1).startLine, 0);
  assert.equal(messages.at(-1).revision, 'test-revision');
  assert.equal(doc.querySelectorAll('.comment-card').length, 1);
  update('# New heading\n\nNew paragraph.\n\n**Important** passage\n', comments);
  doc.querySelector('.comment-card .primary').click();
  assert.equal(messages.at(-1).startLine, 4);
  assert.equal(messages.at(-1).anchorStatus, 'matched');
  assert.equal(doc.querySelector('.has-comment').dataset.sourceLine, '4');
  dom.window.close();
});

test('unmatched and ambiguous comments keep Copy/Delete but disable Go to and old highlights', () => {
  const { dom, doc, messages, update } = setup();
  const comments = [{ id: 'one', selectedText: 'Old quote', comment: 'Simplify', startLine: 0, endLine: 1 }];
  for (const [source, status] of [['Changed paragraph', 'missing'], ['Old quote\n\nOld quote', 'ambiguous']]) {
    update(source, comments);
    assert.equal(doc.querySelectorAll('.has-comment').length, 0);
    assert.equal([...doc.querySelectorAll('button')].find(b => b.textContent === 'Go to').disabled, true);
    doc.querySelector('.comment-card .primary').click();
    assert.equal(messages.at(-1).anchorStatus, status);
  }
  [...doc.querySelectorAll('button')].find(b => b.textContent === 'Delete').click();
  assert.equal(messages.at(-1).type, 'deleteComment');
  dom.window.close();
});
