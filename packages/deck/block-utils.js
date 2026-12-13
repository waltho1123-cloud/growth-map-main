// 區塊建構共用的小工具（blocks.js 與 blocks-extra.js 共用）。
import { abs, h, shape, txt } from './dom.js';

export const fsz = (base, scale, floor) => Math.max(floor, Math.round(base * scale));
export const toLines = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '')) : v == null ? [] : [String(v)]);
export const moreLabel = (n, unit = '項') => `…另 ${n} ${unit}`;

/** 區塊的根元素：絕對定位在格子上，帶 data-fit（fit.js 用它檢查內容有沒有超出格子） */
export function blockRoot(rect) {
  const el = abs(null, rect.x, rect.y, rect.w, rect.h, {});
  el.dataset.fit = '1';
  return el;
}

export function slot(x, y, w, hh) {
  const el = abs(null, x, y, w, hh, {});
  el.dataset.fit = '1';
  return el;
}

/** 普通流的段落容器：children 是已建好的 txt(null, …) */
export function flow(x, y, w, ...kids) {
  return abs(null, x, y, w, null, {}, ...kids);
}

/** 圓點項目：左側圓點＋文字（流式排列，高度由行數決定） */
export function bulletRow(text, fs, lh, color, dot, i, gap, dotSize = 8) {
  const row = h('div', { position: 'relative', paddingLeft: dotSize + 12, marginTop: i ? gap : 0 });
  row.append(shape(0, Math.round((lh - dotSize) / 2), dotSize, dotSize, { background: dot, borderRadius: '50%' }));
  row.append(txt(null, { fontSize: fs, lineHeight: lh, color }, text));
  return row;
}
