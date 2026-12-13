import { useAssignmentStore } from '@/store/useAssignmentStore';

// 簡報匯出入口。@growthmap/deck 與組版函式（buildMomentumDeck）都在按下匯出後才動態載入，不進首屏 bundle。
export type DeckExportKind = 'pdf' | 'pptx';

interface ExportDeckOptions {
  onProgress?: (done: number, total: number) => void;
  /** 回傳 true 就中止（目前只有 PDF 能中途停；例如按鈕已卸載） */
  isCancelled?: () => boolean;
}

interface DeckDebugInfo {
  kind: DeckExportKind;
  slides: number;
  errors: string[];
  warnings: unknown[];
  /** 僅 DEV：每張投影片的種類／標題／章節，與瀑布圖步驟、樹覆蓋檢查（驗收用） */
  outline?: unknown[];
  waterfalls?: unknown[];
  treeCoverage?: unknown;
}

export async function exportMomentumDeck(kind: DeckExportKind, { onProgress, isCancelled }: ExportDeckOptions = {}) {
  // 與「匯出報告 PDF」一致：先讓驅動因子與目前的樹同步（Step 2 一進畫面也會做；已填的百分比以 nodeId 保留）
  useAssignmentStore.getState().syncDriversFromTree();
  const { tree, drivers, wickedChallenges } = useAssignmentStore.getState();

  const [{ buildMomentumDeck, treeCoverage }, deckPkg] = await Promise.all([import('./buildMomentumDeck'), import('@growthmap/deck')]);
  const deck = buildMomentumDeck({ tree, drivers, wickedChallenges }, { now: new Date() });

  // 本單元沒有測試框架：開發模式每次匯出前驗規格，有錯就中止
  const errors = deckPkg.validateDeck(deck);
  if (import.meta.env.DEV && errors.length) {
    console.error('[deck] validateDeck 失敗', errors);
    (window as unknown as { __deckLast?: DeckDebugInfo }).__deckLast = { kind, slides: deck.slides.length, errors, warnings: [] };
    throw new Error('簡報規格驗證失敗');
  }

  const result =
    kind === 'pdf'
      ? await deckPkg.exportDeckPdf(deck, { onProgress, isCancelled })
      : await deckPkg.exportDeckPptx(deck, { onProgress });

  if (import.meta.env.DEV) {
    console.info('[deck] 匯出完成', kind, `slides=${deck.slides.length}`, `warnings=${result.warnings.length}`, result.warnings);
    (window as unknown as { __deckLast?: DeckDebugInfo }).__deckLast = {
      kind, slides: deck.slides.length, errors, warnings: result.warnings,
      outline: deck.slides.map((sl) => ({ kind: sl.kind, title: (sl as { title?: string }).title ?? '', tag: (sl as { tag?: string }).tag ?? '' })),
      waterfalls: deck.slides.flatMap((sl) => ((sl as { blocks?: { type: string; steps?: unknown }[] }).blocks ?? []).filter((b) => b.type === 'waterfall').map((b) => b.steps)),
      treeCoverage: tree.children.length ? treeCoverage(tree) : null,
    };
  }
  return result;
}
