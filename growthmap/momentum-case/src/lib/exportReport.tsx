import { createRoot } from 'react-dom/client';
import { captureElementsToPdf } from '@growthmap/pdf';
import Step1Tree from '@/components/wizard/Step1Tree';
import Step2Drivers from '@/components/wizard/Step2Drivers';
import Step3Historical from '@/components/wizard/Step3Historical';
import Step4Future from '@/components/wizard/Step4Future';
import Step5Wicked from '@/components/wizard/Step5Wicked';
import { STEPS } from '@/components/wizard/steps';

// 報告收錄的步驟：Step 1～5（Step 0 是歡迎頁，不放進報告）。
const REPORT_STEPS = [
  { step: 1, Component: Step1Tree },
  { step: 2, Component: Step2Drivers },
  { step: 3, Component: Step3Historical },
  { step: 4, Component: Step4Future },
  { step: 5, Component: Step5Wicked },
] as const;

export const REPORT_FILE_NAME = 'Momentum_Case_報告.pdf';

// 瀑布圖是 echarts canvas，掛載後有約 1 秒的進場動畫；擷取要等動畫跑完，否則會截到長到一半的長條。
const CHART_SETTLE_MS = 1500;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 等到每個含圖表的區塊都已畫出 canvas（最多 3 秒），再等進場動畫結束。 */
async function waitForReportReady(sections: HTMLElement[]) {
  await nextFrame();
  await nextFrame();
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const pending = sections.some(
      (el) => el.querySelector('[_echarts_instance_]') && !el.querySelector('[_echarts_instance_] canvas'),
    );
    if (!pending) break;
    await wait(50);
  }
  await wait(CHART_SETTLE_MS);
  await document.fonts?.ready;
}

interface ExportReportOptions {
  /** 每完成一個步驟呼叫一次（done／total） */
  onProgress?: (done: number, total: number) => void;
  /** 回傳 true 就中止、不存檔（例如按鈕已卸載） */
  isCancelled?: () => boolean;
}

/**
 * 匯出報告 PDF：Step 1～5 依序接成一份，每步從新的一頁開始、開頭有步驟標題。
 *
 * 不切換畫面上的 currentStep（會閃）——五個步驟另外掛在畫面外的獨立 React root 裡擷取，
 * 擷取完卸載。版面與單步匯出相同：每個區塊沿用 #pdf-content 的容器 class，寬度跟視窗一樣（同畫面上的 <main>），
 * 所以手機輸出卡片版面、桌面輸出表格。
 */
export async function exportReportPdf({ onProgress, isCancelled }: ExportReportOptions = {}) {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.setAttribute('data-report-export', '');
  // 放在可視範圍外，但仍要有版面（display: none 的元素擷取不到）；fixed＋負的 left 不會撐出捲軸
  // 寬度用 100%（＝視窗寬）而不是量出來的 px：畫面上的 <main> 就是視窗寬，而 html2canvas 會把文件複製到
  // 更寬的複本視窗裡排版（樹比視窗寬時），固定 px 會讓複本裡的內容區卡在畫面寬度、和單步匯出的版面對不上。
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:100%;pointer-events:none;';
  host.inert = true;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(
      <>
        {REPORT_STEPS.map(({ step, Component }) => (
          <div key={step} data-report-section={step}>
            <div className="max-w-7xl mx-auto px-6 py-6" data-report-pdf>
              <div className="print-step-title hidden">
                <h1 className="text-2xl font-bold text-gray-800">
                  建立自然增長情境 — Step {step}. {STEPS[step]?.label}
                </h1>
              </div>
              <Component />
            </div>
          </div>
        ))}
      </>,
    );
    // 等 React 把 root 畫上去（render 是非同步排程）
    await nextFrame();
    const sections = Array.from(host.querySelectorAll<HTMLElement>('[data-report-section]'));
    await waitForReportReady(sections);
    if (isCancelled?.()) return { pages: 0, cancelled: true };
    const targets = Array.from(host.querySelectorAll<HTMLElement>('[data-report-pdf]'));
    return await captureElementsToPdf(targets, {
      fileName: REPORT_FILE_NAME,
      orientation: 'auto',
      includePlaceholders: true,
      onProgress,
      isCancelled,
    });
  } finally {
    root.unmount();
    host.remove();
  }
}
