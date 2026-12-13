import { useMemo, useRef, useState } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { updateProject, updateSubDoc } from '../../lib/db';
import { defaultDividers, quadrantOf } from '../../domain/matrix';
import { checkGr3 } from '../../domain/guards';
import { logEvent } from '../../lib/events';
import { navigate } from '../../lib/useHashRoute';
import { Section, Btn, Chip, EmptyState, Modal, TextArea, NumInput } from '../common/ui';
import MatrixChart from './P05MatrixChart';

// P-05 優先排序矩陣與短名單：相對判讀、可拖曳象限線（PD-02）、GR-3、短名單決策
// 畫布本體在 P05MatrixChart.jsx（依容器寬度排版、泡泡錯開、名稱避讓）

export default function P05Matrix({ ctx }) {
  const project = useProjectStore((s) => s.project);
  const opportunities = useProjectStore((s) => s.opportunities);
  const [hoverId, setHoverId] = useState(null);
  const [sizeBy, setSizeBy] = useState('tam'); // tam | estRevenue
  const [excludeTarget, setExcludeTarget] = useState(null);
  const [excludeReason, setExcludeReason] = useState('');
  const matrixBoxRef = useRef(null);
  const [dragDividers, setDragDividers] = useState(null);
  // 顯示範圍：focus＝聚焦在實際落點（預設，落點集中時才看得清楚）；full＝完整 0.5–5 量表
  const [range, setRange] = useState('focus');
  const [exporting, setExporting] = useState(false);

  // FR-04-08 矩陣快照匯出（PNG，供投影片/報告）
  const exportPng = async () => {
    if (!matrixBoxRef.current || exporting) return;
    setExporting(true);
    try {
      const { default: html2canvas } = await import('html2canvas-pro');
      const canvas = await html2canvas(matrixBoxRef.current, { scale: 2, backgroundColor: '#ffffff' });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `優先排序矩陣_${project?.name || ''}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  // useMemo：畫布的版面計算以這幾個陣列為相依，滑鼠移過（hover）重繪時不必重算
  const scored = useMemo(
    () => opportunities.filter((o) => o.lastAggregate?.axes && !o.excluded?.flag),
    [opportunities],
  );
  const excluded = opportunities.filter((o) => o.excluded?.flag);
  const savedDividers = project?.matrixDividers;
  // 已存檔（或預設中位數）的分隔線：畫布的聚焦範圍以它為準，拖曳途中不變
  const baseDividers = useMemo(
    () => savedDividers || defaultDividers(scored.map((o) => o.lastAggregate.axes)),
    [savedDividers, scored],
  );
  const dividers = dragDividers || baseDividers;

  const shortlist = opportunities.filter((o) => o.shortlist?.included);

  const sorted = useMemo(
    () => [...scored].sort((a, b) => (b.lastAggregate?.total || 0) - (a.lastAggregate?.total || 0)),
    [scored],
  );
  // 名次（排序表的 #n）：泡泡內顯示同一個數字，圖與表互相對照
  const rankOf = useMemo(() => Object.fromEntries(sorted.map((o, i) => [o.id, i + 1])), [sorted]);

  if (scored.length === 0) {
    return (
      <EmptyState text="還沒有分數可以畫矩陣。等第一輪評分關閉後，落點就會出現。"
        actionLabel="前往評分工作區" onAction={() => navigate('scoring')} />
    );
  }

  // 表單/鍵盤路徑寫入分隔線（與拖曳同一個 matrixDividers；夾在量表值域內）
  const setDividerValue = (axis, v) => {
    const clamped = Math.round(Math.min(5, Math.max(0.5, Number(v) || 3)) * 10) / 10;
    updateProject(project.id, {
      matrixDividers: {
        x: axis === 'x' ? clamped : Math.round(dividers.x * 10) / 10,
        y: axis === 'y' ? clamped : Math.round(dividers.y * 10) / 10,
      },
    });
  };

  const onDragEnd = () => {
    if (dragDividers && ctx.editable) {
      updateProject(project.id, { matrixDividers: { x: Math.round(dragDividers.x * 10) / 10, y: Math.round(dragDividers.y * 10) / 10 } });
    }
    setDragDividers(null);
  };

  const toggleShortlist = async (o) => {
    if (!ctx.editable) return;
    if (o.shortlist?.included) {
      await updateSubDoc(project.id, 'opportunities', o.id, {
        shortlist: { included: false, reason: '', decidedBy: ctx.user.uid, decidedAt: Date.now() },
        status: 'scored',
      });
      return;
    }
    if (checkGr3(o.opportunityName).flagged) return; // GR-3：無效名稱不得入短名單
    await updateSubDoc(project.id, 'opportunities', o.id, {
      shortlist: { included: true, reason: '', decidedBy: ctx.user.uid, decidedAt: Date.now() },
      excluded: { flag: false, reason: '', decidedBy: null, decidedAt: null },
      status: 'shortlisted',
    });
    logEvent(project.id, 'matrix.shortlist_changed', { oppId: o.id, included: true }, ctx.user.uid); // EVT-06
  };

  const confirmExclude = async () => {
    if (!excludeReason.trim()) return; // CFM-01 必填理由
    await updateSubDoc(project.id, 'opportunities', excludeTarget.id, {
      excluded: { flag: true, reason: excludeReason.trim(), decidedBy: ctx.user.uid, decidedAt: Date.now() },
      shortlist: { included: false, reason: '', decidedBy: ctx.user.uid, decidedAt: Date.now() },
    });
    setExcludeTarget(null);
    setExcludeReason('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">優先排序矩陣與短名單</h2>
          <p className="text-xs text-slate-600">
            這是<b>相對判讀</b>，不是機械切線（PD-02：分隔線預設取資料中位數，可拖曳）。泡泡必須顯示機會點名稱（GR-3）。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-xs text-slate-600">顯示範圍</span>
            <div className="flex overflow-hidden rounded-lg border border-slate-300">
              {[['focus', '聚焦落點'], ['full', '完整量表']].map(([v, label]) => (
                <button key={v} type="button" onClick={() => setRange(v)} aria-pressed={range === v}
                  className={`whitespace-nowrap px-3 py-1.5 text-xs max-xl:min-h-9 ${range === v ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-xs text-slate-600">泡泡大小＝</span>
            <div className="flex overflow-hidden rounded-lg border border-slate-300">
              {[['tam', 'TAM'], ['estRevenue', '預估營收']].map(([v, label]) => (
                <button key={v} type="button" onClick={() => setSizeBy(v)} aria-pressed={sizeBy === v}
                  className={`whitespace-nowrap px-3 py-1.5 text-xs max-xl:min-h-9 ${sizeBy === v ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* 拖曳的鍵盤／表單替代路徑（PRD 7.9）：number input 原生支援方向鍵微調 */}
          <div className="flex items-center gap-1.5">
            <span className="whitespace-nowrap text-xs text-slate-600">分隔線</span>
            <span className="text-[11px] text-slate-600">X</span>
            <div className="w-16">
              <NumInput value={Math.round(dividers.x * 10) / 10} disabled={!ctx.editable}
                ariaLabel="執行難易度分隔線位置（0.5 到 5，可用方向鍵調整）"
                onCommit={(v) => setDividerValue('x', v)} />
            </div>
            <span className="text-[11px] text-slate-600">Y</span>
            <div className="w-16">
              <NumInput value={Math.round(dividers.y * 10) / 10} disabled={!ctx.editable}
                ariaLabel="機會吸引力分隔線位置（0.5 到 5，可用方向鍵調整）"
                onCommit={(v) => setDividerValue('y', v)} />
            </div>
          </div>
          {ctx.editable && project?.matrixDividers && (
            <Btn kind="ghost" onClick={() => updateProject(project.id, { matrixDividers: null })}>重設分隔線</Btn>
          )}
          <Btn onClick={exportPng} disabled={exporting}>{exporting ? '匯出中…' : '匯出 PNG'}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* 區 1 矩陣畫布 */}
        <Section className="xl:col-span-3">
          <MatrixChart
            scored={scored} rankOf={rankOf} sizeBy={sizeBy}
            dividers={dividers} baseDividers={baseDividers} range={range}
            hoverId={hoverId} onHover={setHoverId} editable={ctx.editable}
            onToggle={toggleShortlist} onDragDividers={setDragDividers} onDragEnd={onDragEnd}
            boxRef={matrixBoxRef}
          />
          <p className="mt-2 text-center text-[11px] leading-relaxed text-slate-500">
            泡泡內數字＝排序表名次｜點擊泡泡＝納入／移出短名單（粗框＝已入短名單；紅點＝GR-3 名稱無效）
          </p>
        </Section>

        {/* 區 2 排序表格 */}
        <Section className="xl:col-span-2" title={`排序表（依總分）`}
          aside={<Chip tone={shortlist.length >= 1 && shortlist.length <= 3 ? 'ok' : shortlist.length > 5 ? 'fail' : 'warn'}>短名單 {shortlist.length}／1–3</Chip>}>
          <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
            {sorted.map((o, i) => {
              const agg = o.lastAggregate;
              const q = quadrantOf(agg.axes, dividers);
              const gr3 = checkGr3(o.opportunityName);
              return (
                <div key={o.id}
                  onMouseEnter={() => setHoverId(o.id)} onMouseLeave={() => setHoverId(null)}
                  className={`rounded-lg border px-2.5 py-2 transition ${hoverId === o.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 break-words">
                      <span className="mr-1 text-xs tabular-nums text-slate-500">#{i + 1}</span>
                      <span className="text-[13px] font-medium text-slate-800">{o.opportunityName || '（未命名）'}</span>
                    </div>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{agg.total}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Chip tone={q.key === 'must' ? 'ok' : q.key === 'bigbet' ? 'warn' : q.key === 'quickwin' ? 'brand' : 'idle'}>{q.short}</Chip>
                    {agg.needsReview && <Chip tone="fail">需複議</Chip>}
                    {gr3.flagged && <Chip tone="fail">GR-3</Chip>}
                    <span className="text-[11px] text-slate-500">Y {agg.axes.y}｜X {agg.axes.x}</span>
                    {ctx.editable && (
                      <span className="ml-auto flex gap-1 max-xl:gap-2">
                        <button type="button"
                          disabled={gr3.flagged && !o.shortlist?.included}
                          onClick={() => toggleShortlist(o)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium max-xl:min-h-9 ${o.shortlist?.included ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'} disabled:cursor-not-allowed disabled:opacity-40`}>
                          {o.shortlist?.included ? '移出短名單' : '納入短名單'}
                        </button>
                        <button type="button" onClick={() => { setExcludeTarget(o); setExcludeReason(''); }}
                          className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-200 max-xl:min-h-9">
                          不再列為優先
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {excluded.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2">
              <div className="mb-1 text-xs font-semibold text-slate-500">保留池（不刪除）</div>
              {excluded.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-1 text-xs text-slate-500">
                  <span className="line-through">{o.opportunityName}</span>
                  {ctx.editable && (
                    <button type="button" className="text-indigo-600 hover:underline max-xl:min-h-9 max-xl:px-2"
                      onClick={() => updateSubDoc(project.id, 'opportunities', o.id, { excluded: { flag: false, reason: '', decidedBy: ctx.user.uid, decidedAt: Date.now() } })}>
                      撿回
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      {shortlist.length > 0 && (
        <div className="flex justify-end">
          <Btn kind="primary" onClick={() => navigate('plays')}>短名單完成，前往編組策略方案 →</Btn>
        </div>
      )}

      {/* CFM-01 不再列為優先：必填理由 */}
      <Modal open={!!excludeTarget} title="標記「不再列為優先」" onClose={() => setExcludeTarget(null)}>
        <p className="mb-3 text-sm leading-relaxed text-slate-700">
          「{excludeTarget?.opportunityName}」會移出短名單，但資料會保留在保留池（不刪除）。請說明不再列為優先的理由（必填）。
        </p>
        <TextArea value={excludeReason} onCommit={setExcludeReason} rows={3} placeholder="理由…" />
        <div className="mt-3 flex justify-end gap-2">
          <Btn onClick={() => setExcludeTarget(null)}>取消</Btn>
          <Btn kind="danger" disabled={!excludeReason.trim()} onClick={confirmExclude}>確認</Btn>
        </div>
      </Modal>
    </div>
  );
}
