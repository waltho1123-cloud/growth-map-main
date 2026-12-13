export interface Deck {
  meta: {
    /** 內容頁頁尾左側，例：'成長藍圖｜第一堂　成長動能 Momentum Case' */
    unit: string;
    /** 檔名（不含副檔名） */
    fileBase: string;
  };
  slides: Slide[];
}

export type Slide = CoverSlide | AgendaSlide | SectionSlide | ContentSlide | ClosingSlide;

export interface CoverSlide { kind: 'cover'; hero: string; title: string; subtitle?: string; kicker?: string; date?: string }
/** 2–8 項；項目文字長短不一時自動決定欄數與字級 */
export interface AgendaSlide { kind: 'agenda'; title?: string; items: string[] }
export interface SectionSlide { kind: 'section'; no: string; title: string; subtitle?: string }
export interface ClosingSlide { kind: 'closing'; hero?: string; title: string; subtitle?: string }

export interface ContentSlide {
  kind: 'content';
  title: string;
  /** 右上角章節標籤，例：'02　驅動因子' */
  tag?: string;
  /** 內文區的格線：各欄／各列的比例，預設單欄；沒指定 rows 時列數依區塊數自動增長。例 cols:[3,2] rows:[1,2] */
  cols?: number[];
  rows?: number[];
  blocks: Block[];
  /** 內文區最下方的小字註記（單行） */
  note?: string;
  /**
   * 左側面板版型：左側 26% 是貫穿上下的深藍面板（白字），右側才是標題與 blocks（格線區域相應變窄）。
   * 用途：每個方案／每個機會一張的投影片。lines 最多約 8 行（放不下會縮字再截斷）。
   */
  side?: { kicker?: string; title: string; lines?: string[] };
}

/** 從 1 起算；沒指定位置的區塊依序（列優先）放進第一個空格 */
export type Placement = { col?: number; row?: number; colSpan?: number; rowSpan?: number };

export type BlockTone = 'primary' | 'dark' | 'muted' | 'warn';
export type CellValue = string | { text: string; bold?: boolean; tone?: 'muted' | 'warn' | 'primary' };

export type Tone4 = 'primary' | 'dark' | 'light' | 'charcoal';
export interface TreeNode { label: string; badge?: string; children?: TreeNode[] }

/** 所有區塊共通：valign 預設 'top'；內容比格子矮時設 'middle' 可垂直置中 */
export type BlockCommon = Placement & { valign?: 'top' | 'middle' };

export type Block = BlockCommon & (
  | { type: 'cards'; items: { title: string; body?: string | string[] }[]; columns?: 1 | 2 | 3 }
  | { type: 'kpis'; items: { value: string; label: string; note?: string; tone?: BlockTone }[] }
  | {
      type: 'table';
      columns: { label: string; width?: number; align?: 'left' | 'right' | 'center' }[];
      rows: CellValue[][];
      totalRow?: boolean;
      dense?: boolean;
    }
  | {
      type: 'bars';
      orientation?: 'vertical' | 'horizontal';
      categories: string[];
      series: { name?: string; values: number[]; tone?: 'primary' | 'dark' | 'light' | 'charcoal' }[];
      valueLabels?: string[][];
      max?: number;
      axisFormat?: 'percent' | 'number';
      highlight?: number;
      /** 座標軸刻度後面加的單位字（例 '億'）；只加在刻度上 */
      axisUnit?: string;
      /** 預設 true：≥10 萬的數字縮寫成「萬／億」。false：刻度與長條上的預設數字一律寫完整數字加千分位 */
      compactAxis?: boolean;
    }
  | { type: 'panel'; title?: string; lines: string[]; tone?: 'blue' | 'navy' }
  | { type: 'callout'; title?: string; text: string | string[] }
  | { type: 'text'; title?: string; lines: string[]; bullets?: boolean }
  /** 「欄位名稱＋內容」條列：label 小字灰色在上，value 是內文（可多行） */
  | { type: 'facts'; items: { label: string; value: string | string[] }[]; columns?: 1 | 2 }
  /** 沒有資料時的佔位：在格子內置中的淡色虛線圓角框＋標題＋一行提示 */
  | { type: 'empty'; title: string; hint?: string }
  /** 瀑布圖，2–14 根長條。base 炭灰、total 深藍（從 0 起算）；delta 浮動（正鋼藍、負琥珀）；target 是橫向虛線＋標籤 */
  | { type: 'waterfall'; steps: { label: string; value: number; kind: 'base' | 'delta' | 'total'; valueLabel?: string }[]; target?: { value: number; label: string }; /** 座標軸刻度後面加的單位字（例 '%'）；只加在刻度上 */ axisUnit?: string }
  /** 3–6 個向右箭頭流程：標題在箭頭內，說明在箭頭下方 */
  | { type: 'steps'; items: { title: string; body?: string }[] }
  /** 2×2 實色方塊（順序：左上、右上、左下、右下），中央可放一個圓 */
  | { type: 'quadrants'; cells: { title: string; value?: string; lines?: string[]; tone?: Tone4 }[]; xLabels?: [string, string]; yLabels?: [string, string]; center?: string }
  /** 3–5 欄：圓框徽章（1–3 字）＋小三角＋標題＋說明 */
  | { type: 'pillars'; items: { badge: string; title: string; body?: string }[] }
  /** 橫向評分條：標籤、底條、填色條、右側數值 */
  | { type: 'progress'; title?: string; items: { label: string; value: number; max: number; valueLabel?: string }[] }
  /** 水平樹（根在左往右展開）；節點太多時自動縮小，仍放不下就截掉最深的層並在 warnings 記一筆 */
  | { type: 'tree'; root: TreeNode }
  /** 左側 2×2 泡泡圖（x、y 是 0–1，y 向上為大），右側「no → label」對照清單；重疊的泡泡自動錯開 */
  | {
      type: 'matrix'; xLabel: string; yLabel: string; quadrants?: [string, string, string, string];
      points: { x: number; y: number; no: string; label: string; tone?: Tone4 }[];
      xDivider?: number; yDivider?: number; legendTitle?: string;
    }
);

/** slide／block 都是 1 起算；slide 為 0 表示規格本身的問題 */
export interface RenderWarning { slide: number; block?: number; type: 'shrunk' | 'trimmed' | 'invalid'; detail: string }

export interface MountedDeck { slides: HTMLElement[]; warnings: RenderWarning[]; unmount(): void }

/** 掛到畫面外（或指定容器），等字型與圖片就緒、跑完 fit，才 resolve */
export function renderDeck(deck: Deck, options?: { container?: HTMLElement }): Promise<MountedDeck>;

export function exportDeckPdf(deck: Deck, options?: {
  fileName?: string;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
}): Promise<{ pages: number; cancelled: boolean; warnings: RenderWarning[] }>;

export function exportDeckPptx(deck: Deck, options?: {
  fileName?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ slides: number; warnings: RenderWarning[] }>;

/** 測試與示範頁用：不下載，回傳 Blob */
export function buildDeckPptxBlob(deck: Deck, options?: {
  onProgress?: (done: number, total: number) => void;
}): Promise<{ blob: Blob; warnings: RenderWarning[] }>;

/** 樹的葉（最末層節點）數；單元用它判斷要不要分頁 */
export function countLeaves(node: TreeNode): number;
/** 樹的層數（只有根＝1） */
export function treeDepth(node: TreeNode): number;

/** 空陣列＝合法 */
export function validateDeck(deck: unknown): string[];

export const THEME: {
  SLIDE: { width: number; height: number };
  COLORS: Record<string, string>;
  FONTS: { cjk: string; latin: string };
  PPTX_FONTS: { cjk: string; latin: string };
  LAYOUT: Record<string, number>;
  MIN_FONT: Record<string, number>;
  TONES: Record<string, string>;
  /** PPTX 單行大字的垂直補償係數（上移量＝係數×字級 px） */
  PPTX_VALIGN: { latinBig: { minPx: number; k: number }; cjkBig: { minPx: number; k: number } };
};

/** 估算字串寬度（單位＝全形字；半形約 0.55）。乘上字級 px 約等於像素寬 */
export function textUnits(s: string): number;
/** 超過 maxUnits 就截斷並加「…」 */
export function clampText(s: string, maxUnits: number): string;
/** 超過 maxItems 就把尾端收成一行「…另 n 項」 */
export function clampLines(lines: string[], maxItems: number, moreLabel?: (n: number) => string): string[];
export function paginate<T>(rows: T[], perPage: number): T[][];
/** 1234567 → '123.5 萬'；整數加千分位 */
export function compactNumber(n: number, digits?: number): string;
/**
 * 一組數字共用的寫法（與 bars／waterfall 內部用的是同一支）：同單位、同小數位數
 * （全是整數 0 位，否則 1 位；最小的非 0 值會變 0 時加位數，上限 3 位）。
 * compact=false 一律寫完整數字加千分位；format='percent' 在數字後加 %；0 一律寫「0」。
 * 用途：單元自己傳 valueLabel，或側欄、內文要引用圖上同一個數字時，用同一組 values 建一個 formatter，寫法才會一致。
 */
export function makeNumberFormatter(
  values: number[],
  opts?: { format?: 'number' | 'percent'; compact?: boolean; ticks?: number[] },
): ((v: number) => string) & { tick: (v: number) => string };
