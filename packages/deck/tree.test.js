import test from 'node:test';
import assert from 'node:assert/strict';
import { countLeaves, treeDepth, truncateTree, layoutTree } from './tree.js';

const mk = (levels, fan) => {
  const build = (d, id) => (d === levels ? { label: id } : { label: id, children: Array.from({ length: fan[d - 1] }, (_, i) => build(d + 1, `${id}.${i}`)) });
  return build(1, 'r');
};

test('countLeaves／treeDepth', () => {
  assert.equal(countLeaves({ label: 'a' }), 1);
  assert.equal(treeDepth({ label: 'a' }), 1);
  const t = mk(4, [3, 2, 4]);
  assert.equal(countLeaves(t), 24);
  assert.equal(treeDepth(t), 4);
  assert.equal(countLeaves({ label: 'x', children: [] }), 1);
  assert.equal(countLeaves(null), 0);
});

test('truncateTree：只留前 n 層、原物件不變', () => {
  const t = mk(4, [3, 2, 4]);
  const t2 = truncateTree(t, 2);
  assert.equal(treeDepth(t2), 2);
  assert.equal(countLeaves(t2), 3);
  assert.equal(treeDepth(t), 4);
  assert.equal(treeDepth(truncateTree(t, 1)), 1);
});

test('layoutTree：放得下就不截；24 片葉在 520px 高度裡截掉最深一層', () => {
  const small = layoutTree(mk(3, [2, 2]), { width: 1000, height: 520 });
  assert.equal(small.dropped, 0);
  const big = layoutTree(mk(4, [3, 2, 4]), { width: 1136, height: 520 });
  assert.equal(big.fullDepth, 4);
  assert.equal(big.dropped, 1);
  assert.equal(big.depth, 3);
});

test('layoutTree：節點不超出範圍、同層不重疊、父節點置中於子節點', () => {
  const W = 1000; const H = 500;
  const L = layoutTree(mk(3, [3, 2]), { width: W, height: H });
  for (const n of L.nodes) {
    assert.ok(n.x >= 0 && n.x + n.w <= W + 1e-6, 'x 範圍');
    assert.ok(n.y >= 0 && n.y + n.h <= H + 1, 'y 範圍');
  }
  const byLevel = {};
  L.nodes.forEach((n) => { (byLevel[n.level] ||= []).push(n); });
  Object.values(byLevel).forEach((arr) => {
    arr.sort((a, b) => a.y - b.y);
    for (let i = 1; i < arr.length; i += 1) assert.ok(arr[i].y >= arr[i - 1].y + arr[i - 1].h, '同層不重疊');
  });
  L.edges.forEach(({ parent, children }) => {
    const mid = (children[0].cy + children[children.length - 1].cy) / 2;
    assert.ok(Math.abs(parent.cy - mid) < 1e-6);
  });
});

test('layoutTree：只有根', () => {
  const L = layoutTree({ label: 'only' }, { width: 500, height: 300 });
  assert.equal(L.nodes.length, 1);
  assert.equal(L.depth, 1);
  assert.equal(L.edges.length, 0);
});
