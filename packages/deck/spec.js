// 規格檢查：validateDeck 回傳錯誤清單（空陣列＝合法）。純函式，不碰 DOM。

export const SLIDE_KINDS = ['cover', 'agenda', 'section', 'content', 'closing'];
export const BLOCK_TYPES = [
  'cards', 'kpis', 'table', 'bars', 'panel', 'callout', 'text',
  'facts', 'empty', 'waterfall', 'steps', 'quadrants', 'pillars', 'progress', 'tree', 'matrix',
];
const TONES4 = ['primary', 'dark', 'light', 'charcoal'];

const isStr = (v) => typeof v === 'string';
const isArr = Array.isArray;

function checkBlock(b, where, errs) {
  if (!b || typeof b !== 'object') { errs.push(`${where}：區塊不是物件`); return; }
  if (!BLOCK_TYPES.includes(b.type)) { errs.push(`${where}：未知的區塊類型 ${JSON.stringify(b.type)}`); return; }
  for (const k of ['col', 'row', 'colSpan', 'rowSpan']) {
    if (b[k] != null && !(Number.isInteger(b[k]) && b[k] >= 1)) errs.push(`${where}：${k} 必須是 ≥1 的整數`);
  }
  if (b.valign != null && !['top', 'middle'].includes(b.valign)) errs.push(`${where}：valign 只能是 'top' 或 'middle'`);
  switch (b.type) {
    case 'cards':
      if (!isArr(b.items)) errs.push(`${where}：cards.items 必須是陣列`);
      else b.items.forEach((it, i) => { if (!it || !isStr(it.title)) errs.push(`${where}：cards.items[${i}].title 必須是字串`); });
      if (b.columns != null && ![1, 2, 3].includes(b.columns)) errs.push(`${where}：cards.columns 只能是 1、2、3`);
      break;
    case 'kpis':
      if (!isArr(b.items)) errs.push(`${where}：kpis.items 必須是陣列`);
      else b.items.forEach((it, i) => {
        if (!it || !isStr(it.value) || !isStr(it.label)) errs.push(`${where}：kpis.items[${i}] 需要字串 value 與 label`);
      });
      break;
    case 'table':
      if (!isArr(b.columns) || b.columns.length === 0) errs.push(`${where}：table.columns 必須是非空陣列`);
      if (!isArr(b.rows)) errs.push(`${where}：table.rows 必須是陣列`);
      else if (isArr(b.columns)) {
        b.rows.forEach((r, i) => {
          if (!isArr(r)) errs.push(`${where}：table.rows[${i}] 必須是陣列`);
          else if (r.length > b.columns.length) errs.push(`${where}：table.rows[${i}] 的欄數(${r.length})多於 columns(${b.columns.length})`);
        });
      }
      break;
    case 'bars':
      if (b.axisUnit != null && !isStr(b.axisUnit)) errs.push(`${where}：bars.axisUnit 必須是字串`);
      if (b.compactAxis != null && typeof b.compactAxis !== 'boolean') errs.push(`${where}：bars.compactAxis 必須是 true 或 false`);
      if (!isArr(b.categories)) errs.push(`${where}：bars.categories 必須是陣列`);
      if (!isArr(b.series)) errs.push(`${where}：bars.series 必須是陣列`);
      else b.series.forEach((s, i) => {
        if (!s || !isArr(s.values)) errs.push(`${where}：bars.series[${i}].values 必須是陣列`);
        else if (isArr(b.categories) && s.values.length !== b.categories.length) errs.push(`${where}：bars.series[${i}].values 長度與 categories 不同`);
        else if (s.values.some((v) => !Number.isFinite(v))) errs.push(`${where}：bars.series[${i}].values 含非數字`);
      });
      break;
    case 'panel':
    case 'text':
      if (!isArr(b.lines)) errs.push(`${where}：${b.type}.lines 必須是字串陣列`);
      break;
    case 'callout':
      if (!(isStr(b.text) || isArr(b.text))) errs.push(`${where}：callout.text 必須是字串或字串陣列`);
      break;
    case 'facts':
      if (!isArr(b.items)) errs.push(`${where}：facts.items 必須是陣列`);
      else b.items.forEach((it, i) => {
        if (!it || !isStr(it.label)) errs.push(`${where}：facts.items[${i}].label 必須是字串`);
        else if (!(isStr(it.value) || (isArr(it.value) && it.value.every(isStr)))) errs.push(`${where}：facts.items[${i}].value 必須是字串或字串陣列`);
      });
      if (b.columns != null && ![1, 2].includes(b.columns)) errs.push(`${where}：facts.columns 只能是 1 或 2`);
      break;
    case 'empty':
      if (!isStr(b.title)) errs.push(`${where}：empty.title 必須是字串`);
      break;
    case 'waterfall':
      if (b.axisUnit != null && !isStr(b.axisUnit)) errs.push(`${where}：waterfall.axisUnit 必須是字串`);
      if (!isArr(b.steps) || b.steps.length < 2 || b.steps.length > 14) errs.push(`${where}：waterfall.steps 必須是 2–14 項的陣列`);
      else b.steps.forEach((st, i) => {
        if (!st || !isStr(st.label) || !Number.isFinite(st.value) || !['base', 'delta', 'total'].includes(st.kind)) errs.push(`${where}：waterfall.steps[${i}] 需要字串 label、數字 value、kind（base／delta／total）`);
      });
      if (b.target != null && !(Number.isFinite(b.target.value) && isStr(b.target.label))) errs.push(`${where}：waterfall.target 需要數字 value 與字串 label`);
      break;
    case 'steps':
      if (!isArr(b.items) || b.items.length < 3 || b.items.length > 6) errs.push(`${where}：steps.items 必須是 3–6 項的陣列`);
      else b.items.forEach((it, i) => { if (!it || !isStr(it.title)) errs.push(`${where}：steps.items[${i}].title 必須是字串`); });
      break;
    case 'quadrants':
      if (!isArr(b.cells) || b.cells.length !== 4) errs.push(`${where}：quadrants.cells 必須剛好 4 格`);
      else b.cells.forEach((c, i) => {
        if (!c || !isStr(c.title)) errs.push(`${where}：quadrants.cells[${i}].title 必須是字串`);
        else if (c.tone != null && !TONES4.includes(c.tone)) errs.push(`${where}：quadrants.cells[${i}].tone 不合法`);
      });
      for (const k of ['xLabels', 'yLabels']) {
        if (b[k] != null && !(isArr(b[k]) && b[k].length === 2 && b[k].every(isStr))) errs.push(`${where}：quadrants.${k} 必須是 2 個字串`);
      }
      break;
    case 'pillars':
      if (!isArr(b.items) || b.items.length < 3 || b.items.length > 5) errs.push(`${where}：pillars.items 必須是 3–5 項的陣列`);
      else b.items.forEach((it, i) => {
        if (!it || !isStr(it.badge) || Array.from(it.badge).length < 1 || Array.from(it.badge).length > 3 || !isStr(it.title)) errs.push(`${where}：pillars.items[${i}] 需要 1–3 字的 badge 與字串 title`);
      });
      break;
    case 'progress':
      if (!isArr(b.items)) errs.push(`${where}：progress.items 必須是陣列`);
      else b.items.forEach((it, i) => {
        if (!it || !isStr(it.label) || !Number.isFinite(it.value) || !(Number.isFinite(it.max) && it.max > 0)) errs.push(`${where}：progress.items[${i}] 需要字串 label、數字 value、正數 max`);
      });
      break;
    case 'tree': {
      let count = 0;
      const walk = (n, path, depth) => {
        count += 1;
        if (!n || !isStr(n.label)) { errs.push(`${where}：tree 節點 ${path} 需要字串 label`); return; }
        if (n.badge != null && !isStr(n.badge)) errs.push(`${where}：tree 節點 ${path} 的 badge 必須是字串`);
        if (n.children != null) {
          if (!isArr(n.children)) { errs.push(`${where}：tree 節點 ${path} 的 children 必須是陣列`); return; }
          if (depth >= 8) { errs.push(`${where}：tree 超過 8 層`); return; }
          n.children.forEach((c, i) => walk(c, `${path}.${i}`, depth + 1));
        }
      };
      if (!b.root) errs.push(`${where}：tree.root 必須存在`); else walk(b.root, 'root', 1);
      if (count > 400) errs.push(`${where}：tree 節點超過 400 個`);
      break;
    }
    case 'matrix':
      if (!isStr(b.xLabel) || !isStr(b.yLabel)) errs.push(`${where}：matrix 需要字串 xLabel 與 yLabel`);
      if (!isArr(b.points)) errs.push(`${where}：matrix.points 必須是陣列`);
      else b.points.forEach((p, i) => {
        if (!p || !isStr(p.no) || !isStr(p.label)) errs.push(`${where}：matrix.points[${i}] 需要字串 no 與 label`);
        else if (!(Number.isFinite(p.x) && p.x >= 0 && p.x <= 1 && Number.isFinite(p.y) && p.y >= 0 && p.y <= 1)) errs.push(`${where}：matrix.points[${i}] 的 x、y 必須是 0–1 的數字`);
        else if (p.tone != null && !TONES4.includes(p.tone)) errs.push(`${where}：matrix.points[${i}].tone 不合法`);
      });
      if (b.quadrants != null && !(isArr(b.quadrants) && b.quadrants.length === 4 && b.quadrants.every(isStr))) errs.push(`${where}：matrix.quadrants 必須是 4 個字串`);
      for (const k of ['xDivider', 'yDivider']) {
        if (b[k] != null && !(Number.isFinite(b[k]) && b[k] > 0 && b[k] < 1)) errs.push(`${where}：matrix.${k} 必須在 0–1 之間`);
      }
      break;
    default:
  }
}

export function validateDeck(deck) {
  const errs = [];
  if (!deck || typeof deck !== 'object') return ['deck 不是物件'];
  if (!deck.meta || !isStr(deck.meta.unit) || !isStr(deck.meta.fileBase)) errs.push('meta.unit 與 meta.fileBase 必須是字串');
  if (!isArr(deck.slides)) { errs.push('slides 必須是陣列'); return errs; }
  if (deck.slides.length === 0) errs.push('slides 不可為空');
  deck.slides.forEach((s, i) => {
    const w = `slides[${i}]`;
    if (!s || typeof s !== 'object') { errs.push(`${w}：不是物件`); return; }
    if (!SLIDE_KINDS.includes(s.kind)) { errs.push(`${w}：未知的 kind ${JSON.stringify(s.kind)}`); return; }
    switch (s.kind) {
      case 'cover':
        if (!isStr(s.hero) || !isStr(s.title)) errs.push(`${w}：cover 需要字串 hero 與 title`);
        break;
      case 'agenda':
        if (!isArr(s.items) || s.items.length < 2 || s.items.length > 8) errs.push(`${w}：agenda.items 必須是 2–8 項的陣列`);
        else if (s.items.some((x) => !isStr(x))) errs.push(`${w}：agenda.items 必須全是字串`);
        break;
      case 'section':
        if (!isStr(s.no) || !isStr(s.title)) errs.push(`${w}：section 需要字串 no 與 title`);
        break;
      case 'closing':
        if (!isStr(s.title)) errs.push(`${w}：closing 需要字串 title`);
        break;
      case 'content':
        if (!isStr(s.title)) errs.push(`${w}：content 需要字串 title`);
        if (s.side != null) {
          if (!s.side || !isStr(s.side.title)) errs.push(`${w}：side 需要字串 title`);
          else {
            if (s.side.kicker != null && !isStr(s.side.kicker)) errs.push(`${w}：side.kicker 必須是字串`);
            if (s.side.lines != null && !(isArr(s.side.lines) && s.side.lines.every(isStr))) errs.push(`${w}：side.lines 必須是字串陣列`);
          }
        }
        if (!isArr(s.blocks)) errs.push(`${w}：content.blocks 必須是陣列`);
        else s.blocks.forEach((b, j) => checkBlock(b, `${w}.blocks[${j}]`, errs));
        for (const k of ['cols', 'rows']) {
          if (s[k] != null && (!isArr(s[k]) || s[k].length === 0 || s[k].some((n) => !(Number.isFinite(n) && n > 0)))) errs.push(`${w}：${k} 必須是正數陣列`);
        }
        break;
      default:
    }
  });
  return errs;
}
