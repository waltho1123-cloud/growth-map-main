// 優先排序矩陣的版面演算法（純函式，與 React／DOM 無關，Vitest 可直接測）。
//
// 背景（2026-12-13）：評分是 1–5 的平均值，落點實務上集中在 2.5–4 且常常座標完全相同。
// 舊版把整個 0.5–5 量表攤在畫布上、名稱一律畫在泡泡正上方，結果泡泡疊成一團、名稱互相覆蓋。
// 這裡提供三件事：
//   1. fitDomain     ——座標軸範圍聚焦在資料實際落點（含分隔線），把擠在一起的點攤開
//   2. dodgeBubbles  ——座標相同／相近的泡泡在像素空間略微錯開，彼此不重疊
//   3. placeLabels   ——名稱在泡泡周圍找不與其他泡泡、名稱、象限標題重疊的位置，必要時拉引線
// 全部是決定性的（同輸入同輸出，不用亂數），重繪與匯出 PNG 的結果一致。

export const SCALE_MIN = 0.5;
export const SCALE_MAX = 5;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, step, fn) => Math.round(fn(v / step) * step * 1e6) / 1e6;

// ── 1. 座標軸範圍 ────────────────────────────────────────────────────────────
// points: [{x, y}]；dividers: {x, y}（分隔線必須落在可視範圍內，否則十字線會消失）。
// 回傳 { x: [lo, hi], y: [lo, hi] }，對齊 0.5 格線、至少 minSpan 寬、不超出量表值域。
export function fitDomain(points, dividers, { pad = 0.35, minSpan = 1.5, step = 0.5 } = {}) {
  const axis = (key) => {
    const vals = (points || []).map((p) => p?.[key]).filter((v) => Number.isFinite(v));
    if (Number.isFinite(dividers?.[key])) vals.push(dividers[key]);
    if (vals.length === 0) return [SCALE_MIN, SCALE_MAX];
    let lo = clamp(snap(Math.min(...vals) - pad, step, Math.floor), SCALE_MIN, SCALE_MAX);
    let hi = clamp(snap(Math.max(...vals) + pad, step, Math.ceil), SCALE_MIN, SCALE_MAX);
    // 資料太集中時範圍過窄（半格就佔滿畫面）會誇大差異：兩側輪流補到 minSpan
    let expandLow = true;
    while (hi - lo < minSpan - 1e-9) {
      const canLow = lo - step >= SCALE_MIN - 1e-9;
      const canHigh = hi + step <= SCALE_MAX + 1e-9;
      if (!canLow && !canHigh) break;
      if ((expandLow && canLow) || !canHigh) lo = snap(lo - step, step, Math.round);
      else hi = snap(hi + step, step, Math.round);
      expandLow = !expandLow;
    }
    return [lo, hi];
  };
  return { x: axis('x'), y: axis('y') };
}

export const FULL_DOMAIN = Object.freeze({ x: [SCALE_MIN, SCALE_MAX], y: [SCALE_MIN, SCALE_MAX] });

// 刻度：範圍窄（≤ 2.5）時每 0.5 一格，否則只標整數
export function axisTicks([lo, hi]) {
  const step = hi - lo <= 2.5 + 1e-9 ? 0.5 : 1;
  const ticks = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    ticks.push(Math.round(v * 10) / 10);
  }
  return ticks;
}

// ── 文字量測（估算；SVG 沒有排版引擎，jsdom／node 也量不到真實寬度）──────────────
// 全形（CJK、全形標點）算 1 個字寬；半形英數約 0.56；空白 0.3。寧可略估寬一點，重疊比留白難看。
function charWidth(ch, fontSize) {
  const code = ch.codePointAt(0);
  if (code <= 0x20) return fontSize * 0.3;
  if (code < 0x2e80 && code !== 0x2014 && code !== 0x2026) return fontSize * 0.58;
  return fontSize;
}

export function estimateTextWidth(text, fontSize) {
  let w = 0;
  for (const ch of String(text || '')) w += charWidth(ch, fontSize);
  return w;
}

// 斷行單位：連續半形英數是一個單位（不從英文字中間斷）；收尾標點與破折號黏前一個單位，
// 起頭標點黏後一個單位——行首不會出現「）」「——」，行尾不會留下「（」。
const CLOSERS = '）」』】〉》、，。：；！？…—－)]},.:;!?%-';
const OPENERS = '（「『【〈《([{';
const WORD_CH = /[A-Za-z0-9]/;

function tokenize(text) {
  const units = [];
  let glueNext = false;
  for (const ch of Array.from(text)) {
    const prev = units.length ? units[units.length - 1] : null;
    const prevLast = prev ? prev[prev.length - 1] : '';
    const join = prev !== null && (glueNext || CLOSERS.includes(ch) || (WORD_CH.test(ch) && WORD_CH.test(prevLast)));
    if (join) units[units.length - 1] = prev + ch;
    else units.push(ch);
    glueNext = OPENERS.includes(ch);
  }
  return units;
}

// 依寬度折行，最多 maxLines 行；放不下的尾端以「…」收掉。回傳行陣列（至少一行）。
// 剛好兩行放得下時改挑「兩行寬度最接近」的斷點，避免第二行只掛一個字。
export function wrapLabel(text, maxWidth, fontSize, maxLines = 2) {
  const str = String(text || '').trim();
  if (!str) return [''];
  const width = (t) => estimateTextWidth(t, fontSize);
  // 單位本身就比一行寬（超長英文字）：退回逐字斷
  const units = tokenize(str).flatMap((u) => (width(u) > maxWidth ? Array.from(u) : [u]));

  const lines = [];
  let i = 0;
  while (i < units.length && lines.length < maxLines) {
    while (i < units.length && units[i].trim() === '') i += 1; // 行首不留空白
    let line = '';
    while (i < units.length && (line === '' || width((line + units[i]).trim()) <= maxWidth)) {
      line += units[i];
      i += 1;
    }
    if (line) lines.push(line.trim());
  }
  if (lines.length === 0) return [''];

  if (units.slice(i).some((u) => u.trim() !== '')) {
    // 還有剩字：最後一行截斷加「…」
    const chars = Array.from(lines[lines.length - 1]);
    while (chars.length && width(`${chars.join('')}…`) > maxWidth) chars.pop();
    lines[lines.length - 1] = `${chars.join('').trim()}…`;
    return lines;
  }

  if (lines.length === 2) {
    let best = null;
    for (let k = 1; k < units.length; k += 1) {
      const a = units.slice(0, k).join('').trim();
      const b = units.slice(k).join('').trim();
      if (!a || !b) continue;
      const wa = width(a);
      const wb = width(b);
      if (wa > maxWidth || wb > maxWidth) continue;
      // 斷在標點或空白之後比較自然：給一點優惠
      const natural = CLOSERS.includes(a[a.length - 1]) || units[k - 1].trim() === '' || units[k].trim() === '';
      const cost = Math.abs(wa - wb) - (natural ? fontSize * 1.5 : 0);
      if (!best || cost < best.cost) best = { cost, lines: [a, b] };
    }
    if (best) return best.lines;
  }
  return lines;
}

// ── 2. 泡泡錯開 ──────────────────────────────────────────────────────────────
// nodes: [{id, x, y, r}]（x/y＝真實座標換算後的像素位置）；bounds: {x0, y0, x1, y1}。
// 回傳同順序的 [{id, x, y, r, ax, ay}]：x/y 為錯開後位置，ax/ay 為原始位置。
// 位移上限 maxShift 隨半徑放寬，避免密集時泡泡離真實座標太遠——寧可殘留一點重疊。
export function dodgeBubbles(nodes, bounds, { gap = 1.5, iterations = 140, spring = 0.05 } = {}) {
  const pts = (nodes || []).map((n) => ({ id: n.id, r: n.r, ax: n.x, ay: n.y, x: n.x, y: n.y }));
  const n = pts.length;
  // 座標或半徑不是有限數值的點不參與推擠（否則一個 NaN 會把所有泡泡的座標都污染成 NaN），原樣回傳
  const finite = pts.map((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.r));
  if (n < 2) return pts.map((p, i) => (finite[i] ? limit(p, bounds, 0) : p));

  const GOLDEN = 2.399963229728653; // 黃金角：座標完全相同時給每一對固定且分散的推開方向
  const step = (withSpring) => {
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        if (!finite[i] || !finite[j]) continue;
        const a = pts[i];
        const b = pts[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const minD = a.r + b.r + gap;
        if (d >= minD) continue;
        if (d < 1e-6) {
          const ang = GOLDEN * (i * 7 + j * 13 + 1);
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const push = (minD - (d < 1 ? 0 : d)) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
    pts.forEach((p, i) => {
      if (!finite[i]) return;
      if (withSpring) {
        p.x += (p.ax - p.x) * spring;
        p.y += (p.ay - p.y) * spring;
      }
      limit(p, bounds, p.r * 2.2 + 10);
    });
  };
  for (let k = 0; k < iterations; k += 1) step(true);
  for (let k = 0; k < 24; k += 1) step(false); // 收尾：不拉回，只解重疊
  return pts.map((p) => ({ ...p, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}

function limit(p, bounds, maxShift) {
  const dx = p.x - p.ax;
  const dy = p.y - p.ay;
  const d = Math.hypot(dx, dy);
  if (d > maxShift) {
    const k = maxShift / (d || 1);
    p.x = p.ax + dx * k;
    p.y = p.ay + dy * k;
  }
  if (bounds) {
    p.x = clamp(p.x, bounds.x0 + p.r, bounds.x1 - p.r);
    p.y = clamp(p.y, bounds.y0 + p.r, bounds.y1 - p.r);
  }
  return p;
}

// ── 3. 名稱擺放 ──────────────────────────────────────────────────────────────
const rectsOverlap = (a, b, m = 0) =>
  a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

const rectHitsCircle = (rect, c, m = 0) => {
  const nx = clamp(c.x, rect.x, rect.x + rect.w);
  const ny = clamp(c.y, rect.y, rect.y + rect.h);
  return Math.hypot(c.x - nx, c.y - ny) < c.r + m;
};

// 線段與圓：圓心到線段的最短距離 < 半徑
const segHitsCircle = (seg, c, m = 0) => {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((c.x - seg.x1) * dx + (c.y - seg.y1) * dy) / len2, 0, 1) : 0;
  return Math.hypot(seg.x1 + t * dx - c.x, seg.y1 + t * dy - c.y) < c.r + m;
};

// 線段與矩形（Liang–Barsky 裁切）
const segHitsRect = (seg, r, m = 0) => {
  const x0 = r.x - m;
  const y0 = r.y - m;
  const x1 = r.x + r.w + m;
  const y1 = r.y + r.h + m;
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  let t0 = 0;
  let t1 = 1;
  const edges = [[-dx, seg.x1 - x0], [dx, x1 - seg.x1], [-dy, seg.y1 - y0], [dy, y1 - seg.y1]];
  for (const [pp, q] of edges) {
    if (Math.abs(pp) < 1e-9) {
      if (q < 0) return false;
    } else {
      const t = q / pp;
      if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return true;
};

const segsCross = (a, b) => {
  const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1) !== o(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)
    && o(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1) !== o(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
};

// 候選方向：先上下左右（最貼近傳統標註習慣），再四個斜角，外圈再補八個中間角度
const S = Math.SQRT1_2;
const DIRS_MAIN = [[0, -1], [0, 1], [1, 0], [-1, 0], [S, -S], [-S, -S], [S, S], [-S, S]];
const DIRS_FINE = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]
  .map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]);
const RINGS = [3, 11, 21, 33, 47, 63];

// 引線：名稱離泡泡有段距離時，從泡泡邊緣連到名稱框最近點；貼著泡泡（≤ 8px）不畫
function leaderOf(b, rect) {
  const nx = clamp(b.x, rect.x, rect.x + rect.w);
  const ny = clamp(b.y, rect.y, rect.y + rect.h);
  const dist = Math.hypot(nx - b.x, ny - b.y);
  if (dist - b.r <= 8) return null;
  const kx = (nx - b.x) / dist;
  const ky = (ny - b.y) / dist;
  const r1 = (v) => Math.round(v * 10) / 10;
  return { x1: r1(b.x + kx * (b.r + 1)), y1: r1(b.y + ky * (b.r + 1)), x2: r1(nx - kx * 2), y2: r1(ny - ky * 2) };
}

// bubbles: [{id, x, y, r, text}]（x/y 為錯開後位置）；bounds: 可畫名稱的範圍 {x0,y0,x1,y1}；
// obstacles: [{x,y,w,h}] 不可遮住的固定區塊（象限標題）。
// 回傳 [{id, lines, x, y, w, h, tx, anchor, leader|null, compact, truncated, hidden}]，順序同輸入。
// 每個名稱依序嘗試兩種版本：完整（最多 maxLines 行）→ 精簡（單行、較短、以「…」收尾）。
// truncated=true＝畫出來的不是完整名稱（精簡版，或完整版超過 maxLines 行被截斷）。
// hidden=true＝兩種都擺不下，改由泡泡內的名次編號對照排序表。
// 不變式：顯示出來的名稱不互相重疊、不壓泡泡與象限標題；引線不穿過別的泡泡、名稱或引線。
export function placeLabels(bubbles, bounds, {
  obstacles = [], fontSize = 11, lineHeight = 13, maxWidth = 112, maxLines = 2, margin = 2,
  compactWidth = Math.round(maxWidth * 0.62),
} = {}) {
  const variant = (b, width, lines, compact) => {
    const ls = wrapLabel(b.text, width, fontSize, lines);
    const strip = (t) => String(t || '').replace(/\s+/g, '');
    return {
      lines: ls, compact, truncated: strip(ls.join('')) !== strip(b.text),
      w: Math.ceil(Math.max(...ls.map((l) => estimateTextWidth(l, fontSize)))) + 2,
      h: ls.length * lineHeight,
    };
  };
  const list = (bubbles || []).map((b) => {
    const full = variant(b, maxWidth, maxLines, false);
    const variants = [full];
    // 完整版本已經夠短（單行且不比精簡寬度寬）就不必再試精簡版
    if (full.lines.length > 1 || full.w > compactWidth + 2) variants.push(variant(b, compactWidth, 1, true));
    return { b, variants };
  });

  const inBounds = (r) => r.x >= bounds.x0 && r.y >= bounds.y0 && r.x + r.w <= bounds.x1 && r.y + r.h <= bounds.y1;
  const candidatesOf = (b, v) => {
    const out = [];
    RINGS.forEach((gap, ringIdx) => {
      const dirs = ringIdx >= 2 ? [...DIRS_MAIN, ...DIRS_FINE] : DIRS_MAIN;
      for (const [ux, uy] of dirs) {
        const reach = b.r + gap + (v.w / 2) * Math.abs(ux) + (v.h / 2) * Math.abs(uy);
        const rect = { x: b.x + ux * reach - v.w / 2, y: b.y + uy * reach - v.h / 2, w: v.w, h: v.h };
        if (!inBounds(rect)) continue;
        if (obstacles.some((o) => rectsOverlap(rect, o, margin))) continue;
        if (bubbles.some((c) => rectHitsCircle(rect, c, c.id === b.id ? 1 : margin))) continue;
        const leader = leaderOf(b, rect);
        if (leader && bubbles.some((c) => c.id !== b.id && segHitsCircle(leader, c, 1))) continue;
        out.push({ rect, ux, leader, v });
      }
    });
    return out;
  };

  // 最受限的先擺（完整版本可行位置少的優先），其餘依輸入順序——貪婪法下這樣最不容易有人沒位置
  const order = list.map((item, idx) => ({ item, idx, cands: item.variants.map((v) => candidatesOf(item.b, v)) }))
    .sort((p, q) => (p.cands[0].length - q.cands[0].length) || (p.idx - q.idx));

  const placedRects = [];
  const placedLeaders = [];
  const free = (c) => !placedRects.some((r) => rectsOverlap(c.rect, r, margin + 1))
    && !placedLeaders.some((l) => segHitsRect(l, c.rect, 1))
    && !(c.leader && (placedRects.some((r) => segHitsRect(c.leader, r, 1)) || placedLeaders.some((l) => segsCross(c.leader, l))));

  const result = new Array(list.length);
  for (const { item, idx, cands } of order) {
    let pick = null;
    for (const group of cands) {
      pick = group.find(free);
      if (pick) break;
    }
    if (!pick) {
      const v = item.variants[0];
      result[idx] = { id: item.b.id, lines: v.lines, x: 0, y: 0, w: v.w, h: v.h, tx: 0, anchor: 'middle', leader: null, compact: false, truncated: false, hidden: true };
      continue;
    }
    placedRects.push(pick.rect);
    if (pick.leader) placedLeaders.push(pick.leader);
    const { rect, ux, v } = pick;
    const anchor = ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle';
    const tx = anchor === 'start' ? rect.x + 1 : anchor === 'end' ? rect.x + rect.w - 1 : rect.x + rect.w / 2;
    result[idx] = {
      id: item.b.id, lines: v.lines,
      x: Math.round(rect.x * 10) / 10, y: Math.round(rect.y * 10) / 10, w: rect.w, h: rect.h,
      tx: Math.round(tx * 10) / 10, anchor, leader: pick.leader, compact: v.compact, truncated: v.truncated, hidden: false,
    };
  }
  return result;
}
