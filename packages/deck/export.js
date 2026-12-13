// 匯出：renderDeck（掛載＋量測）、exportDeckPdf、exportDeckPptx、buildDeckPptxBlob。
// pptxgenjs／html2canvas-pro／jspdf 一律動態 import（按下匯出才載入）。
import { THEME } from './theme.js';
import { validateDeck } from './spec.js';
import { buildSlide } from './slides.js';
import { fitSlide } from './fit.js';

const { SLIDE } = THEME;

const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/**
 * 掛到畫面外（或指定容器），等字型與圖片就緒、跑完 fit 才 resolve。
 * 預設容器：body 底下 position:fixed、left:-20000 的 div（需要有版面，display:none 擷取不到）。
 */
export async function renderDeck(deck, options = {}) {
  if (!deck || typeof deck !== 'object' || !Array.isArray(deck.slides)) throw new Error('renderDeck：deck 規格不合法');
  const warnings = [];
  validateDeck(deck).forEach((e) => warnings.push({ slide: 0, type: 'invalid', detail: e }));

  let container = options.container;
  let ownContainer = false;
  if (!container) {
    container = document.createElement('div');
    container.setAttribute('aria-hidden', 'true');
    Object.assign(container.style, {
      position: 'fixed', left: '-20000px', top: '0px', width: `${SLIDE.width}px`, pointerEvents: 'none', textSpacingTrim: 'space-all',
    });
    document.body.append(container);
    ownContainer = true;
  }

  const built = deck.slides.map((s, i) => {
    try {
      return buildSlide(s, { unit: deck.meta?.unit || '', page: i + 1 });
    } catch (e) {
      warnings.push({ slide: i + 1, type: 'invalid', detail: `建構失敗：${e?.message || e}` });
      return buildSlide({ kind: '?' }, { unit: '', page: i + 1 });
    }
  });
  built.forEach((b) => container.append(b.el));

  if (document.fonts?.ready) await document.fonts.ready;
  await Promise.all(built.map((b) => (b.el._bgImg?.decode ? b.el._bgImg.decode().catch(() => {}) : null)));
  await tick();

  built.forEach((b, i) => { warnings.push(...fitSlide(b, i + 1)); });
  await tick();

  return {
    slides: built.map((b) => b.el),
    warnings,
    unmount() {
      if (ownContainer) container.remove();
      else built.forEach((b) => b.el.remove());
    },
  };
}

/** 匯出（掛載投影片、截圖或轉檔、移除）前後，視窗與捲動容器的捲動位置維持不變；成功、失敗、取消都會還原。 */
async function withScrollRestore(fn) {
  const se = typeof document !== 'undefined' ? document.scrollingElement : null;
  const saved = typeof window !== 'undefined' ? { x: window.scrollX, y: window.scrollY, left: se?.scrollLeft ?? 0, top: se?.scrollTop ?? 0 } : null;
  try {
    return await fn();
  } finally {
    if (saved) {
      try {
        if (window.scrollX !== saved.x || window.scrollY !== saved.y) window.scrollTo(saved.x, saved.y);
        if (se && (se.scrollLeft !== saved.left || se.scrollTop !== saved.top)) { se.scrollLeft = saved.left; se.scrollTop = saved.top; }
      } catch { /* 還原失敗不影響匯出結果 */ }
    }
  }
}

/** 簡報 PDF：一頁一張（圖片），走 @growthmap/pdf 的 captureSlidesToPdf */
export function exportDeckPdf(deck, options = {}) {
  return withScrollRestore(() => exportDeckPdfImpl(deck, options));
}
async function exportDeckPdfImpl(deck, options) {
  const { captureSlidesToPdf } = await import('@growthmap/pdf');
  const m = await renderDeck(deck);
  try {
    const fileName = options.fileName || `${deck.meta?.fileBase || 'deck'}.pdf`;
    const r = await captureSlidesToPdf(m.slides, {
      fileName, width: SLIDE.width, height: SLIDE.height, onProgress: options.onProgress, isCancelled: options.isCancelled,
    });
    return { pages: r.pages, cancelled: r.cancelled, warnings: m.warnings };
  } finally {
    m.unmount();
  }
}

/** 不下載，回傳 PPTX 的 Blob（測試與示範頁用） */
export async function buildDeckPptxBlob(deck, options = {}) {
  const { domToPptx } = await import('./pptx.js');
  const m = await renderDeck(deck);
  try {
    const blob = await domToPptx(m.slides, deck, { onProgress: options.onProgress });
    return { blob, warnings: m.warnings };
  } finally {
    m.unmount();
  }
}

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** 可編輯的 PPTX（文字、表格、形狀是原生物件，背景在母片） */
export function exportDeckPptx(deck, options = {}) {
  return withScrollRestore(() => exportDeckPptxImpl(deck, options));
}
async function exportDeckPptxImpl(deck, options) {
  const { blob, warnings } = await buildDeckPptxBlob(deck, options);
  download(blob, options.fileName || `${deck.meta?.fileBase || 'deck'}.pptx`);
  return { slides: deck.slides.length, warnings };
}
