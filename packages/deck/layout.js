// 純函式：版面計算（格線擺放、表格欄寬、目錄排版）。不碰 DOM，可用 node --test 測。
import { textUnits } from './text.js';

/**
 * 把區塊擺進格線。col／row 從 1 起算；沒指定位置的區塊依序找第一個空格（列優先）。
 * 沒指定 rows 時，列數依需要往下長；指定了但不夠用也會往下加（並回報在 errors）。
 */
export function placeBlocks(blocks, colWeights, rowWeights) {
  const cols = colWeights && colWeights.length ? colWeights.slice() : [1];
  const rowsGiven = Boolean(rowWeights && rowWeights.length);
  const rows = rowsGiven ? rowWeights.slice() : [1];
  const errors = [];
  const taken = new Set();
  const key = (c, r) => `${c},${r}`;
  const free = (c, r, cs, rs) => {
    if (c + cs - 1 > cols.length) return false;
    for (let rr = r; rr < r + rs; rr += 1) for (let cc = c; cc < c + cs; cc += 1) if (taken.has(key(cc, rr))) return false;
    return true;
  };
  const mark = (c, r, cs, rs) => {
    for (let rr = r; rr < r + rs; rr += 1) for (let cc = c; cc < c + cs; cc += 1) taken.add(key(cc, rr));
  };
  const placements = blocks.map((b, i) => {
    const colSpan = Math.max(1, Math.min(b.colSpan || 1, cols.length));
    const rowSpan = Math.max(1, b.rowSpan || 1);
    let col = b.col;
    let row = b.row;
    if (col == null || row == null) {
      let found = false;
      for (let r = row || 1; !found; r += 1) {
        for (let c = col || 1; c <= cols.length; c += 1) {
          if (free(c, r, colSpan, rowSpan)) { col = c; row = r; found = true; break; }
        }
        if (r > 200) break; // 防呆
      }
    }
    col = Math.min(col, cols.length);
    if (col + colSpan - 1 > cols.length) errors.push(`blocks[${i}] 超出欄數`);
    if (row + rowSpan - 1 > rows.length) {
      if (rowsGiven) errors.push(`blocks[${i}] 超出 rows 指定的列數，已自動補列`);
      while (rows.length < row + rowSpan - 1) rows.push(1);
    }
    mark(col, row, colSpan, rowSpan);
    return { col, row, colSpan, rowSpan };
  });
  return { cols, rows, placements, errors };
}

/** 依權重切分長度：回傳每格 { start, size }（取整，餘數補在最後一格） */
export function splitTrack(total, weights, gap) {
  const n = weights.length;
  const avail = total - gap * (n - 1);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const sizes = weights.map((w) => Math.floor((avail * w) / sum));
  sizes[n - 1] += avail - sizes.reduce((a, b) => a + b, 0);
  const out = [];
  let pos = 0;
  for (let i = 0; i < n; i += 1) { out.push({ start: pos, size: sizes[i] }); pos += sizes[i] + gap; }
  return out;
}

/** 區塊在內文區裡的矩形（slide 座標） */
export function cellRect(area, colTracks, rowTracks, p) {
  const c0 = colTracks[p.col - 1];
  const c1 = colTracks[p.col + p.colSpan - 2];
  const r0 = rowTracks[p.row - 1];
  const r1 = rowTracks[p.row + p.rowSpan - 2];
  return {
    x: area.x + c0.start,
    y: area.y + r0.start,
    w: c1.start + c1.size - c0.start,
    h: r1.start + r1.size - r0.start,
  };
}

/** 表格欄寬（px，總和＝totalW）。columns[i].width 當相對權重；沒給的依內容長度估算。 */
export function tableColumnWidths(columns, rows, totalW) {
  const weights = columns.map((col, ci) => {
    if (Number.isFinite(col.width) && col.width > 0) return col.width;
    let u = textUnits(col.label || '');
    for (const r of rows.slice(0, 60)) {
      const cell = r[ci];
      const t = typeof cell === 'string' ? cell : cell?.text;
      u = Math.max(u, textUnits(t || ''));
    }
    return Math.min(16, Math.max(3.5, u)) + 2;
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const widths = weights.map((w) => Math.max(40, Math.floor((totalW * w) / sum)));
  const diff = totalW - widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += diff;
  return widths;
}

/** 目錄排版：2–8 項，依最長項目決定欄數、字級與列距，保證不重疊、不超出 */
export function agendaLayout(items, area = { x: 0, y: 290, w: 1280, h: 380 }) {
  const n = items.length;
  const cols = n <= 3 ? 1 : 2;
  const rows = Math.ceil(n / cols);
  const colW = cols === 1 ? 640 : 500;
  const gap = cols === 1 ? 0 : 40;
  const totalW = cols * colW + (cols - 1) * gap;
  const x0 = Math.round(area.x + (area.w - totalW) / 2);
  const numW = 96;
  const textW = colW - numW - 8;
  const pitch = Math.min(112, Math.floor(area.h / rows));
  const longest = items.reduce((m, s) => Math.max(m, textUnits(s)), 1);
  // 字級：最長項目放得進單行的最大字級，限制在 [24, 36]，列距太小時再縮
  const fitFs = Math.floor(textW / (longest + 0.1 + 0.06));
  const fs = Math.max(24, Math.min(36, fitFs, Math.floor(pitch * 0.62)));
  const numFs = Math.min(50, Math.max(28, Math.floor(pitch * 0.62)));
  const lh = Math.round(Math.max(fs, numFs) * 1.28);
  const y0 = Math.round(area.y + (area.h - rows * pitch) / 2);
  return { cols, rows, colW, gap, x0, numW, textW, pitch, fs, numFs, lh, y0 };
}

/**
 * 泡泡避讓（決定性，不用亂數）：依輸入順序放置；與已放置的泡泡重疊時，沿固定的螺旋（一圈一圈、固定起始角）找最近的空位。
 * pts＝[{ x, y }]（目標圓心，plot 內的像素座標）；plot＝{ w, h }；r＝泡泡半徑。
 * avoid＝要避開的矩形 [{ x, y, w, h }]（例如象限名稱）。
 * 回傳 [{ x, y, moved }]，圓心保證讓整個圓落在 plot 內。放不下時回傳目標位置（moved:false）並設 failed:true。
 */
export function dodgePoints(pts, plot, r, gap = 2, avoid = []) {
  const placed = [];
  const hitsRect = (x, y) => avoid.some((a) => {
    const nx = Math.max(a.x, Math.min(x, a.x + a.w));
    const ny = Math.max(a.y, Math.min(y, a.y + a.h));
    return Math.hypot(x - nx, y - ny) < r + 1;
  });
  const clampX = (x) => Math.min(plot.w - r, Math.max(r, x));
  const clampY = (y) => Math.min(plot.h - r, Math.max(r, y));
  const free = (x, y) => !hitsRect(x, y) && placed.every((p) => Math.hypot(p.x - x, p.y - y) >= 2 * r + gap - 1e-6);
  const out = pts.map((pt) => {
    const tx = clampX(pt.x);
    const ty = clampY(pt.y);
    if (free(tx, ty)) { const rec = { x: tx, y: ty, moved: false, failed: false }; placed.push(rec); return rec; }
    const step = r + gap / 2;
    for (let ring = 1; ring <= 60; ring += 1) {
      const count = Math.max(6, Math.round((2 * Math.PI * ring * step) / (r * 0.9)));
      for (let k = 0; k < count; k += 1) {
        const a = (2 * Math.PI * k) / count + ring * 0.5;
        const x = tx + Math.cos(a) * ring * step;
        const y = ty + Math.sin(a) * ring * step;
        if (x < r || x > plot.w - r || y < r || y > plot.h - r) continue;
        if (free(x, y)) { const rec = { x, y, moved: true, failed: false }; placed.push(rec); return rec; }
      }
    }
    const rec = { x: tx, y: ty, moved: false, failed: true };
    placed.push(rec);
    return rec;
  });
  return out;
}

/**
 * 瀑布圖的數值模型。base／total：從 0 起算（total 以自己的值重設累計）；delta：從目前累計浮動到 累計＋value。
 * 回傳 { bars:[{kind,low,high,start,end,value}], min, max }（min／max 含 0 與 target）
 */
export function waterfallModel(steps, target) {
  let running = 0;
  const bars = steps.map((s) => {
    const v = Number.isFinite(s.value) ? s.value : 0;
    if (s.kind === 'delta') {
      const start = running;
      const end = running + v;
      running = end;
      return { kind: 'delta', low: Math.min(start, end), high: Math.max(start, end), start, end, value: v };
    }
    running = v;
    return { kind: s.kind === 'total' ? 'total' : 'base', low: Math.min(0, v), high: Math.max(0, v), start: 0, end: v, value: v };
  });
  let min = Math.min(0, ...bars.map((b) => b.low));
  let max = Math.max(0, ...bars.map((b) => b.high));
  if (target && Number.isFinite(target.value)) { min = Math.min(min, target.value); max = Math.max(max, target.value); }
  return { bars, min, max };
}

/**
 * progress 的標籤欄寬。標籤都短（舊上限＝區塊寬度的 34% 放得下）時與舊版完全相同；
 * 較長時放寬到最多 45%；再放不下就換成兩行（lh2＝兩行時的行高，0＝不換行）。
 */
export function progressLabelLayout({ maxUnits, fs, width, pitch, lh }) {
  const need = Math.ceil(maxUnits * fs) + 8;
  const oldCap = Math.floor(width * 0.34);
  const cap45 = Math.floor(width * 0.45);
  let labelW = Math.min(oldCap, Math.max(80, need));
  let lh2 = 0;
  if (need > oldCap) {
    labelW = Math.min(cap45, need);
    const twoLh = Math.min(lh, Math.floor((pitch - 2) / 2));
    if (need > cap45 && twoLh >= Math.round(fs * 1.15)) {
      lh2 = twoLh;
      labelW = Math.min(cap45, Math.max(oldCap, Math.ceil((maxUnits * fs) / 2) + 14));
    }
  }
  return { labelW, lh2 };
}

/** 數值標籤的共同字級：最寬標籤（以 valFs 量到的寬度 maxWidth）放得進可用寬度 avail 就維持 valFs，否則整張圖一起等比縮小，下限 min（預設 13） */
export function labelFontSize({ valFs, avail, maxWidth, min = 13 }) {
  if (!(maxWidth > avail)) return valFs;
  return Math.min(valFs, Math.max(min, Math.floor((valFs * avail) / maxWidth)));
}

/** 橫向多數列長條圖的標籤字級：列距（長條高＋間距）放得下就用原字級，否則縮小，下限 11 */
export function barRowLabelFontSize({ valFs, pitch, seriesCount }) {
  return seriesCount > 1 && pitch < Math.ceil(valFs * 1.2) + 1 ? Math.max(13, Math.floor((pitch - 1) / 1.2)) : valFs;
}
