// @growthmap/deck — 共用簡報套件：投影片規格 → 固定 1280×720 DOM → 簡報 PDF／可編輯 PPTX。
// 單元端只需要產生 Deck 規格（純資料）；版面、縮字、截斷、匯出都在這裡。型別見 index.d.ts。
export { renderDeck, exportDeckPdf, exportDeckPptx, buildDeckPptxBlob } from './export.js';
export { validateDeck } from './spec.js';
export { THEME } from './theme.js';
export { textUnits, clampText, clampLines, paginate, compactNumber, makeNumberFormatter } from './text.js';
export { countLeaves, treeDepth } from './tree.js';
