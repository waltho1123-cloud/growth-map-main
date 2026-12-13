// 水平樹的純函式：葉數、深度、截斷、版面計算。不碰 DOM，可用 node --test 測，也從套件匯出給單元判斷要不要分頁。

/** 最末層（葉）節點數；沒有 children 的節點算一片葉 */
export function countLeaves(node) {
  if (!node) return 0;
  const kids = Array.isArray(node.children) ? node.children : [];
  if (!kids.length) return 1;
  return kids.reduce((sum, c) => sum + countLeaves(c), 0);
}

/** 層數（只有根＝1） */
export function treeDepth(node) {
  if (!node) return 0;
  const kids = Array.isArray(node.children) ? node.children : [];
  return 1 + (kids.length ? Math.max(...kids.map(treeDepth)) : 0);
}

/** 只保留前 depth 層（第 depth 層的節點變成葉）；回傳新樹，不改原物件 */
export function truncateTree(node, depth) {
  if (!node) return node;
  const kids = Array.isArray(node.children) ? node.children : [];
  if (depth <= 1 || !kids.length) return { label: node.label, badge: node.badge };
  return { label: node.label, badge: node.badge, children: kids.map((c) => truncateTree(c, depth - 1)) };
}

/**
 * 水平樹的版面（座標相對於 width×height 的區塊）。
 * 從完整深度開始，若每片葉子分到的高度小於 minPitch 就截掉最深的一層，直到放得下（至少留根）。
 * 回傳 { depth, fullDepth, dropped, pitch, nodeH, nodeW, gapX, nodes:[{node,level,leaf,x,y,w,h}], edges:[{parent,children}] }
 */
export function layoutTree(root, { width, height, minPitch = 26, maxPitch = 72, maxNodeW = 240, minGapX = 28, maxGapX = 64 }) {
  const fullDepth = treeDepth(root);
  let depth = fullDepth;
  let t = root;
  for (; depth >= 1; depth -= 1) {
    t = truncateTree(root, depth);
    if (height / countLeaves(t) >= minPitch) break;
  }
  if (depth < 1) { depth = 1; t = truncateTree(root, 1); }
  const L = countLeaves(t);
  const pitch = Math.min(maxPitch, height / L);
  const top = (height - pitch * L) / 2;
  const gapY = Math.max(6, Math.min(14, pitch * 0.22));
  const nodeH = Math.max(12, Math.min(56, Math.floor(pitch - gapY)));
  const nodeW = Math.floor(Math.min(maxNodeW, (width - (depth - 1) * minGapX) / depth));
  const gapX = depth > 1 ? Math.floor(Math.min(maxGapX, (width - depth * nodeW) / (depth - 1))) : 0;
  const nodes = [];
  const edges = [];
  let leafNo = 0;
  const place = (node, level) => {
    const kids = Array.isArray(node.children) ? node.children : [];
    let cy;
    const childRecs = [];
    if (!kids.length) {
      cy = top + (leafNo + 0.5) * pitch;
      leafNo += 1;
    } else {
      kids.forEach((c) => childRecs.push(place(c, level + 1)));
      cy = (childRecs[0].cy + childRecs[childRecs.length - 1].cy) / 2;
    }
    const rec = { node, level, leaf: !kids.length, x: level * (nodeW + gapX), y: Math.round(cy - nodeH / 2), w: nodeW, h: nodeH, cy };
    nodes.push(rec);
    if (childRecs.length) edges.push({ parent: rec, children: childRecs });
    return rec;
  };
  place(t, 0);
  return { depth, fullDepth, dropped: fullDepth - depth, pitch, nodeH, nodeW, gapX, nodes, edges };
}
