// 簡報 PDF 匯出（P-14）：等畫面外的投影片畫完，再交給 @growthmap/pdf 逐張擷取。
// 投影片內容在 domain/deck.js，畫面在 components/pages/P14Deck.jsx。

import { captureSlidesToPdf } from '@growthmap/pdf';
import { SLIDE } from '../domain/deck';

const nextFrame = () => new Promise((resolve) => { requestAnimationFrame(() => resolve()); });

// 矩陣畫布要先量到容器寬度才會畫（ResizeObserver，掛載後下一個畫格才出現）：
// 等標了 data-deck-wait 的區塊裡都有 <svg> 再擷取；最多等 3 秒，逾時照樣往下（那張會少矩陣，但不卡住匯出）。
async function waitForDeckReady(root) {
  if (document.fonts?.ready) await document.fonts.ready;
  const deadline = performance.now() + 3000;
  const pending = () => Array.from(root.querySelectorAll('[data-deck-wait]')).some((el) => !el.querySelector('svg'));
  while (pending() && performance.now() < deadline) await nextFrame();
  await nextFrame();
  await nextFrame();
}

// root：P14Deck 的根元素（裡面每張投影片帶 data-slide）。回傳 { pages, cancelled }。
export async function exportDeckPdf(root, { fileName, onProgress, isCancelled } = {}) {
  if (!root) return { pages: 0, cancelled: true };
  await waitForDeckReady(root);
  const slides = Array.from(root.querySelectorAll('[data-slide]'));
  return captureSlidesToPdf(slides, { fileName, width: SLIDE.width, height: SLIDE.height, onProgress, isCancelled });
}
