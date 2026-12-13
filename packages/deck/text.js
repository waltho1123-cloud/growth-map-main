// 純函式：字寬估算、截斷、分頁、數字格式。單元的組版程式與套件內部共用；不依賴 DOM。

/** 單一字元的估算寬度（單位＝一個全形字）：全形 1、半形約 0.55、空白 0.3 */
export function charUnits(ch) {
  const c = ch.codePointAt(0);
  if (c === 0x20 || c === 0xa0) return 0.3;
  if (c < 0x250) return 0.55;
  return 1;
}

/** 字串寬度估算（全形 1、半形約 0.55）；乘上字級 px 約等於像素寬 */
export function textUnits(s) {
  let u = 0;
  for (const ch of String(s ?? '')) u += charUnits(ch);
  return u;
}

let measureCtx = null;
/** 實際文字寬度（瀏覽器內用 canvas 量，字型與樣式同 CSS；沒有 document 時退回 textUnits 估算） */
export function measureTextWidth(text, { fontSize, fontWeight = 400, fontFamily = 'sans-serif' }) {
  const s = String(text ?? '');
  if (typeof document === 'undefined') return textUnits(s) * fontSize;
  try {
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    return measureCtx.measureText(s).width;
  } catch {
    return textUnits(s) * fontSize;
  }
}

/** 超過 maxUnits 就截斷並加「…」（「…」本身算 1） */
export function clampText(s, maxUnits) {
  const str = String(s ?? '');
  if (textUnits(str) <= maxUnits) return str;
  let out = '';
  let u = 0;
  for (const ch of str) {
    const w = charUnits(ch);
    if (u + w + 1 > maxUnits) break;
    out += ch;
    u += w;
  }
  return `${out.trimEnd()}…`;
}

/** 項目超過 maxItems 時，保留前 maxItems-1 項並把其餘收成一行「…另 n 項」 */
export function clampLines(lines, maxItems, moreLabel = (n) => `…另 ${n} 項`) {
  const arr = Array.from(lines || []);
  const cap = Math.max(1, Math.floor(maxItems));
  if (arr.length <= cap) return arr;
  return [...arr.slice(0, cap - 1), moreLabel(arr.length - (cap - 1))];
}

/** 依每頁列數分頁；perPage 小於 1 時視為 1；空陣列回傳 [] */
export function paginate(rows, perPage) {
  const arr = Array.from(rows || []);
  const n = Math.max(1, Math.floor(perPage) || 1);
  const pages = [];
  for (let i = 0; i < arr.length; i += n) pages.push(arr.slice(i, i + n));
  return pages;
}

/**
 * 軸刻度：回傳 { min, max, step, ticks }，ticks 為 min..max 的等距刻度（含兩端）。
 * integer=true（資料全是整數）：間距必為整數（至少 1），不出現 0.5／2.5 這類小數刻度（25、250 這類整數間距照常可用）；全為 0 時只有 0 與 1。
 */
export function niceScale(minVal, maxVal, wantedTicks = 4, forcedMax, integer = false) {
  let lo = Math.min(0, Number.isFinite(minVal) ? minVal : 0);
  let hi = Number.isFinite(forcedMax) ? forcedMax : (Number.isFinite(maxVal) ? maxVal : 0);
  if (Number.isFinite(forcedMax) === false && hi <= lo) hi = lo + 1;
  if (hi <= lo) hi = lo + 1;
  const rough = (hi - lo) / wantedTicks;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const stepNorm = [1, 2, 2.5, 5, 10].find((s) => s >= norm - 1e-9 && (!integer || Number.isInteger(s * mag))) || 10;
  let step = stepNorm * mag;
  if (integer && step < 1) step = 1;
  const max = Number.isFinite(forcedMax) ? forcedMax : Math.ceil(hi / step - 1e-9) * step;
  const min = lo < 0 ? Math.floor(lo / step + 1e-9) * step : 0;
  const ticks = [];
  for (let v = min; v <= max + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  return { min, max, step, ticks };
}

function trimZeros(s) {
  return s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

/** 圖表與 KPI 的數字簡寫：1234 → 1,234；12 萬／3.4 億；小數最多 digits 位 */
export function compactNumber(n, digits = 1) {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${trimZeros((n / 1e8).toFixed(digits))} 億`;
  if (abs >= 1e5) return `${trimZeros((n / 1e4).toFixed(digits))} 萬`;
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return trimZeros(n.toFixed(digits));
}

/** 軸／標籤用的數字字串（percent 加 %） */
export function formatAxisValue(v, format) {
  const s = compactNumber(v, 1);
  return format === 'percent' ? `${s}%` : s;
}

/** 長條圖刻度與數值的數字字串：compact=false 時一律寫完整數字加千分位（小數最多 1 位），不縮寫成萬／億 */
export function formatBarNumber(v, format, compact = true) {
  if (compact !== false) return formatAxisValue(v, format);
  if (!Number.isFinite(v)) return '—';
  return `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })}${format === 'percent' ? '%' : ''}`;
}

/**
 * 同一張圖共用的數字寫法（座標軸刻度、所有數值標籤、目標線都傳進來一起決定）：
 * - 縮寫（compact，預設）：依所有數字的最大絕對值決定單位——≥1 億全部以億、≥10 萬全部以萬；
 *   小數位數整張圖一個：換算後都是整數 → 0 位，否則 1 位；若最小的非 0 絕對值在該位數會變成 0，就加位數到有兩位有效數字（上限 3 位）；
 *   上限 3 位仍做不到，整張圖都不縮寫（不逐值回退）。
 * - 完整數字（compact=false，或上面不縮寫）：千分位，小數位數同樣整張圖一個（全是整數 0 位，否則 1 位，小值會加位數，上限 3 位）。
 * 傳入 ticks 時，回傳函式多一個 .tick：同單位、但小數位數只由刻度本身決定（整數間距 → 0 位）。
 * 0 一律寫「0」（不帶單位與小數）。percent 在數字後加 %。
 */
export function makeNumberFormatter(values, { format = 'number', compact = true, ticks } = {}) {
  const finite = (values || []).filter(Number.isFinite);
  const pct = format === 'percent' ? '%' : '';
  const maxAbs = Math.max(0, ...finite.map(Math.abs));
  const digitsFor = (div) => {
    const sc = finite.map((v) => v / div);
    let d = sc.every((v) => Math.abs(v - Math.round(v)) < 1e-9) ? 0 : 1;
    const nz = sc.filter((v) => v !== 0).map(Math.abs);
    if (!nz.length) return { d, ok: true };
    const mn = Math.min(...nz);
    if (Number(mn.toFixed(d)) !== 0) return { d, ok: true };
    while (d < 3 && mn * 10 ** d < 10) d += 1;
    return { d, ok: mn * 10 ** d >= 10 };
  };
  const fixed = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  let unit = null;
  if (compact !== false) {
    const cand = maxAbs >= 1e8 ? { div: 1e8, name: '億' } : maxAbs >= 1e5 ? { div: 1e4, name: '萬' } : null;
    if (cand) {
      const r = digitsFor(cand.div);
      if (r.ok) unit = { ...cand, d: r.d };
    }
  }
  const full = digitsFor(1).d;
  const make = (dUnit, dFull) => (v) => {
    if (!Number.isFinite(v)) return '—';
    if (v === 0) return `0${pct}`;
    if (unit) return `${fixed(v / unit.div, dUnit)} ${unit.name}${pct}`;
    return `${fixed(v, dFull)}${pct}`;
  };
  const f = make(unit ? unit.d : 0, full);
  // 座標軸刻度：與數值標籤同單位，但小數位數只看刻度本身（整數間距 → 0 位）
  if (Array.isArray(ticks)) {
    const tk = ticks.filter(Number.isFinite);
    const digitsOf = (div) => {
      const sc = tk.map((v) => v / div);
      if (sc.every((v) => Math.abs(v - Math.round(v)) < 1e-9)) return 0;
      for (let d = 1; d <= 3; d += 1) if (sc.every((v) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6)) return d;
      return 3;
    };
    f.tick = make(unit ? digitsOf(unit.div) : 0, digitsOf(1));
  } else f.tick = f;
  return f;
}
