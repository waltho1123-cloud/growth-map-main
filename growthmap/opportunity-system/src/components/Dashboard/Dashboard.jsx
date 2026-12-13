import React, { useState } from 'react';
import { useOpportunity } from '../../contexts/OpportunityContext';
import ProgressBar from './ProgressBar';
import OpportunityTable from './OpportunityTable';
import GrowthGapDashboard from './GrowthGapDashboard';
import AiRankPanel from '../ai/AiRankPanel';
import { useNav } from '../../contexts/NavContext';
import { isShortlisted } from '../../utils/opportunityStatus';
export default function Dashboard() {
  const { state, dispatch } = useOpportunity();
  const { goToolLibrary, goCheck, goHandoff } = useNav();
  const { opportunities } = state;
  const shortlistedCount = opportunities.filter(isShortlisted).length;
  const [exporting, setExporting] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);

  const handleAdd = () => dispatch({ type: 'ADD_OPPORTUNITY' });

  const handleSnapshot = async () => {
    setSnapshotting(true);
    const el = document.getElementById('pdf-content');
    if (!el) { setSnapshotting(false); return; }

    const saved = el.style.cssText;
    const inner = el.querySelector('.overflow-x-auto');
    const innerSaved = inner ? inner.style.cssText : '';

    try {
      // html2canvas-pro：與其他單元統一的維護分支（API 相容，另支援 oklch 等新色彩格式）
      const { default: html2canvas } = await import('html2canvas-pro');
      const { jsPDF } = await import('jspdf');

      // Force overflow visible inline (overrides Tailwind regardless of specificity)
      el.style.overflow = 'visible';
      el.style.backdropFilter = 'none';
      el.style.webkitBackdropFilter = 'none';
      el.style.background = '#ffffff';
      el.style.boxShadow = 'none';
      el.style.paddingBottom = '24px';
      if (inner) inner.style.overflow = 'visible';

      // Hide 操作 column, show BCG tool legend
      el.querySelectorAll('.pdf-hide').forEach((e) => { e.style.display = 'none'; });
      el.querySelectorAll('.pdf-only').forEach((e) => { e.style.setProperty('display', 'block', 'important'); });

      // 一律以桌面寬度（≥1280px，lg 斷點以上）渲染複本，輸出才會是表格而不是手機的卡片版面。
      // html2canvas 的複本 iframe 寬度＝windowWidth，複本內的 media query 依它判斷；
      // 擷取範圍改取複本元素自己的尺寸（不指定 width/height），避免沿用畫面上（卡片版面）的寬高。
      const winW = Math.max(el.scrollWidth, 1280);

      const canvas = await html2canvas(el, {
        scale: 2, useCORS: true, backgroundColor: '#ffffff',
        windowWidth: winW,
      });

      const pdf = new jsPDF('l', 'mm', 'a4');
      const pW = pdf.internal.pageSize.getWidth();
      const pH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pW) / canvas.width;
      const imgData = canvas.toDataURL('image/png');
      let pos = 0;
      while (pos < imgH) {
        if (pos > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, -pos, pW, imgH);
        pos += pH;
        if (imgH - pos < 5) break;
      }
      pdf.save('Opportunity_識別機會.pdf');
    } catch (e) {
      console.error(e);
      alert('匯出 PDF 失敗，請重新整理後再試一次。');
    } finally {
      el.style.cssText = saved;
      if (inner) inner.style.cssText = innerSaved;
      el.querySelectorAll('.pdf-hide').forEach((e) => { e.style.display = ''; });
      el.querySelectorAll('.pdf-only').forEach((e) => { e.style.display = 'none'; });
      setSnapshotting(false);
    }
  };

  const handleExport = async () => {
    if (opportunities.length === 0) {
      alert('請先建立至少一個增長機會再匯出。');
      return;
    }
    setExporting(true);
    try {
      const { exportToPdf } = await import('../../utils/pdfExport');
      await exportToPdf(opportunities, state.toolAnalyses);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="glass-header">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-2">
            <a
              href="/"
              onClick={(e) => { e.preventDefault(); window.location.href = '/'; }}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors px-2 py-1.5 -ml-2 rounded-md hover:bg-gray-100"
            >
              <span>←</span>
              <span>返回藍圖</span>
            </a>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-800">
            <span className="text-[#00A651]">BW</span> 成長藍圖實作平台
          </h1>
          <p className="text-gray-500 mt-1 text-sm">
            識別機會(Identify Opportunities)
          </p>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* 提示 */}
        <div className="bg-amber-50/80 border-l-4 border-amber-400 p-4 rounded-r-lg">
          <div className="flex items-start">
            <span className="text-amber-500 mr-2 text-lg">⚠️</span>
            <p className="text-amber-800 text-sm font-medium">
              溫馨提醒：現階段為「破框」，請先不考慮資源限制，大鳴大放找機會！
            </p>
          </div>
        </div>

        {/* 成長差距儀表（MOD-01/08，讀第二堂） */}
        <GrowthGapDashboard />

        {/* 進度列 */}
        <div className="glass-card rounded-2xl p-6">
          <ProgressBar count={shortlistedCount} total={opportunities.length} />
        </div>

        {/* 動作按鈕 */}
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleAdd}
            className="inline-flex items-center px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-lg shadow hover:bg-emerald-700 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          >
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            新增增長機會
          </button>
          <button
            onClick={goToolLibrary}
            className="inline-flex items-center px-5 py-2.5 glass-card text-gray-700 font-semibold rounded-lg transition-colors hover:bg-white/70 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2"
          >
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            BCG 工具庫
          </button>
          <button
            onClick={goCheck}
            className="inline-flex items-center px-5 py-2.5 glass-card text-gray-700 font-semibold rounded-lg transition-colors hover:bg-white/70 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2"
          >
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            綜合檢查
          </button>
          <button
            onClick={goHandoff}
            className="inline-flex items-center px-5 py-2.5 glass-card text-gray-700 font-semibold rounded-lg transition-colors hover:bg-white/70 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2"
          >
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
            </svg>
            交付輸出
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className={`inline-flex items-center px-5 py-2.5 glass-card text-gray-700 font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 ${exporting ? 'opacity-70 cursor-wait' : 'hover:bg-white/70'}`}
          >
            {exporting ? (
              <svg className="w-5 h-5 mr-2 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            )}
            {exporting ? '匯出中，請稍候…' : '匯出作業為 PDF'}
          </button>
        </div>

        {/* AI 排序建議（AI-04，人在迴路） */}
        <AiRankPanel />

        {/* 清單表格 */}
        <div id="pdf-content" className="glass-card rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/40">
            <h2 className="text-lg font-semibold text-gray-800">
              增長機會長清單 (Long-list)
            </h2>
          </div>
          <OpportunityTable />
        </div>
      </main>

      {/* Sticky footer — 匯出為 PDF */}
      <footer className="glass-header sticky bottom-0 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-center">
          <button
            onClick={handleSnapshot}
            disabled={snapshotting}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              snapshotting
                ? 'bg-[#00A651]/70 text-white cursor-wait'
                : 'bg-[#00A651] text-white hover:bg-[#00A651]/90'
            }`}
          >
            {snapshotting ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            )}
            {snapshotting ? '匯出中，請稍候…' : '匯出為 PDF'}
          </button>
        </div>
      </footer>
    </div>
  );
}
