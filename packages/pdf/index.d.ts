export interface CaptureElementToPdfOptions {
  fileName: string;
  /** 'auto'（寬>高轉橫式）| 'p' 直式 | 'l' 橫式；預設 'auto' */
  orientation?: 'auto' | 'p' | 'l';
  /** 空欄位是否以 placeholder 文字（灰色）呈現；預設 false */
  includePlaceholders?: boolean;
  /** html2canvas 取樣倍率；預設 2 */
  scale?: number;
}

/**
 * 一個長區塊切成多頁 A4。切頁時切點盡量落在沒有文字、框線的空白帶（頁底往上約 22% 的範圍內找，
 * 優先選最靠近頁底的那一段），不把一行字或一列表格切成兩半；找不到空白帶、或讀不到像素時退回每頁固定一個頁高。
 * 剩下不足 5mm、或剩下的只有留白（沒有文字與圖形）就不再開尾頁。
 */
export declare function captureElementToPdf(
  element: HTMLElement | null,
  options: CaptureElementToPdfOptions
): Promise<void>;

export interface CaptureElementsToPdfOptions extends CaptureElementToPdfOptions {
  /** 每完成一個元素呼叫一次 */
  onProgress?: (done: number, total: number) => void;
  /** 回傳 true 就中止、不存檔（例如頁面已離開） */
  isCancelled?: () => boolean;
}

/**
 * 多個區塊接成一份 A4 PDF：每個元素各自從新的一頁開始，頁面方向逐元素決定。
 * 每個元素的截圖與切頁規則與 captureElementToPdf 相同。回傳實際輸出的頁數。
 */
export declare function captureElementsToPdf(
  elements: Iterable<HTMLElement> | ArrayLike<HTMLElement>,
  options: CaptureElementsToPdfOptions
): Promise<{ pages: number; cancelled: boolean }>;

export interface CaptureSlidesToPdfOptions {
  fileName: string;
  /** 投影片的 CSS 寬度（px）；預設 1280 */
  width?: number;
  /** 投影片的 CSS 高度（px）；預設 720（16:9） */
  height?: number;
  /** html2canvas 取樣倍率；預設 2（不跟裝置的 devicePixelRatio） */
  scale?: number;
  /** JPEG 品質 0–1；預設 0.92 */
  imageQuality?: number;
  /** 每完成一張呼叫一次 */
  onProgress?: (done: number, total: number) => void;
  /** 回傳 true 就中止、不存檔（例如頁面已離開） */
  isCancelled?: () => boolean;
}

/** 一張投影片一頁：每個元素各擷取成一張圖，放進與投影片同比例的頁面。 */
export declare function captureSlidesToPdf(
  elements: Iterable<HTMLElement> | ArrayLike<HTMLElement>,
  options: CaptureSlidesToPdfOptions
): Promise<{ pages: number; cancelled: boolean }>;
