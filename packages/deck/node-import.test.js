import test from 'node:test';
import assert from 'node:assert/strict';

// 單元的測試（Vitest node 環境、node --test）會直接 import 純函式；index.js 載入時不得碰 document／window。
test('index.js 可在沒有 DOM 的 Node 環境 import，且純函式可用', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.window, 'undefined');
  const m = await import('./index.js');
  for (const name of ['renderDeck', 'exportDeckPdf', 'exportDeckPptx', 'buildDeckPptxBlob', 'validateDeck', 'clampText', 'clampLines', 'paginate', 'compactNumber', 'textUnits', 'countLeaves', 'treeDepth']) {
    assert.ok(name in m, `缺少匯出 ${name}`);
  }
  assert.equal(m.clampText('成長動能盤點與策略', 5).endsWith('…'), true);
  assert.equal(m.countLeaves({ label: 'r', children: [{ label: 'a' }, { label: 'b' }] }), 2);
  assert.deepEqual(m.validateDeck({ meta: { unit: 'u', fileBase: 'f' }, slides: [{ kind: 'content', title: 't', blocks: [] }] }), []);
  assert.equal(m.THEME.SLIDE.width, 1280);
  assert.equal(typeof globalThis.document, 'undefined', 'import 之後仍沒有 document');
});

test('renderDeck 在沒有 DOM 時 reject（錯誤發生在呼叫時，不是 import 時）', async () => {
  const { renderDeck } = await import('./index.js');
  await assert.rejects(() => renderDeck({ meta: { unit: 'u', fileBase: 'f' }, slides: [{ kind: 'content', title: 't', blocks: [] }] }));
});
