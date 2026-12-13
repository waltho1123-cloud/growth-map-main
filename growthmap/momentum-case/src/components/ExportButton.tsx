import { useEffect, useRef, useState } from 'react';
import { ExportMenu } from '@growthmap/ui';
import { exportReportPdf } from '@/lib/exportReport';

type ExportKey = 'deck' | 'pptx' | 'report';

const ITEMS = [
  { key: 'deck', label: '匯出簡報 PDF' },
  { key: 'pptx', label: '匯出 PPTX' },
  { key: 'report', label: '匯出報告 PDF' },
];

const FAIL_MESSAGE: Record<ExportKey, string> = {
  deck: '匯出簡報 PDF 失敗，請重新整理後再試一次。',
  pptx: '匯出 PPTX 失敗，請重新整理後再試一次。',
  report: '匯出 PDF 失敗，請重新整理後再試一次。',
};

const BUTTON_CLASS =
  'inline-flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#00A651] text-white hover:bg-[#00A651]/90 disabled:opacity-60 disabled:cursor-wait transition-all';
const MENU_CLASS = 'rounded-xl border border-gray-200 bg-white p-1 shadow-lg';
const ITEM_CLASS = 'rounded-lg px-3 text-sm text-gray-800 hover:bg-gray-100 focus-visible:bg-gray-100';

// 頁尾的「匯出」選單：簡報 PDF／PPTX（@growthmap/deck，按下才動態載入）與全步驟報告 PDF（lib/exportReport）。
// 這裡只剩 UI：進度顯示、匯出中停用（同一時間只跑一個匯出）、失敗提示。
export default function ExportButton() {
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const aliveRef = useRef(true);
  const busyRef = useRef(false);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const handleSelect = async (key: string) => {
    if (busyRef.current) return;
    const kind = key as ExportKey;
    busyRef.current = true;
    const show = (text: string) => { if (aliveRef.current) setBusyLabel(text); };
    const withProgress = (prefix: string) => (done: number, total: number) => show(`${prefix} ${done}/${total}…`);
    try {
      if (kind === 'report') {
        show('匯出中…');
        await exportReportPdf({ onProgress: withProgress('匯出中'), isCancelled: () => !aliveRef.current });
      } else {
        show(kind === 'deck' ? '簡報產生中…' : 'PPTX 產生中…');
        const { exportMomentumDeck } = await import('@/lib/deck/exportDeck');
        await exportMomentumDeck(kind === 'deck' ? 'pdf' : 'pptx', {
          onProgress: withProgress(kind === 'deck' ? '簡報產生中' : 'PPTX 產生中'),
          isCancelled: () => !aliveRef.current,
        });
      }
    } catch (e) {
      console.error(e);
      if (aliveRef.current) alert(FAIL_MESSAGE[kind]);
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
      placement="top"
      align="start"
      className="w-full sm:w-auto"
      buttonClassName={BUTTON_CLASS}
      menuClassName={MENU_CLASS}
      itemClassName={ITEM_CLASS}
      icon={
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      }
    />
  );
}
