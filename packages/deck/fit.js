// 掛上 DOM 之後的「量測→縮字→截斷」。DOM 是唯一的排版來源：這裡只讀瀏覽器排好的結果。
//
// 兩層：
// 1. 單行文字（標題、KPI 數字、圖表標籤…，帶 data-fit-line）：先逐 px 縮字到下限，還放不下就截斷加「…」。
// 2. 區塊（帶 data-fit 的根元素）：內容超出格子就整塊重建——先逐級縮字（0.94→0.7，各字級有下限），
//    還放不下就從尾端移除項目並補一行「…另 n 項」。每次重建都重新量測。
// 所有縮字／截斷都記進 warnings。

const SCALES = [1, 0.94, 0.88, 0.82, 0.76, 0.7];
const TOL = 0.75;

/** 元素相對於投影片根元素的矩形（已除掉外層縮放，示範頁預覽用 transform 縮小時也量得準） */
export function localRect(el, root) {
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  const k = o.width / 1280 || 1;
  return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
}

function sliceChars(str, n) {
  return Array.from(str).slice(0, n).join('').trimEnd();
}

/** 單行文字放不下：先縮字，再截斷。回傳 { shrunk, trimmed } */
export function fitLineEl(el) {
  const min = Number(el.dataset.fitLine);
  const cs = getComputedStyle(el);
  const base = parseFloat(cs.fontSize);
  const ls = parseFloat(cs.letterSpacing) || 0;
  const over = () => el.scrollWidth > el.clientWidth + 0.5;
  let fs = base;
  let shrunk = false;
  while (over() && fs > min) {
    fs -= 1;
    el.style.fontSize = `${fs}px`;
    if (ls) el.style.letterSpacing = `${(ls * fs) / base}px`;
    shrunk = true;
  }
  let trimmed = false;
  if (over()) {
    const full = el.textContent;
    const len = Array.from(full).length;
    let lo = 0;
    let hi = len;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      el.textContent = `${sliceChars(full, mid)}…`;
      if (over()) hi = mid - 1; else lo = mid;
    }
    el.textContent = `${sliceChars(full, lo)}…`;
    trimmed = true;
  }
  return { shrunk, trimmed, text: el.textContent, size: fs };
}

/** 處理 scope 底下所有 data-fit-line（可排除已被區塊處理的）；回傳警告（不含 slide／block 編號） */
function fitLines(scope, filter) {
  const out = [];
  scope.querySelectorAll('[data-fit-line]').forEach((el) => {
    if (filter && !filter(el)) return;
    const before = el.textContent;
    const r = fitLineEl(el);
    if (r.trimmed) out.push({ type: 'trimmed', detail: `單行文字過長，已截斷：「${before.slice(0, 24)}」` });
    else if (r.shrunk) out.push({ type: 'shrunk', detail: `單行文字已縮到 ${r.size}px：「${before.slice(0, 24)}」` });
  });
  return out;
}

/** 區塊內容是否超出它的格子（含內部帶 data-fit 的子格）。回傳第一個違規的描述或 null */
export function overflowOf(block, root) {
  const regions = [block, ...block.querySelectorAll('[data-fit]')];
  for (const region of regions) {
    const rr = localRect(region, root);
    for (const d of region.querySelectorAll('[data-dk]')) {
      const r = localRect(d, root);
      if (r.x < rr.x - TOL || r.y < rr.y - TOL || r.x + r.w > rr.x + rr.w + TOL || r.y + r.h > rr.y + rr.h + TOL) {
        return `${d.dataset.dk} 超出格子 (${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)}×${Math.round(r.h)}) ⊄ (${Math.round(rr.x)},${Math.round(rr.y)},${Math.round(rr.w)}×${Math.round(rr.h)})`;
      }
      if (d.dataset.dk === 'text' || d.dataset.dk === 'cell') {
        if (d.scrollWidth > d.clientWidth + 1) return `${d.dataset.dk} 文字寬度超出`;
      }
    }
  }
  return null;
}

/** valign:'middle'：內容比格子矮時，整體往下移到垂直置中（只移動區塊根元素的直接子元素，它們都是絕對定位） */
function applyValign(el, root, rect) {
  const base = localRect(el, root);
  let top = Infinity;
  let bottom = 0;
  el.querySelectorAll('[data-dk]').forEach((d) => {
    const r = localRect(d, root);
    top = Math.min(top, r.y - base.y);
    bottom = Math.max(bottom, r.y - base.y + r.h);
  });
  if (!Number.isFinite(top)) return;
  const offset = Math.floor((rect.h - (bottom - top)) / 2) - Math.max(0, top);
  if (offset < 1) return;
  Array.from(el.children).forEach((c) => { c.style.top = `${(parseFloat(c.style.top) || 0) + offset}px`; });
}

/** 重建一個區塊直到放得下 */
function fitUnit(unit, root, push) {
  const attempt = (scale, keep, relax = false) => {
    const el = unit.def.build(unit.block, unit.rect, { scale, keep });
    unit.current.replaceWith(el);
    unit.current = el;
    const lineWarns = fitLines(el);
    if (relax) unit.def.relax(el);
    if (unit.block.valign === 'middle') applyValign(el, root, unit.rect);
    return { ok: !overflowOf(el, root), lineWarns };
  };
  const buildWarns = () => (unit.current._dkWarnings || []).forEach((w) => push({ block: unit.blockIndex, ...w }));
  let res;
  for (const scale of SCALES) {
    res = attempt(scale, unit.total);
    // 放不下時，先試「換行的列收緊上下內距」（區塊自己決定怎麼收），再考慮縮字
    if (!res.ok && unit.def.relax) res = attempt(scale, unit.total, true);
    if (res.ok) {
      if (scale < 1) push({ block: unit.blockIndex, type: 'shrunk', detail: `${unit.block.type} 縮字到 ${Math.round(scale * 100)}%` });
      res.lineWarns.forEach((w) => push({ block: unit.blockIndex, ...w }));
      buildWarns();
      return;
    }
  }
  const minScale = SCALES[SCALES.length - 1];
  for (let keep = unit.total - 1; keep >= 0; keep -= 1) {
    res = attempt(minScale, keep);
    if (res.ok) {
      push({ block: unit.blockIndex, type: 'shrunk', detail: `${unit.block.type} 縮字到 ${Math.round(minScale * 100)}%` });
      push({ block: unit.blockIndex, type: 'trimmed', detail: `${unit.block.type} 只保留前 ${keep}／${unit.total} 項，其餘收成「…另 n 項」` });
      res.lineWarns.forEach((w) => push({ block: unit.blockIndex, ...w }));
      buildWarns();
      return;
    }
  }
  buildWarns();
  push({ block: unit.blockIndex, type: 'invalid', detail: `${unit.block.type} 縮到下限仍放不下（${overflowOf(unit.current, root) || '未知'}）` });
}

/** 對一張已掛載的投影片做量測與調整；回傳警告陣列（含 slide 編號，1 起算） */
export function fitSlide(built, slideNo) {
  const warnings = [];
  const push = (w) => warnings.push({ slide: slideNo, ...w });
  built.warnings.forEach((w) => push(w));
  fitLines(built.el, (el) => !el.closest('[data-fit]')).forEach(push);
  built.units.forEach((u) => fitUnit(u, built.el, push));
  return warnings;
}
