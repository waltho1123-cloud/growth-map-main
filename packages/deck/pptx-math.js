// PPTX 轉換的純計算（不碰 DOM）：顏色、單位、形狀判斷、把逐字的矩形分組成行。
// 這些是「DOM → PPTX」唯一需要精確的算術，獨立出來用 node --test 測。

export const PX_PER_INCH = 96;
export const pxToIn = (px) => px / PX_PER_INCH;
export const pxToPt = (px) => px * 0.75;

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();

/**
 * CSS 顏色字串 → { hex:'RRGGBB', alpha:0–1 }；全透明或無法解析回傳 null。
 * 支援 #rgb、#rrggbb、rgb()／rgba()（逗號或空白語法，alpha 可為百分比）、transparent。
 */
export function parseColor(input) {
  if (input == null) return null;
  const s = String(input).trim().toLowerCase();
  if (!s || s === 'transparent') return null;
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return { hex: m[1].split('').map((c) => c + c).join('').toUpperCase(), alpha: 1 };
  m = s.match(/^#([0-9a-f]{6})$/);
  if (m) return { hex: m[1].toUpperCase(), alpha: 1 };
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    let alpha = 1;
    if (m[4] != null) alpha = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (!(alpha > 0)) return null;
    return { hex: hex2(+m[1]) + hex2(+m[2]) + hex2(+m[3]), alpha: Math.min(1, alpha) };
  }
  return null;
}

/** alpha(0–1) → PPTX 的 transparency(0–100，整數) */
export const toTransparency = (alpha) => Math.round((1 - alpha) * 100);

/** CSS 圓角字串（'4px'、'50%'）→ px */
export function parseRadius(value, w, h) {
  if (value == null) return 0;
  const s = String(value).trim().split(/\s+/)[0];
  if (s.endsWith('%')) return (parseFloat(s) / 100) * Math.min(w, h);
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 由尺寸與四角圓角（px，順序 tl、tr、br、bl）判斷 PPTX 形狀：
 * 四角不一致（例如長條圖只有上方圓角）→ 一般矩形；半徑 ≥ 短邊一半：近正方形＝橢圓，否則＝全圓角矩形。
 */
export function classifyShape(w, h, radii) {
  const [tl, tr, br, bl] = radii;
  const uniform = Math.abs(tl - tr) < 0.5 && Math.abs(tl - br) < 0.5 && Math.abs(tl - bl) < 0.5;
  if (!uniform || tl < 0.5) return { kind: 'rect', radius: 0 };
  const maxR = Math.min(w, h) / 2;
  if (tl >= maxR - 0.5) {
    return Math.abs(w - h) < 1.5 ? { kind: 'ellipse', radius: maxR } : { kind: 'roundRect', radius: maxR };
  }
  return { kind: 'roundRect', radius: tl };
}

/**
 * 把「逐字量到的矩形」依視覺行分組（保持輸入順序＝閱讀順序）。
 * chars：[{ ch, left, top, right, bottom, ... }]。判斷規則：字的垂直中心落在目前這行「最矮字框的下緣」之下，就換行。
 */
export function groupIntoLines(chars) {
  const lines = [];
  let cur = null;
  for (const c of chars) {
    const cy = (c.top + c.bottom) / 2;
    if (!cur || cy > cur.minBottom) {
      cur = { chars: [], minBottom: c.bottom, left: c.left, right: c.right };
      lines.push(cur);
    }
    cur.chars.push(c);
    cur.minBottom = Math.min(cur.minBottom, c.bottom);
    cur.left = Math.min(cur.left, c.left);
    cur.right = Math.max(cur.right, c.right);
  }
  return lines;
}

/** 把一行裡相鄰且樣式相同的字合併成 run：[{ text, style }]；行首行尾的空白去掉 */
export function mergeRuns(lineChars, styleKey = (c) => c.styleKey) {
  const runs = [];
  for (const c of lineChars) {
    const k = styleKey(c);
    const last = runs[runs.length - 1];
    if (last && last.key === k) last.text += c.ch;
    else runs.push({ key: k, style: c.style, text: c.ch });
  }
  if (runs.length) {
    runs[0].text = runs[0].text.replace(/^\s+/, '');
    runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
  }
  return runs.filter((r) => r.text.length > 0);
}

/** CSS text-align → PPTX align */
export function toAlign(v) {
  if (v === 'center') return 'center';
  if (v === 'right' || v === 'end') return 'right';
  return 'left';
}

/** CSS font-weight → 是否粗體（≥600） */
export const isBold = (w) => (w === 'bold' || w === 'bolder') || parseInt(w, 10) >= 600;

/** 「0–100 比例空間」的多邊形點字串 → 以 PPTX 形狀框（吋）為準的座標 */
export function scalePolyPoints(pointsStr, wIn, hIn) {
  const pts = String(pointsStr).trim().split(/\s+/).map((p) => p.split(',').map(Number));
  return pts.map(([x, y]) => ({ x: (x / 100) * wIn, y: (y / 100) * hIn }));
}

/** 半透明前景色壓在不透明背景上的結果（'RRGGBB'）；PPTX 文字不用透明度，改成事先混好的實色，各軟體畫出來一致 */
export function blendOver(fgHex, alpha, bgHex) {
  const f = [0, 2, 4].map((i) => parseInt(fgHex.slice(i, i + 2), 16));
  const b = [0, 2, 4].map((i) => parseInt(bgHex.slice(i, i + 2), 16));
  return f.map((v, i) => hex2(v * alpha + b[i] * (1 - alpha))).join('');
}
