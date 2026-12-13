// 驗收用量測（只在示範頁用）：每張投影片每個帶標記的元素都要落在 0–1280×0–720 內，
// 且同一張投影片內不同區塊的文字框互不相交。回傳違規清單（空陣列＝通過）。
import { localRect } from '../fit.js';

function blockOf(el, slideEl) {
  let cur = el;
  while (cur && cur !== slideEl) {
    if (cur.dataset && cur.dataset.fit === '1' && cur.parentElement === slideEl) return cur;
    cur = cur.parentElement;
  }
  return null;
}

export function auditSlides(slideEls) {
  const problems = [];
  const stats = { slides: slideEls.length, marked: 0, textBoxes: 0 };
  slideEls.forEach((slideEl, si) => {
    const texts = [];
    slideEl.querySelectorAll('[data-dk]').forEach((el) => {
      const r = localRect(el, slideEl);
      stats.marked += 1;
      if (r.x < -0.5 || r.y < -0.5 || r.x + r.w > 1280.5 || r.y + r.h > 720.5) {
        problems.push(`第 ${si + 1} 張：${el.dataset.dk} 超出頁面 (${r.x.toFixed(1)},${r.y.toFixed(1)},${r.w.toFixed(1)}×${r.h.toFixed(1)})`);
      }
      if (el.dataset.dk === 'text' && el.textContent.trim()) {
        stats.textBoxes += 1;
        // 文字框以「實際文字占的範圍」量：用 Range 取聯集，避免寬度很大的容器造成誤報
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects());
        const o = slideEl.getBoundingClientRect();
        const k = o.width / 1280;
        if (rects.length) {
          const l = Math.min(...rects.map((q) => q.left));
          const t = Math.min(...rects.map((q) => q.top));
          const rr = Math.max(...rects.map((q) => q.right));
          const b = Math.max(...rects.map((q) => q.bottom));
          const box = { x: (l - o.left) / k, y: (t - o.top) / k, w: (rr - l) / k, h: (b - t) / k };
          texts.push({ el, box, block: blockOf(el, slideEl), text: el.textContent.slice(0, 16) });
          if (el.scrollWidth > el.clientWidth + 1) problems.push(`第 ${si + 1} 張：文字寬度超出容器「${el.textContent.slice(0, 20)}」`);
          if (box.x < -0.5 || box.y < -0.5 || box.x + box.w > 1280.5 || box.y + box.h > 720.5) {
            problems.push(`第 ${si + 1} 張：文字超出頁面「${el.textContent.slice(0, 20)}」`);
          }
        }
      }
    });
    for (let i = 0; i < texts.length; i += 1) {
      for (let j = i + 1; j < texts.length; j += 1) {
        const a = texts[i]; const b = texts[j];
        const ix = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
        const iy = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
        if (ix > 1 && iy > 1) {
          problems.push(`第 ${si + 1} 張：文字框重疊「${a.text}」×「${b.text}」(${ix.toFixed(1)}×${iy.toFixed(1)})`);
        } else if (ix > -3 && iy > 2 && a.block && a.block === b.block) {
          // 同一區塊內左右相鄰、空隙不到 3px（視覺上黏在一起）也算問題
          problems.push(`第 ${si + 1} 張：文字相碰（間距 ${(-ix).toFixed(1)}px）「${a.text}」×「${b.text}」`);
        }
      }
    }
  });
  return { problems, stats };
}

/** 校正用：每個文字容器的位置、字級、行高（slide 座標） */
export function dumpTexts(slideEls) {
  const out = [];
  slideEls.forEach((slideEl, si) => {
    slideEl.querySelectorAll('[data-dk="text"],[data-dk="cell"]').forEach((el) => {
      if (!el.textContent.trim()) return;
      const cs = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const o = slideEl.getBoundingClientRect();
      const k = o.width / 1280;
      const rects = Array.from(range.getClientRects());
      if (!rects.length) return;
      const l = Math.min(...rects.map((q) => q.left)); const t = Math.min(...rects.map((q) => q.top));
      const r = Math.max(...rects.map((q) => q.right)); const b = Math.max(...rects.map((q) => q.bottom));
      out.push({
        slide: si + 1, text: el.textContent.slice(0, 20), role: el.dataset.dk,
        x: (l - o.left) / k, y: (t - o.top) / k, w: (r - l) / k, h: (b - t) / k,
        fs: parseFloat(cs.fontSize), lh: parseFloat(cs.lineHeight), align: cs.textAlign, weight: cs.fontWeight,
        family: cs.fontFamily.slice(0, 12), color: cs.color,
      });
    });
  });
  return out;
}
