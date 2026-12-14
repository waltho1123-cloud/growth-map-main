// @growthmap/pdf — 共用的「DOM 區塊 → PDF」匯出管線（aspiration／momentum／evaluate-strategy 使用）。
// 三支匯出：captureElementToPdf（一個長區塊切成多頁 A4）、captureElementsToPdf（多個區塊接成一份 A4 報告）、
// captureSlidesToPdf（一張投影片一頁，檔尾）。
//
// 歷史：兩單元的 ExportButton 各自複製演化（momentum 版是超集：placeholder 呈現、
// echarts canvas 換圖、橫向偵測、尾頁防空白）。本包收斂為單一實作，差異以選項表達；
// 單元端只剩 UI 按鈕與檔名/選項。
//
// 管線：表單元素換成可完整換行的 div（input 會截斷超寬文字）→ echarts canvas 轉 <img>
// → html2canvas-pro 截圖 → jsPDF 多頁組裝（切頁規則在 pages.js：切點盡量落在沒有文字、框線的空白帶，
// 不把一行字或一列表格切成兩半；找不到空白帶就退回每頁固定一個頁高）。

import { findInkBottom, planPages } from './pages.js';

// 匯出期間會把複本掛到 body、截圖、再移除，頁面高度與焦點可能暫時變動；結束（成功、失敗、取消）時
// 一律把視窗與捲動容器的捲動位置還原到匯出前，使用者不會被丟回頁面頂端。
function snapshotScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const se = document.scrollingElement;
  const saved = { x: window.scrollX, y: window.scrollY, left: se ? se.scrollLeft : 0, top: se ? se.scrollTop : 0 };
  return () => {
    try {
      if (window.scrollX !== saved.x || window.scrollY !== saved.y) window.scrollTo(saved.x, saved.y);
      if (se && (se.scrollLeft !== saved.left || se.scrollTop !== saved.top)) { se.scrollLeft = saved.left; se.scrollTop = saved.top; }
    } catch { /* 還原失敗不影響匯出結果 */ }
  };
}
async function withScrollRestore(fn) {
  const restore = snapshotScroll();
  try { return await fn(); } finally { restore(); }
}

async function captureElementToPdfImpl(element, {
  fileName,
  orientation = 'auto',        // 'auto'（寬>高轉橫式）| 'p' | 'l'
  includePlaceholders = false, // 空欄位是否以 placeholder 文字（灰色）呈現
  scale = 2,
} = {}) {
  if (!element) return;
  const { default: html2canvas } = await import('html2canvas-pro');
  const { jsPDF } = await import('jspdf');

  // ---- Phase 1–3：表單元素與圖表的前置處理＋截圖（renderElementToCanvas，與 captureElementsToPdf 共用）----
  const canvas = await renderElementToCanvas(html2canvas, element, { includePlaceholders, scale });

  // ---- Phase 4：多頁 PDF 組裝 ----
  const isLandscape = orientation === 'auto' ? canvas.width > canvas.height : orientation === 'l';
  const pdf = new jsPDF(isLandscape ? 'l' : 'p', 'mm', 'a4');
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgHeight = (canvas.height * pdfWidth) / canvas.width;
  const imgData = canvas.toDataURL('image/png');

  // 切頁：切點落在空白帶（不切過文字與表格列）；剩不足 5mm、或剩下的只有留白就不再開尾頁
  drawPages(pdf, canvas, imgData, pdfWidth, pageHeight, imgHeight, () => pdf.addPage());

  pdf.save(fileName);
}

// 多個區塊接成一份 A4 PDF：每個元素各自從新的一頁開始，頁面方向逐元素決定（orientation 'auto' 時寬>高轉橫式）。
//
// 與 captureElementToPdf 的差別：那支是「一個長區塊切成多頁」，這支是「多個區塊依序接成一份報告」。
// 每個元素的截圖與切頁規則和 captureElementToPdf 相同（表單元素換成 div、echarts canvas 換成 <img>、
// windowWidth／擷取範圍的算法、尾端不足 5mm 或只剩留白就不再開頁），所以單獨匯出與接進報告的頁面一致。
// 呼叫端負責讓元素「有版面」（已掛在文件上、不是 display: none；可以放在畫面外）。
//
// - 一次只持有一張畫布，用完立刻釋放（iOS Safari 對畫布總面積有上限）。
// - isCancelled 回傳 true（例如頁面已離開）就中止，不存檔。
async function captureElementsToPdfImpl(elements, {
  fileName,
  orientation = 'auto',
  includePlaceholders = false,
  scale = 2,
  onProgress,
  isCancelled,
} = {}) {
  const targets = Array.from(elements || []).filter(Boolean);
  if (targets.length === 0) return { pages: 0, cancelled: false };
  const cancelled = () => Boolean(isCancelled?.());
  const { default: html2canvas } = await import('html2canvas-pro');
  const { jsPDF } = await import('jspdf');

  let pdf = null;
  let pages = 0;
  for (let i = 0; i < targets.length; i += 1) {
    if (cancelled()) return { pages, cancelled: true };
    const canvas = await renderElementToCanvas(html2canvas, targets[i], { includePlaceholders, scale });
    if (cancelled()) {
      canvas.width = 0;
      canvas.height = 0;
      return { pages, cancelled: true };
    }

    const isLandscape = orientation === 'auto' ? canvas.width > canvas.height : orientation === 'l';
    const pageOrientation = isLandscape ? 'l' : 'p';
    if (!pdf) pdf = new jsPDF(pageOrientation, 'mm', 'a4');
    else pdf.addPage('a4', pageOrientation);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgHeight = (canvas.height * pdfWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    // 切頁：切點落在空白帶（不切過文字與表格列）；剩不足 5mm、或剩下的只有留白就不再開尾頁
    pages += drawPages(pdf, canvas, imgData, pdfWidth, pageHeight, imgHeight, () => pdf.addPage('a4', pageOrientation));

    canvas.width = 0;
    canvas.height = 0;
    onProgress?.(i + 1, targets.length);
  }

  if (cancelled()) return { pages, cancelled: true };
  pdf.save(fileName);
  return { pages, cancelled: false };
}

// 把一張截圖依 planPages 的切法畫成多頁（第一頁用目前這一頁、其餘呼叫 addPage）。回傳畫了幾頁。
// 每一頁用同一張圖（jsPDF 依內容雜湊只嵌入一份，檔案大小不增加）以負偏移貼上，再用白色矩形蓋掉切點以下的部分——
// 那一段屬於下一頁，不蓋的話會在這一頁底部重複出現。
// 讀不到像素（例如畫布被跨網域圖片污染）時 readRows 為 null，退回「每頁固定一個頁高」的舊切法。
function drawPages(pdf, canvas, imgData, pdfWidth, pageHeight, imgHeight, addPage) {
  const pxPerMm = canvas.height / imgHeight;
  const sampler = createInkSampler(canvas);
  const planWith = (sm) => planPages(canvas.height, pageHeight * pxPerMm, {
    width: canvas.width,
    contentBottom: sm ? sm.contentBottom : canvas.height,
    readRows: sm ? sm.readRows : null,
    minRemain: 5 * pxPerMm,
    minContent: 1 * pxPerMm,
  });
  let plan;
  try { plan = planWith(sampler); } catch { plan = planWith(null); }
  plan.forEach(({ start, end }, k) => {
    if (k > 0) addPage();
    const startMm = start / pxPerMm;
    pdf.addImage(imgData, 'PNG', 0, -startMm, pdfWidth, imgHeight);
    const endOnPage = end / pxPerMm - startMm;
    if (end < canvas.height && endOnPage < pageHeight - 0.01) {
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, endOnPage, pdfWidth, pageHeight - endOnPage + 1, 'F');
    }
  });
  return plan.length;
}

// 讀截圖像素：回傳 { contentBottom（最後一列內容之後的列號 px）, readRows(y, h)（RGBA） }。讀不到像素回傳 null。
function createInkSampler(canvas) {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx || !(canvas.height > 0)) return null;
    const { width, height } = canvas;
    const readRows = (y, h) => ctx.getImageData(0, y, width, h).data;
    const bottom = findInkBottom(width, height, readRows);
    return { contentBottom: bottom + 1, readRows };
  } catch {
    return null;
  }
}

// 把單一元素截成一張畫布：captureElementToPdf 與 captureElementsToPdf 共用的前置處理＋截圖（唯一實作）。
async function renderElementToCanvas(html2canvas, element, { includePlaceholders, scale }) {
  // ---- Phase 1：表單元素 → styled div（完整呈現與換行）----
  const restoreFns = [];
  const formEls = element.querySelectorAll('input, textarea, select');
  formEls.forEach((el) => {
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      const wasChecked = el.hasAttribute('checked');
      restoreFns.push(() => {
        if (wasChecked) el.setAttribute('checked', '');
        else el.removeAttribute('checked');
      });
      if (el.checked) el.setAttribute('checked', '');
      else el.removeAttribute('checked');
      return;
    }

    const placeholder = includePlaceholders && 'placeholder' in el ? (el.placeholder || '') : '';
    const text = el.value || placeholder;
    if (!text) return;

    const div = document.createElement('div');
    const cs = window.getComputedStyle(el);
    const textColor = el.value ? cs.color : '#9ca3af'; // placeholder 用灰色
    div.style.cssText = [
      `font: ${cs.font}`,
      `color: ${textColor}`,
      `background: ${cs.backgroundColor}`,
      `border: ${cs.border}`,
      `border-radius: ${cs.borderRadius}`,
      `padding: ${cs.padding}`,
      'box-sizing: border-box',
      `width: ${cs.width}`,
      `min-height: ${cs.height}`,
      'white-space: pre-wrap',
      'word-break: break-word',
      'overflow-wrap: break-word',
      'overflow: visible',
      `line-height: ${cs.lineHeight}`,
      `text-align: ${cs.textAlign}`,
      'display: block',
    ].join(';');
    div.textContent = text;

    el.parentNode?.insertBefore(div, el);
    el.style.display = 'none';
    restoreFns.push(() => {
      div.remove();
      el.style.display = '';
    });
  });

  // ---- Phase 2：echarts canvas → <img>（html2canvas 對 echarts canvas 取樣不穩）----
  const chartCanvases = element.querySelectorAll('[_echarts_instance_] canvas');
  const swappedNodes = [];
  chartCanvases.forEach((canvas) => {
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const img = document.createElement('img');
      img.src = dataUrl;
      img.style.width = `${canvas.clientWidth}px`;
      img.style.height = `${canvas.clientHeight}px`;
      img.style.display = 'block';
      canvas.parentNode?.insertBefore(img, canvas);
      canvas.style.display = 'none';
      swappedNodes.push({ canvas, img });
    } catch { /* tainted canvas — 交給 html2canvas 預設處理 */ }
  });

  // ---- Phase 3：截圖 ----
  element.classList.add('pdf-exporting');
  try {
    // html2canvas 把文件複製到寬度＝windowWidth 的 iframe 裡排版，複本裡的 media query 依這個寬度判斷。
    // 目標元素常比視窗窄（側欄、外距、傳統捲軸），拿元素寬度當視窗寬度的話，複本會落到比畫面更窄的斷點：
    // 版面和畫面不同、內容擠在左側留白，而 Phase 1 換進去的 div 寬度是照畫面量的，兩者對不上。
    // 所以視窗寬度取「實際視窗」與「元素內容寬度」較大者——後者保留內容超出視窗時把複本撐寬的既有行為。
    const options = {
      scale,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: Math.max(element.scrollWidth, window.innerWidth),
      width: element.scrollWidth,
      height: element.scrollHeight,
      // 擷取範圍以「複本」的實際尺寸為準。複本的視窗比畫面寬時（手機上表格縮不進頁面、把複本撐寬），
      // 複本排得比畫面短，沿用畫面量到的高度會在 PDF 尾端多出好幾頁空白；反過來則會切掉底部。
      // html2canvas 在複本排好版之後才讀 width／height，所以在 onclone 裡改寫同一個 options 物件；
      // 哪天它改成先讀，這段不生效，退回上面照畫面量的值（＝原本的行為），不會壞。
      onclone: (_doc, cloned) => {
        if (cloned.scrollWidth > 0 && cloned.scrollHeight > 0) {
          options.width = cloned.scrollWidth;
          options.height = cloned.scrollHeight;
        }
      },
    };
    return await html2canvas(element, options);
  } finally {
    element.classList.remove('pdf-exporting');
    swappedNodes.forEach(({ canvas: c, img }) => {
      img.remove();
      c.style.display = '';
    });
    restoreFns.forEach((fn) => fn());
  }
}

// 一張投影片一頁的 PDF：每個元素各擷取成一張圖，放進與投影片同比例的頁面（預設 16:9）。
//
// 與 captureElementToPdf 的差別：那支是「一個長區塊切成多頁 A4」，這支是「多個固定尺寸的區塊各占一頁」。
// 呼叫端負責把投影片排好版（固定 width×height 的元素、已掛在文件上、不是 display: none）。
//
// - scale 固定取樣倍率（預設 2），不跟裝置的 devicePixelRatio：手機常是 3，一張圖會變成兩倍多大。
// - 擷取時只複製「目標投影片與它的祖先」，頁面上其餘內容與其他投影片略過——
//   html2canvas 每擷取一次都會複製整份文件，投影片一多，不略過會慢上好幾倍。
// - 圖片用 JPEG（預設品質 0.92）而不是 PNG：jsPDF 會把 PNG 在 JS 裡解開再重新壓縮，33 張投影片實測
//   光這一步就要 18 秒（整體 28 秒）；JPEG 是原樣嵌入，整體約 7 秒，檔案大小相近，2 倍取樣下文字看不出差別。
// - isCancelled 回傳 true（例如頁面已離開）就中止，不存檔。
async function captureSlidesToPdfImpl(elements, {
  fileName,
  width = 1280,
  height = 720,
  scale = 2,
  imageQuality = 0.92,
  onProgress,
  isCancelled,
} = {}) {
  const slides = Array.from(elements || []).filter(Boolean);
  if (slides.length === 0) return { pages: 0, cancelled: false };
  const cancelled = () => Boolean(isCancelled?.());
  const { default: html2canvas } = await import('html2canvas-pro');
  const { jsPDF } = await import('jspdf');

  // CSS px → pt（96dpi → 72dpi）：1280×720 的投影片對應 960×540pt，即 13.33×7.5 吋的標準 16:9 頁面
  const pageW = width * 0.75;
  const pageH = height * 0.75;
  const pdf = new jsPDF({ orientation: pageW >= pageH ? 'l' : 'p', unit: 'pt', format: [pageW, pageH], compress: true });

  for (let i = 0; i < slides.length; i += 1) {
    if (cancelled()) return { pages: i, cancelled: true };
    const el = slides[i];
    const canvas = await html2canvas(el, {
      scale,
      useCORS: true,
      backgroundColor: '#ffffff',
      width,
      height,
      logging: false,
      ignoreElements: (node) => {
        if (node === el || node.contains(el) || el.contains(node)) return false;
        return node.parentElement === document.body || node.parentElement === el.parentElement;
      },
    });
    if (i > 0) pdf.addPage([pageW, pageH], pageW >= pageH ? 'l' : 'p');
    pdf.addImage(canvas.toDataURL('image/jpeg', imageQuality), 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
    // 用完立刻釋放畫布記憶體（iOS Safari 對畫布總面積有上限）
    canvas.width = 0;
    canvas.height = 0;
    onProgress?.(i + 1, slides.length);
  }

  if (cancelled()) return { pages: slides.length, cancelled: true };
  pdf.save(fileName);
  return { pages: slides.length, cancelled: false };
}

export function captureElementToPdf(element, options) { return withScrollRestore(() => captureElementToPdfImpl(element, options)); }
export function captureElementsToPdf(elements, options) { return withScrollRestore(() => captureElementsToPdfImpl(elements, options)); }
export function captureSlidesToPdf(elements, options) { return withScrollRestore(() => captureSlidesToPdfImpl(elements, options)); }
