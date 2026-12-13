// 投影片建構：封面／目錄／章節／結尾（深色頁）與內容頁（淺色頁：頁首＋格線內文＋註記＋頁尾）。
// 每個 build 函式回傳 { el, units }：units 是內容頁裡「需要量測→縮字→截斷」的區塊（見 fit.js）。
import { THEME, COLORS as C } from './theme.js';
import { h, shape, slideRoot, txt } from './dom.js';
import { SIDE_PANEL_W } from './backgrounds.js';
import { blockRoot, flow, fsz, moreLabel, toLines } from './block-utils.js';
import { clampText } from './text.js';
import { BLOCKS } from './blocks.js';
import { agendaLayout, cellRect, placeBlocks, splitTrack } from './layout.js';
import { textUnits } from './text.js';

const { FONTS, LAYOUT } = THEME;
const WHITE = '#FFFFFF';
const pad2 = (n) => String(n).padStart(2, '0');

// ───────────────────────── 深色頁 ─────────────────────────
function heroBlock(root, { hero, title, subtitle, y0 = 196 }) {
  root.append(txt({ x: 80, y: y0, w: 1120, h: 150 }, {
    fontFamily: FONTS.latin, fontSize: 118, lineHeight: 150, fontWeight: 400, color: WHITE, textAlign: 'center', letterSpacing: 10,
  }, hero, { fitMin: 44 }));
  const tw = textUnits(title) * 59;
  const sw = subtitle ? textUnits(subtitle) * 20 : 0;
  const group = Math.min(Math.max(tw, sw, 200), 960);
  const barX = Math.round((1280 - (group + 40)) / 2);
  root.append(shape(barX, y0 + 206, 12, 104, { background: WHITE, borderRadius: 3 }));
  root.append(txt({ x: barX + 40, y: y0 + 196, w: group + 28, h: 72 }, {
    fontSize: 56, lineHeight: 72, fontWeight: 700, color: WHITE, letterSpacing: 3,
  }, title, { fitMin: 30 }));
  if (subtitle) {
    root.append(txt({ x: barX + 42, y: y0 + 282, w: group + 28, h: 30 }, {
      fontSize: 19, lineHeight: 30, color: 'rgba(255,255,255,0.92)', letterSpacing: 1,
    }, subtitle, { fitMin: 13 }));
  }
}

function buildCover(s) {
  const root = slideRoot('dark');
  heroBlock(root, s);
  if (s.kicker) {
    root.append(txt({ x: 72, y: 660, w: 760, h: 24 }, {
      fontSize: 14, lineHeight: 24, color: 'rgba(255,255,255,0.78)', letterSpacing: 1.5,
    }, s.kicker, { fitMin: 11 }));
  }
  if (s.date) {
    root.append(txt({ x: 868, y: 660, w: 340, h: 24 }, {
      fontFamily: FONTS.latin, fontSize: 14, lineHeight: 24, color: 'rgba(255,255,255,0.78)', textAlign: 'right', letterSpacing: 1,
    }, s.date, { fitMin: 11 }));
  }
  return { el: root, units: [] };
}

function buildClosing(s) {
  const root = slideRoot('dark');
  heroBlock(root, { hero: s.hero || 'THANK YOU', title: s.title, subtitle: s.subtitle });
  return { el: root, units: [] };
}

function buildAgenda(s) {
  const root = slideRoot('dark');
  const items = s.items.slice(0, 8);
  root.append(txt({ x: 0, y: 118, w: 1280, h: 26 }, {
    fontFamily: FONTS.latin, fontSize: 15, lineHeight: 26, color: 'rgba(255,255,255,0.8)', textAlign: 'center', letterSpacing: 8,
  }, 'CONTENTS'));
  root.append(txt({ x: 80, y: 146, w: 1120, h: 92 }, {
    fontSize: 68, lineHeight: 92, fontWeight: 700, color: WHITE, textAlign: 'center', letterSpacing: 12,
  }, s.title || '目錄', { fitMin: 36 }));
  root.append(shape(610, 252, 60, 4, { background: WHITE, borderRadius: 2 }));
  const L = agendaLayout(items);
  items.forEach((text, i) => {
    const col = i % L.cols;
    const row = Math.floor(i / L.cols);
    const x = L.x0 + col * (L.colW + L.gap);
    const y = L.y0 + row * L.pitch + Math.round((L.pitch - L.lh) / 2);
    root.append(txt({ x, y, w: L.numW - 6, h: L.lh }, {
      fontFamily: FONTS.latin, fontSize: L.numFs, lineHeight: L.lh, color: WHITE,
    }, pad2(i + 1)));
    root.append(txt({ x: x + L.numW, y, w: L.textW, h: L.lh }, {
      fontSize: L.fs, lineHeight: L.lh, fontWeight: 700, color: WHITE, letterSpacing: 2,
    }, text, { fitMin: 20 }));
  });
  return { el: root, units: [] };
}

function buildSection(s) {
  const root = slideRoot('dark');
  const noW = Math.max(120, Math.ceil(textUnits(s.no) * 150) + 24);
  const tw = Math.min(700, Math.max(textUnits(s.title) * 66, s.subtitle ? textUnits(s.subtitle) * 20 : 0, 200));
  const group = noW + 40 + tw;
  const x0 = Math.max(40, Math.round((1280 - group) / 2));
  root.append(txt({ x: x0, y: 372, w: noW, h: 170 }, {
    fontFamily: FONTS.latin, fontSize: 150, lineHeight: 170, color: WHITE, textAlign: 'right',
  }, s.no, { fitMin: 60 }));
  root.append(txt({ x: x0 + noW + 40, y: 396, w: Math.min(tw + 24, 1240 - (x0 + noW + 40)), h: 84 }, {
    fontSize: 62, lineHeight: 84, fontWeight: 700, color: WHITE, letterSpacing: 4,
  }, s.title, { fitMin: 30 }));
  if (s.subtitle) {
    root.append(txt({ x: x0 + noW + 44, y: 488, w: Math.min(tw + 24, 1240 - (x0 + noW + 44)), h: 30 }, {
      fontSize: 19, lineHeight: 30, color: 'rgba(255,255,255,0.9)', letterSpacing: 1,
    }, s.subtitle, { fitMin: 13 }));
  }
  return { el: root, units: [] };
}

// ───────────────────────── 內容頁 ─────────────────────────
function header(root, title, tag, x0 = 0) {
  const tagW = tag ? Math.min(340, Math.max(80, Math.ceil(textUnits(tag) * 14) + 16)) : 0;
  // 有左側面板時（x0>0），標題與強調線都對齊右側內文區的左緣
  const titleX = x0 ? x0 + 36 : 92;
  const barX = x0 ? x0 + 36 : 46;
  const titleW = 1208 - titleX - (tag ? tagW + 24 : 0);
  root.append(txt({ x: titleX, y: 34, w: titleW, h: 48 }, {
    fontSize: 34, lineHeight: 48, fontWeight: 700, color: C.ink, letterSpacing: 1,
  }, title, { fitMin: THEME.MIN_FONT.title }));
  root.append(shape(barX, 92, 210, 6, { background: C.blue600 }));
  if (tag) {
    root.append(txt({ x: 1208 - tagW, y: 46, w: tagW, h: 24 }, {
      fontSize: 14, lineHeight: 24, color: C.muted, textAlign: 'right', letterSpacing: 1,
    }, tag, { fitMin: 11 }));
  }
}

function footer(root, unit, page, x0 = 0) {
  root.append(txt({ x: x0 + 72, y: LAYOUT.footerTop, w: 700 - x0, h: 20 }, {
    fontSize: 12, lineHeight: 20, color: C.muted, letterSpacing: 0.5,
  }, unit, { fitMin: 10 }));
  root.append(txt({ x: 1128, y: LAYOUT.footerTop, w: 80, h: 20 }, {
    fontFamily: FONTS.latin, fontSize: 12, lineHeight: 20, color: C.muted, textAlign: 'right',
  }, pad2(page), { fitMin: 10 }));
}

// ───────────────────────── 左側面板（content 的 side 版型） ─────────────────────────
function buildSide(b, rect, { scale, keep }) {
  const root = blockRoot(rect);
  const pad = 36;
  const innerW = SIDE_PANEL_W - pad * 2;
  let y = 64;
  if (b.kicker) {
    root.append(txt({ x: pad, y, w: innerW, h: 22 }, {
      fontSize: 14, lineHeight: 22, color: 'rgba(255,255,255,0.78)', letterSpacing: 2,
    }, String(b.kicker), { fitMin: 11 }));
    y += 22 + 14;
  }
  const kids = [];
  const tfs = fsz(30, scale, 20);
  const tlh = Math.round(tfs * 1.38);
  kids.push(txt(null, { fontSize: tfs, lineHeight: tlh, fontWeight: 700, color: '#FFFFFF' }, clampText(String(b.title ?? ''), Math.max(1, Math.floor(innerW / tfs)) * 4 - 0.5)));
  const lines = toLines(b.lines);
  if (lines.length) {
    const bar = h('div', { width: 44, height: 4, marginTop: 18, marginBottom: 18, background: 'rgba(255,255,255,0.85)', borderRadius: 2 });
    bar.dataset.dk = 'shape';
    kids.push(bar);
  }
  const fs = fsz(16, scale, THEME.MIN_FONT.body);
  const lh = Math.round(fs * 1.75);
  const shown = Math.min(keep, lines.length);
  lines.slice(0, shown).forEach((t, i) => kids.push(txt(null, { fontSize: fs, lineHeight: lh, color: 'rgba(255,255,255,0.93)', marginTop: i ? 10 : 0 }, t)));
  if (shown < lines.length) kids.push(txt(null, { fontSize: fs, lineHeight: lh, color: 'rgba(255,255,255,0.7)', marginTop: 10 }, moreLabel(lines.length - shown)));
  root.append(flow(pad, y, innerW, ...kids));
  return root;
}
const SIDE_DEF = { build: buildSide, units: (b) => toLines(b.lines).length };

function buildContent(s, ctx) {
  const hasSide = Boolean(s.side && typeof s.side === 'object');
  const root = slideRoot(hasSide ? 'side' : 'light');
  const x0 = hasSide ? SIDE_PANEL_W : 0;
  header(root, s.title, s.tag, x0);
  footer(root, ctx.unit, ctx.page, x0);
  const warnings = [];
  const units = [];
  if (hasSide) {
    const rect = { x: 0, y: 0, w: SIDE_PANEL_W, h: 680 };
    const sideBlock = { type: 'side', ...s.side };
    const total = SIDE_DEF.units(sideBlock);
    const el = SIDE_DEF.build(sideBlock, rect, { scale: 1, keep: total });
    root.append(el);
    units.push({ block: sideBlock, blockIndex: 0, def: SIDE_DEF, rect, total, current: el });
  }
  const blocks = Array.isArray(s.blocks) ? s.blocks : [];
  const { cols, rows, placements, errors } = placeBlocks(blocks, s.cols, s.rows);
  errors.forEach((e) => warnings.push({ type: 'invalid', detail: e }));
  const bodyBottom = s.note ? LAYOUT.bodyBottom : LAYOUT.bodyBottom + 4;
  const areaX = hasSide ? SIDE_PANEL_W + 36 : LAYOUT.marginX;
  const area = { x: areaX, y: LAYOUT.bodyTop, w: 1280 - LAYOUT.marginX - areaX, h: bodyBottom - LAYOUT.bodyTop };
  const colTracks = splitTrack(area.w, cols, LAYOUT.gap);
  const rowTracks = splitTrack(area.h, rows, LAYOUT.gap);
  blocks.forEach((b, i) => {
    const def = b && BLOCKS[b.type];
    if (!def) { warnings.push({ block: i + 1, type: 'invalid', detail: `未知的區塊類型 ${JSON.stringify(b?.type)}` }); return; }
    const rect = cellRect(area, colTracks, rowTracks, placements[i]);
    const total = def.units(b);
    const el = def.build(b, rect, { scale: 1, keep: total });
    root.append(el);
    units.push({ block: b, blockIndex: i + 1, def, rect, total, current: el });
  });
  if (s.note) {
    root.append(txt({ x: areaX, y: LAYOUT.noteTop, w: area.w, h: LAYOUT.noteHeight }, {
      fontSize: 12, lineHeight: 20, color: C.muted,
    }, s.note, { fitMin: 11 }));
  }
  return { el: root, units, warnings };
}

/** 建一張投影片；回傳 { el, units, warnings }（warnings 為建構期就知道的規格問題） */
export function buildSlide(slide, ctx) {
  switch (slide.kind) {
    case 'cover': return { ...buildCover(slide), warnings: [] };
    case 'agenda': return { ...buildAgenda(slide), warnings: [] };
    case 'section': return { ...buildSection(slide), warnings: [] };
    case 'closing': return { ...buildClosing(slide), warnings: [] };
    case 'content': return buildContent(slide, ctx);
    default: return { el: slideRoot('light'), units: [], warnings: [{ type: 'invalid', detail: `未知的投影片類型 ${JSON.stringify(slide?.kind)}` }] };
  }
}

