import { useEffect, useRef, useState } from 'react';
import { captureElementToPdf } from '@growthmap/pdf';
import { ExportMenu } from '@growthmap/ui';
import { useAspirationStore } from '../store/useAspirationStore';

// 匯出選單：簡報 PDF／PPTX／報告 PDF。
// - 報告 PDF 的管線正本在 @growthmap/pdf（與 momentum 共用）；orientation 'p'、不含 placeholder：維持本單元原有輸出行為。
// - 簡報由 @growthmap/deck 輸出；組版函式（lib/deck）與 deck 套件都在按下去時才動態載入，不進首屏 bundle。
const ITEMS = [
  { key: 'deck', label: '匯出簡報 PDF', hint: '16:9 投影片' },
  { key: 'pptx', label: '匯出 PPTX', hint: '可編輯的簡報檔' },
  { key: 'report', label: '匯出報告 PDF', hint: '整頁內容（A4）' },
];

const REPORT_FILE_NAME = 'Aspiration_Case_建立情境.pdf';

async function loadDeck() {
  const [{ buildAspirationDeck }, deckPkg] = await Promise.all([
    import('../lib/deck/buildAspirationDeck.js'),
    import('@growthmap/deck'),
  ]);
  const { companyInfo, partA, partB, partC, tamSamSom } = useAspirationStore.getState();
  const deck = buildAspirationDeck({ companyInfo, partA, partB, partC, tamSamSom }, { now: new Date() });
  return { deck, deckPkg };
}

export default function ExportButton() {
  const [busyLabel, setBusyLabel] = useState(null);
  const aliveRef = useRef(true);
  const busyRef = useRef(false);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const handleSelect = async (key) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const label = (text) => { if (aliveRef.current) setBusyLabel(text); };
    try {
      if (key === 'report') {
        label('報告產生中…');
        await captureElementToPdf(document.getElementById('pdf-content'), {
          fileName: REPORT_FILE_NAME,
          orientation: 'p',
          includePlaceholders: false,
        });
      } else {
        label('簡報產生中…');
        const { deck, deckPkg } = await loadDeck();
        const onProgress = (done, total) => label(`簡報產生中 ${done}/${total}…`);
        if (key === 'deck') {
          const r = await deckPkg.exportDeckPdf(deck, { onProgress, isCancelled: () => !aliveRef.current });
          console.info('[deck] 簡報 PDF 完成', JSON.stringify({ pages: r.pages, warnings: r.warnings }));
        } else {
          const r = await deckPkg.exportDeckPptx(deck, { onProgress });
          console.info('[deck] PPTX 完成', JSON.stringify({ slides: r.slides, warnings: r.warnings }));
        }
      }
    } catch (err) {
      console.error('Export failed:', err);
      if (aliveRef.current) alert('匯出發生錯誤：' + (err.message || err));
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setBusyLabel(null);
    }
  };

  return (
    <ExportMenu
      items={ITEMS}
      onSelect={handleSelect}
      busyLabel={busyLabel}
      label="匯出"
      placement="top"
      align="end"
      icon={(
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      )}
      buttonClassName="inline-flex items-center gap-2 bg-brand-green hover:bg-brand-green/90 disabled:opacity-60 disabled:cursor-wait text-white px-5 py-2 sm:py-2.5 max-xl:min-h-9 rounded-lg text-sm font-medium transition-colors backdrop-blur-sm cursor-pointer"
      menuClassName="rounded-xl border border-gray-200 bg-white p-1 shadow-lg"
      itemClassName="rounded-lg px-3 py-2 text-sm text-gray-800 hover:bg-emerald-50 focus-visible:bg-emerald-50"
    />
  );
}
