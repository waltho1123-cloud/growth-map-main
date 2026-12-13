// 簡報主題：色票、字型、尺寸常數（純資料，無 DOM 相依）。
// 視覺方向來自「現代藍色企業簡報」靜態原型；背景以 canvas 程式繪製，不嵌入任何外部圖片或字型檔。

export const COLORS = {
  navy: '#062F5E',
  blue800: '#0B4A8A',
  blue600: '#1B6CA8',
  blue500: '#2C86C8',
  blue300: '#57ADE8',
  blue100: '#DCEBF7',
  ink: '#14181F',
  text: '#2B3440',
  muted: '#6B7686',
  line: '#D5DCE5',
  panel: '#F2F6FA',
  charcoal: '#3F4247',
  amber: '#C98A1B',
  white: '#FFFFFF',
};

const CJK = '"PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",system-ui,sans-serif';
const LATIN = '"Avenir Next","Segoe UI","Helvetica Neue",Arial,"PingFang TC",sans-serif';

export const THEME = {
  SLIDE: { width: 1280, height: 720 },
  COLORS,
  FONTS: { cjk: CJK, latin: LATIN },
  /** PPTX 的字型名（對方電腦上要有；沒有時由 PowerPoint 自行替代） */
  PPTX_FONTS: { cjk: 'Microsoft JhengHei', latin: 'Segoe UI' },
  /**
   * PPTX 單行大字的垂直補償（上移量＝係數×字級 px）。
   * 校正依據：LibreOffice 轉出時，把文字框垂直置中後，大尺寸字面比瀏覽器低——西文（Segoe UI 無法取得，實測用 Helvetica Neue）
   * 約 0.08 倍字級，中文約 0.15 倍字級。2026-12-14 另以 Keynote 做第二個渲染器交叉檢查，最終採用值見 README。
   * 尚未在 PowerPoint 實機驗證；各軟體的字型度量不同，這組係數是「折衷值」，要全面歸零時把 k 設成 0 即可。
   */
  PPTX_VALIGN: {
    latinBig: { minPx: 60, k: 0.08 },
    cjkBig: { minPx: 30, k: 0.15 },
  },
  /** 內容頁的版面：內文區、頁首、頁尾、註記 */
  LAYOUT: {
    marginX: 72,
    bodyTop: 128,
    bodyBottom: 648,
    gap: 24,
    noteTop: 652,
    noteHeight: 20,
    footerTop: 684,
  },
  /** 字級下限（縮字時不低於此值） */
  MIN_FONT: { body: 13, table: 12, chart: 12, title: 22 },
  TONES: {
    primary: COLORS.blue600,
    dark: COLORS.navy,
    light: COLORS.blue300,
    charcoal: COLORS.charcoal,
    muted: COLORS.muted,
    warn: COLORS.amber,
  },
};
