// DOM → PPTX：走訪 renderDeck 排好的投影片，讀每個元素的位置與樣式，用 pptxgenjs 重放成原生物件。
// PPTX 沒有另一套排版：版面＝瀏覽器排好的結果，所以與簡報 PDF 一致。
//
// 角色標記（data-dk，見 dom.js）：shape｜poly｜text｜table（row／cell 只在 table 內）。沒有標記的元素是純容器，只往下走。
// 背景圖走母片（每種背景一個 master，圖只存一份），投影片本身不含圖片。
import { THEME } from './theme.js';
import { backgroundUrl } from './backgrounds.js';
import { localRect } from './fit.js';
import {
  blendOver, classifyShape, groupIntoLines, isBold, mergeRuns, parseColor, parseRadius, pxToIn, pxToPt, scalePolyPoints, toAlign, toTransparency,
} from './pptx-math.js';

const { SLIDE, PPTX_FONTS } = THEME;
const MASTERS = { dark: 'DK_DARK', light: 'DK_LIGHT', side: 'DK_SIDE' };
const CJK_RE = /[⺀-￿]/;

const fontFor = (family, text) => {
  if (/Avenir|Segoe/i.test(family || '') && !CJK_RE.test(text)) return PPTX_FONTS.latin;
  return PPTX_FONTS.cjk;
};

// ───────────────────────── 文字：逐字量測 → 行 → run ─────────────────────────
function charStyle(el, cache) {
  let st = cache.get(el);
  if (!st) {
    const cs = getComputedStyle(el);
    st = {
      color: cs.color, fontSize: parseFloat(cs.fontSize), fontWeight: cs.fontWeight, fontStyle: cs.fontStyle,
      fontFamily: cs.fontFamily, letterSpacing: cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) || 0,
    };
    st.key = [st.color, st.fontSize, st.fontWeight, st.fontStyle, st.fontFamily, st.letterSpacing].join('|');
    cache.set(el, st);
  }
  return st;
}

/** 讀一個文字容器：回傳 { lines:[{runs,left,right}], lineHeight, align, box } 或 null（沒有可見文字） */
function readText(el, root) {
  const o = root.getBoundingClientRect();
  const k = o.width / SLIDE.width || 1;
  const cache = new Map();
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const chars = [];
  let node = walker.nextNode();
  while (node) {
    const text = node.nodeValue;
    const st = charStyle(node.parentElement, cache);
    let i = 0;
    for (const ch of text) {
      const len = ch.length;
      range.setStart(node, i);
      range.setEnd(node, i + len);
      i += len;
      const rects = range.getClientRects();
      if (rects.length && rects[0].width > 0.01) {
        const r = rects[0];
        chars.push({
          ch, left: (r.left - o.left) / k, right: (r.right - o.left) / k, top: (r.top - o.top) / k, bottom: (r.bottom - o.top) / k, style: st, styleKey: st.key,
        });
      }
    }
    node = walker.nextNode();
  }
  if (!chars.length) return null;
  const lines = groupIntoLines(chars).map((ln) => ({ runs: mergeRuns(ln.chars), left: ln.left, right: ln.right }));
  const cs = getComputedStyle(el);
  const fs = parseFloat(cs.fontSize);
  const lh = parseFloat(cs.lineHeight) || fs * 1.4;
  const r = localRect(el, root);
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;
  return {
    lines: lines.filter((l) => l.runs.length),
    lineHeight: lh,
    align: toAlign(cs.textAlign),
    content: { x: r.x + padL, y: r.y + padT, w: r.w - padL - padR, h: r.h - padT - padB },
    pad: { t: padT, r: padR, b: padB, l: padL },
  };
}

// 半透明文字：事先混成實色（以該處的背景色為底），不依賴各軟體對文字透明度的支援
let bgSampler = null;
function makeBgSampler(slideEl) {
  const img = slideEl._bgImg;
  if (!img || !img.complete) return () => 'FFFFFF';
  const c = document.createElement('canvas');
  c.width = SLIDE.width; c.height = SLIDE.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, SLIDE.width, SLIDE.height);
  return (x, y) => {
    const d = ctx.getImageData(Math.max(0, Math.min(SLIDE.width - 1, Math.round(x))), Math.max(0, Math.min(SLIDE.height - 1, Math.round(y))), 1, 1).data;
    return [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  };
}

function runOptions(run, at) {
  const st = run.style;
  const c = parseColor(st.color) || { hex: '000000', alpha: 1 };
  const o = {
    fontFace: fontFor(st.fontFamily, run.text),
    fontSize: Math.round(pxToPt(st.fontSize) * 100) / 100,
    color: c.alpha < 1 ? blendOver(c.hex, c.alpha, bgSampler(at.x, at.y)) : c.hex,
    bold: isBold(st.fontWeight),
    italic: st.fontStyle === 'italic',
  };
  if (st.letterSpacing) o.charSpacing = Math.round(pxToPt(st.letterSpacing) * 100) / 100;
  return o;
}

/** 一個文字容器 → pptxgenjs 的 runs（行與行之間明確換行） */
function toRuns(lines, at) {
  const out = [];
  lines.forEach((ln, li) => {
    ln.runs.forEach((run, ri) => {
      const options = runOptions(run, at);
      if (ri === ln.runs.length - 1 && li < lines.length - 1) options.breakLine = true;
      out.push({ text: run.text, options });
    });
  });
  return out;
}

function addTextOp(slide, el, root) {
  const t = readText(el, root);
  if (!t) return;
  const n = t.lines.length;
  const widest = Math.max(...t.lines.map((l) => l.right - l.left));
  // 文字框寬度＝量到的最寬行再加一點餘裕（不同字型的字寬略有差異；wrap:false 不會因此換行），
  // 並依對齊方式錨定在容器的左／中／右，餘裕不會讓文字位置偏移。
  const bw = Math.min(t.content.w + 40, widest * 1.1 + 12);
  let x;
  if (t.align === 'center') x = t.content.x + t.content.w / 2 - bw / 2;
  else if (t.align === 'right') x = t.content.x + t.content.w - bw;
  else x = t.content.x;
  // 大字的垂直補償：係數與校正依據見 theme.js 的 PPTX_VALIGN
  const first = t.lines[0].runs[0];
  const { latinBig, cjkBig } = THEME.PPTX_VALIGN;
  const isLatin = fontFor(first.style.fontFamily, first.text) === PPTX_FONTS.latin;
  let yAdjust = 0;
  if (n === 1 && isLatin && first.style.fontSize >= latinBig.minPx) yAdjust = -latinBig.k * first.style.fontSize;
  else if (n === 1 && !isLatin && first.style.fontSize >= cjkBig.minPx) yAdjust = -cjkBig.k * first.style.fontSize;
  const opts = {
    x: pxToIn(x), y: pxToIn(t.content.y + yAdjust), w: pxToIn(bw), h: pxToIn(n * t.lineHeight),
    margin: 0, valign: 'middle', align: t.align, wrap: false, fit: 'none', paraSpaceBefore: 0, paraSpaceAfter: 0,
  };
  // 單行：不指定固定行距，讓文字在「行框高度」的文字框裡垂直置中——CSS 的行框也是把字置中，
  // 兩邊對得準，且不受各軟體分配固定行距的方式（上方留白或上下均分）影響。
  // 多行：行距必須固定成 DOM 的行高，行與行的間距才一致。
  if (n > 1) opts.lineSpacing = Math.round(pxToPt(t.lineHeight) * 100) / 100;
  slide.addText(toRuns(t.lines, { x: t.content.x + t.content.w / 2, y: t.content.y + t.content.h / 2 }), opts);
}

// ───────────────────────── 形狀 ─────────────────────────
function addShapeOp(pptx, slide, el, root) {
  const cs = getComputedStyle(el);
  const r = localRect(el, root);
  if (r.w <= 0 || r.h <= 0) return;
  if (el.dataset.dkLine) {
    // 水平線（實線／虛線）：原生線段，粗細與虛線樣式都可在 PowerPoint 編輯
    const lc = parseColor(cs.borderTopColor);
    if (!lc) return;
    slide.addShape(pptx.ShapeType.line, {
      x: pxToIn(r.x), y: pxToIn(r.y + r.h / 2), w: pxToIn(r.w), h: 0,
      line: { color: lc.hex, width: pxToPt(parseFloat(cs.borderTopWidth) || 1), dashType: cs.borderTopStyle === 'dashed' ? 'dash' : 'solid' },
    });
    return;
  }
  const fill = parseColor(cs.backgroundColor);
  const bw = parseFloat(cs.borderTopWidth) || 0;
  const line = bw > 0 ? parseColor(cs.borderTopColor) : null;
  if (!fill && !line) return;
  const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
    .map((v) => parseRadius(v, r.w, r.h));
  const cls = classifyShape(r.w, r.h, radii);
  const opts = { x: pxToIn(r.x), y: pxToIn(r.y), w: pxToIn(r.w), h: pxToIn(r.h) };
  opts.fill = fill ? { color: fill.hex, transparency: toTransparency(fill.alpha) } : { type: 'none' };
  opts.line = line ? { color: line.hex, width: pxToPt(bw) } : { type: 'none' };
  if (line && cs.borderTopStyle === 'dashed') opts.line.dashType = 'dash';
  let type = pptx.ShapeType.rect;
  if (cls.kind === 'ellipse') type = pptx.ShapeType.ellipse;
  else if (cls.kind === 'roundRect') { type = pptx.ShapeType.roundRect; opts.rectRadius = pxToIn(cls.radius); }
  slide.addShape(type, opts);
}

function addPolyOp(pptx, slide, el, root) {
  const r = localRect(el, root);
  const fill = parseColor(el.dataset.dkFill);
  if (!fill || r.w <= 0 || r.h <= 0) return;
  const wIn = pxToIn(r.w);
  const hIn = pxToIn(r.h);
  const pts = scalePolyPoints(el.dataset.dkPoints, wIn, hIn);
  const points = pts.map((p, i) => (i === 0 ? { x: p.x, y: p.y, moveTo: true } : { x: p.x, y: p.y }));
  points.push({ close: true });
  slide.addShape(pptx.ShapeType.custGeom, {
    x: pxToIn(r.x), y: pxToIn(r.y), w: wIn, h: hIn, points,
    fill: { color: fill.hex, transparency: toTransparency(fill.alpha) }, line: { type: 'none' },
  });
}

// ───────────────────────── 表格（原生 addTable） ─────────────────────────
function borderSpec(width, colorStr) {
  const c = parseColor(colorStr);
  if (!(width > 0) || !c) return { type: 'none' };
  return { type: 'solid', pt: pxToPt(width), color: c.hex };
}

function addTableOp(slide, el, root) {
  const rowEls = Array.from(el.children).filter((c) => c.dataset.dk === 'row');
  if (!rowEls.length) return;
  const tr = localRect(el, root);
  const first = Array.from(rowEls[0].children).filter((c) => c.dataset.dk === 'cell');
  const colW = first.map((c) => localRect(c, root).w);
  const rowH = [];
  const rows = rowEls.map((rowEl) => {
    const rcs = getComputedStyle(rowEl);
    const rr = localRect(rowEl, root);
    rowH.push(rr.h);
    const fill = parseColor(rcs.backgroundColor);
    const border = [
      borderSpec(parseFloat(rcs.borderTopWidth) || 0, rcs.borderTopColor),
      { type: 'none' },
      borderSpec(parseFloat(rcs.borderBottomWidth) || 0, rcs.borderBottomColor),
      { type: 'none' },
    ];
    let acc = 0;
    let colIdx = 0;
    const cells = Array.from(rowEl.children).filter((c) => c.dataset.dk === 'cell').map((cellEl) => {
      const cw = localRect(cellEl, root).w;
      let span = 0;
      let sum = 0;
      while (colIdx + span < colW.length && sum < cw - 1) { sum += colW[colIdx + span]; span += 1; }
      colIdx += Math.max(1, span);
      acc += cw;
      const t = readText(cellEl, root);
      const cs = getComputedStyle(cellEl);
      const base = {
        valign: 'top',
        align: toAlign(cs.textAlign),
        margin: [Math.max(1, pxToPt(t ? t.pad.t : parseFloat(cs.paddingTop))), pxToPt(parseFloat(cs.paddingRight)) || 0.01, Math.max(1, pxToPt(parseFloat(cs.paddingBottom))), pxToPt(parseFloat(cs.paddingLeft)) || 0.01],
        border,
      };
      if (fill) base.fill = { color: fill.hex, transparency: toTransparency(fill.alpha) };
      if (span > 1) base.colspan = span;
      const lh = t ? t.lineHeight : parseFloat(cs.lineHeight);
      base.lineSpacing = Math.round(pxToPt(lh) * 100) / 100;
      base.paraSpaceBefore = 0;
      base.paraSpaceAfter = 0;
      const text = t ? toRuns(t.lines, { x: 0, y: 0 }) : [{ text: '', options: { fontSize: pxToPt(parseFloat(cs.fontSize)), fontFace: PPTX_FONTS.cjk } }];
      // run 的選項要帶進每個 run；單元格層級選項放在 options
      return { text, options: { ...base } };
    });
    return cells;
  });
  slide.addTable(rows, {
    x: pxToIn(tr.x), y: pxToIn(tr.y), w: pxToIn(colW.reduce((a, b) => a + b, 0)),
    colW: colW.map(pxToIn), rowH: rowH.map(pxToIn), autoPage: false,
    border: { type: 'none' },
  });
}

// ───────────────────────── 走訪 ─────────────────────────
function walk(pptx, slide, node, root) {
  for (const child of Array.from(node.children)) {
    const role = child.dataset?.dk;
    if (!role) { walk(pptx, slide, child, root); continue; }
    if (role === 'shape') { addShapeOp(pptx, slide, child, root); walk(pptx, slide, child, root); }
    else if (role === 'poly') addPolyOp(pptx, slide, child, root);
    else if (role === 'text') addTextOp(slide, child, root);
    else if (role === 'table') addTableOp(slide, child, root);
  }
}

/** slideEls：renderDeck 掛好的投影片根元素；回傳 PPTX 的 Blob */
export async function domToPptx(slideEls, deck, { onProgress } = {}) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'DK_16x9', width: SLIDE.width / 96, height: SLIDE.height / 96 });
  pptx.layout = 'DK_16x9';
  pptx.title = deck.meta?.fileBase || 'deck';
  pptx.company = 'Growth Blueprint';
  const strip = (url) => url.replace(/^data:/, '');
  pptx.defineSlideMaster({ title: 'DK_DARK', background: { data: strip(backgroundUrl('dark')) } });
  pptx.defineSlideMaster({ title: 'DK_LIGHT', background: { data: strip(backgroundUrl('light')) } });
  pptx.defineSlideMaster({ title: 'DK_SIDE', background: { data: strip(backgroundUrl('side')) } });

  slideEls.forEach((el, i) => {
    const slide = pptx.addSlide({ masterName: MASTERS[el.dataset.bg] || 'DK_LIGHT' });
    bgSampler = makeBgSampler(el);
    walk(pptx, slide, el, el);
    onProgress?.(i + 1, slideEls.length);
  });
  return pptx.write({ outputType: 'blob' });
}
