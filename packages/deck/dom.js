// DOM 工廠：所有投影片元素都經 h() 建立，帶完整 inline style 重設，不寫 class、不依賴外部 CSS。
// 規則（見 packages/deck/README.md「開發與驗證」的 DOM 規則）：
// - 只用 div／span／img／svg；不用 p／h1／ul／table／button／input
// - 不用 text-overflow／line-clamp／filter／blend／CSS 漸層當背景／陰影／旋轉文字
// - 會輸出到 PPTX 的元素帶 data-dk 角色：shape｜poly｜text｜table｜row｜cell
import { THEME, COLORS as C } from './theme.js';
import { backgroundUrl } from './backgrounds.js';

const { SLIDE, FONTS } = THEME;
const SVG_NS = 'http://www.w3.org/2000/svg';

const PX_PROPS = new Set([
  'left', 'top', 'right', 'bottom', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
  'fontSize', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom',
  'marginTop', 'marginLeft', 'marginRight', 'marginBottom', 'borderRadius',
]);

const RESET = { boxSizing: 'border-box', margin: '0', padding: '0', border: '0' };

function normalize(style) {
  const out = {};
  for (const [k, v] of Object.entries(style || {})) {
    if (v == null) continue;
    out[k] = typeof v === 'number' && PX_PROPS.has(k) ? `${v}px` : v;
  }
  return out;
}

/** 唯一的元素工廠：div／span／img */
export function h(tag, style, ...kids) {
  const el = document.createElement(tag);
  Object.assign(el.style, RESET, normalize(style));
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
  return el;
}

/** 絕對定位的 div；role 是 PPTX 角色標記（可為 null） */
export function abs(role, x, y, w, hh, style, ...kids) {
  const el = h('div', { position: 'absolute', left: x, top: y, width: w, height: hh, ...style }, ...kids);
  if (role) el.dataset.dk = role;
  return el;
}

/** 實色形狀（矩形／圓角矩形／圓）：背景色、圓角、框線都由 computed style 讀 */
export function shape(x, y, w, hh, style) {
  return abs('shape', x, y, w, hh, style);
}

/**
 * 水平線（實線或虛線）。DOM 用上框線畫；PPTX 轉成原生的線段物件（dashType 可編輯）。
 * 實線的細分隔線也可以直接用 shape(x, y, w, 1, { background })；需要虛線時才用這個。
 */
export function hline(x, y, w, thick, color, dashed = false) {
  const el = abs('shape', x, y, w, thick, { borderTop: `${thick}px ${dashed ? 'dashed' : 'solid'} ${color}` });
  el.dataset.dkLine = '1';
  return el;
}

/**
 * 字距只給「純中文」或「純英數」的字串。
 * html2canvas 對有字距的文字逐字畫，每個字用自己的字框頂端加主字型的基線；中英混排時英數字與中文字的
 * 字框高度不同，英數字會整排下沉。所以中英混排的字串不加字距（畫面與 PDF 一致）。
 */
export function safeLetterSpacing(text, px) {
  const s = String(text ?? '');
  const mixed = /[\u2e80-\uffff]/.test(s) && /[A-Za-z0-9]/.test(s);
  return mixed ? null : px;
}

/**
 * 文字容器。pos 有給＝絕對定位；pos 為 null＝普通流（高度由瀏覽器依行數決定）。
 * opts.fitMin：單行文字，放不下時先縮字（下限 fitMin px），還放不下就截斷加「…」。
 */
export function txt(pos, style, content, opts = {}) {
  const base = {
    whiteSpace: opts.fitMin ? 'nowrap' : 'normal',
    overflowWrap: 'anywhere',
    wordBreak: 'normal',
    ...style,
  };
  if (style.letterSpacing && typeof content === 'string') base.letterSpacing = safeLetterSpacing(content, style.letterSpacing);
  let el;
  if (pos) {
    el = abs('text', pos.x, pos.y, pos.w, pos.h, base, content);
  } else {
    el = h('div', base, content);
    el.dataset.dk = 'text';
  }
  if (opts.fitMin) el.dataset.fitLine = String(opts.fitMin);
  return el;
}

/** 多邊形（DOM 用 inline SVG 畫；PPTX 用自訂幾何）；points 的座標是 0–100 的比例空間 */
export function poly(x, y, w, hh, points, fill) {
  const wrap = abs('poly', x, y, w, hh, {});
  wrap.dataset.dkPoints = points;
  wrap.dataset.dkFill = fill;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(hh));
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.display = 'block';
  svg.style.position = 'absolute';
  svg.style.left = '0px';
  svg.style.top = '0px';
  const p = document.createElementNS(SVG_NS, 'polygon');
  p.setAttribute('points', points);
  p.setAttribute('fill', fill);
  svg.append(p);
  wrap.append(svg);
  return wrap;
}

/** 投影片根元素：固定 1280×720，明確重設所有會繼承的文字屬性；背景圖是第一個子元素（轉 PPTX 時走母片） */
export function slideRoot(bg) {
  const root = h('div', {
    position: 'relative',
    width: SLIDE.width,
    height: SLIDE.height,
    overflow: 'hidden',
    background: '#FFFFFF',
    fontFamily: FONTS.cjk,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 400,
    fontStyle: 'normal',
    color: C.text,
    textAlign: 'left',
    letterSpacing: 'normal',
    textTransform: 'none',
    whiteSpace: 'normal',
    wordBreak: 'normal',
    overflowWrap: 'anywhere',
    // 關掉全形標點的相鄰擠壓：html2canvas 逐字畫完整字形，不關的話「：【」會疊字
    textSpacingTrim: 'space-all',
  });
  root.dataset.slide = '1';
  root.dataset.bg = bg;
  const img = h('img', {
    position: 'absolute', left: 0, top: 0, width: SLIDE.width, height: SLIDE.height, display: 'block', maxWidth: 'none',
  });
  img.alt = '';
  img.draggable = false;
  img.src = backgroundUrl(bg);
  root.append(img);
  root._bgImg = img;
  return root;
}

/** 讀 px 數值的小工具 */
export const px = (n) => `${n}px`;
