import { useEffect, useRef, useState } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';
import { useDerived } from '../../hooks/useDerived';
import { navigate } from '../../lib/useHashRoute';
import { signOut } from '../../lib/cloud/auth';
import { aiEnabled } from '../../lib/ai';
import { ROLES } from '../../domain/model';
import { Chip, Lamp } from '../common/ui';

// 主導覽順序即方法論順序，五步驟分組＋完成度提示（桌面側欄與手機抽屜共用同一份）
function useNavGroups() {
  const opportunities = useProjectStore((s) => s.opportunities);
  const rounds = useProjectStore((s) => s.rounds);
  const plays = useProjectStore((s) => s.plays);
  const handoffs = useProjectStore((s) => s.handoffs);
  const workshops = useProjectStore((s) => s.workshops);
  const project = useProjectStore((s) => s.project);
  const { rollup, checkRun } = useDerived();

  const shortlisted = opportunities.filter((o) => o.shortlist?.included).length;
  const confirmedTemplates = plays.reduce(
    (sum, p) => sum + ['t1', 't2', 't3'].filter((k) => p.templates?.[k]?.confirmed).length, 0
  );

  return [
    { title: '工作台', items: [{ path: 'dashboard', label: '首頁總覽', hint: '' }] },
    {
      title: '步驟一 承接長清單',
      items: [{ path: 'longlist', label: '長清單承接與盤點', hint: opportunities.length ? `${opportunities.length} 個機會` : '未開始' }],
    },
    {
      title: '步驟二 評估與排序',
      items: [
        { path: 'criteria', label: '評估標準設定', hint: project?.criteria?.approved ? '已核定' : '未核定' },
        { path: 'scoring', label: '機會評分工作區', hint: rounds.length ? `第 ${rounds.length} 輪` : '未開始' },
        { path: 'matrix', label: '優先排序矩陣', hint: shortlisted ? `短名單 ${shortlisted}` : '—' },
        { path: 'workshop/1', label: '工作坊一（主持台）', hint: workshops.find((w) => w.n === 1)?.status === 'ended' ? '已結束' : '' },
      ],
    },
    {
      title: '步驟三 收斂策略方案',
      items: [{ path: 'plays', label: '策略方案編組', hint: `${plays.length} / 1–3` }],
    },
    {
      title: '步驟四 高階商業計劃',
      items: [{
        path: 'bizplan', label: '三模板與商業計劃',
        hint: plays.length ? `模板 ${confirmedTemplates}/${plays.length * 3}` : '—',
      }],
    },
    {
      title: '步驟五 疊加與時序',
      items: [
        { path: 'rollup', label: '疊加效益 Waterfall', hint: rollup.attainmentPct == null ? '—' : `${rollup.attainmentPct}%` },
        { path: 'sequencing', label: '時序與資源彙總', hint: '' },
        { path: 'consensus', label: '定位衝擊與共識', hint: '' },
        { path: 'workshop/2', label: '工作坊二（主持台）', hint: workshops.find((w) => w.n === 2)?.status === 'ended' ? '已結束' : '' },
      ],
    },
    {
      title: '交付',
      items: [
        { path: 'check', label: '綜合檢查', hint: checkRun.canDeliver ? '可交付' : '未過' },
        { path: 'handoff', label: '交付輸出', hint: handoffs.length ? `v${handoffs[0].version}` : '' },
      ],
    },
    {
      title: '協作',
      items: [{ path: 'board', label: '進度看板與稽核', hint: '' }],
    },
    { title: '設定', items: [{ path: 'settings', label: '設定與成員', hint: '' }] },
  ];
}

// touch＝手機抽屜：列高放大到 44px 觸控目標（桌面側欄維持緊湊）
function NavGroups({ activePath, onNavigate, touch = false }) {
  const groups = useNavGroups();
  return groups.map((g) => (
    <div key={g.title} className="px-3 pb-1 pt-3">
      <div className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-500">{g.title}</div>
      {g.items.map((item) => {
        const active = activePath === item.path
          || (item.path === 'plays' && activePath === 'plays')
          || (item.path === 'bizplan' && ['bizplan'].includes(activePath));
        return (
          <button
            key={item.path}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => { navigate(item.path); onNavigate?.(); }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 text-left transition ${
              touch ? 'min-h-11 py-2 text-sm' : 'py-1.5 text-[13px] pointer-coarse:min-h-9'
            } ${active ? 'bg-indigo-50 font-semibold text-indigo-800' : 'text-slate-700 hover:bg-slate-50'}`}
          >
            <span className="truncate">{item.label}</span>
            {/* slate-600：在白底與選中態 indigo-50 底上都 ≥4.5:1（slate-500 在 indigo-50 上 4.4 差一線） */}
            {item.hint ? <span className="shrink-0 text-[11px] text-slate-600">{item.hint}</span> : null}
          </button>
        );
      })}
    </div>
  ));
}

// 左側導覽（PRD 7.2.1 區 B）——常駐側欄，lg（1024px）以上才顯示；以下改用 MobileNav 抽屜
export default function SideNav({ activePath, ctx }) {
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <aside className="sticky top-14 hidden h-[calc(100vh-56px)] w-10 shrink-0 border-r border-slate-200 bg-white lg:block">
        <button type="button" onClick={() => setCollapsed(false)} className="mt-2 w-full text-slate-500 hover:text-slate-700 pointer-coarse:min-h-9" title="展開導覽">»</button>
      </aside>
    );
  }

  return (
    <aside className="sticky top-14 hidden h-[calc(100vh-56px)] w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-white pb-6 lg:block">
      <div className="flex justify-end px-2 pt-2">
        <button type="button" onClick={() => setCollapsed(true)} className="text-slate-500 hover:text-slate-600 pointer-coarse:min-h-9 pointer-coarse:min-w-9" title="收合導覽">«</button>
      </div>
      <NavGroups activePath={activePath} />
      {/* 1024–1279px 頂欄放不下角色標籤（側欄佔掉 240px）：改顯示在這裡；≥ xl 回到頂欄 */}
      {ctx && (
        <div className="mx-3 mt-4 border-t border-slate-100 pt-3 xl:hidden">
          <div className="mb-1 px-1 text-[11px] text-slate-500">你的角色</div>
          <Chip tone={ctx.editable ? 'brand' : 'idle'}>{ROLES[ctx.role]?.label || ctx.role}</Chip>
        </div>
      )}
    </aside>
  );
}

// 手機／平板直向的導覽抽屜（< lg）：導覽＋頂欄放不下的次要動作（AI／假設庫／評論／角色／登出／返回）
export function MobileNav({ open, onClose, ctx, activePath, onExit }) {
  const project = useProjectStore((s) => s.project);
  const openAssumptions = useUiStore((s) => s.openAssumptions);
  const openAi = useUiStore((s) => s.openAi);
  const openComments = useUiStore((s) => s.openComments);
  const { checkRun } = useDerived();
  const panelRef = useRef(null);
  const closeRef = useRef(null);

  // 焦點管理（aria-modal）：開啟時把焦點移進抽屜，關閉時還給原本的元素（選單鈕）
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    closeRef.current?.focus();
    return () => { if (before instanceof HTMLElement && document.contains(before)) before.focus(); };
  }, [open]);

  if (!open) return null;

  // Tab 在抽屜內循環，不跑到被遮住的背景頁面
  const trapTab = (e) => {
    if (e.key !== 'Tab') return;
    const items = panelRef.current?.querySelectorAll('a[href], button:not([disabled])');
    if (!items?.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!panelRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  // 先關導覽抽屜再開右側抽屜／換頁，兩個浮層不疊在一起
  const run = (fn) => () => { onClose(); fn(); };
  const toolBtn = 'flex min-h-11 items-center justify-center rounded-lg border px-2 text-sm font-medium';

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="導覽選單" onKeyDown={trapTab}>
      {/* 背景遮罩：滑鼠／觸控點擊關閉；鍵盤使用者走 ✕ 或 Esc，所以不進 Tab 順序 */}
      <button type="button" tabIndex={-1} aria-label="關閉導覽選單" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-slate-900/40" />
      <div ref={panelRef} className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 py-2 pl-4 pr-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">{project?.name}</div>
            <div className="text-[11px] leading-tight text-slate-500">第四堂 · 評估策略 Evaluate</div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="關閉導覽選單"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">✕</button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2" aria-label="主導覽">
          <NavGroups activePath={activePath} onNavigate={onClose} touch />
        </nav>

        <div className="space-y-2 border-t border-slate-200 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={run(() => navigate('check'))}
            className="flex min-h-11 w-full items-center justify-between rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
            <span>綜合檢查</span>
            <span className="flex items-center gap-1.5">{checkRun.results.map((r) => <Lamp key={r.code} lamp={r.lamp} />)}</span>
          </button>
          <div className={`grid gap-2 ${aiEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {aiEnabled && (
              <button type="button" onClick={run(() => openAi())} className={`${toolBtn} border-violet-200 bg-violet-50 text-violet-700`}>AI 協作</button>
            )}
            <button type="button" onClick={run(() => openAssumptions())} className={`${toolBtn} border-slate-200 text-slate-700`}>假設庫</button>
            <button type="button" onClick={run(() => openComments())} className={`${toolBtn} border-slate-200 text-slate-700`}>評論</button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex min-w-0 items-center gap-2">
              <Chip tone={ctx.editable ? 'brand' : 'idle'}>{ROLES[ctx.role]?.label || ctx.role}</Chip>
              <span className="truncate text-xs text-slate-500">{ctx.user.displayName || ctx.user.email}</span>
            </div>
            <button type="button" onClick={() => signOut()} className="flex min-h-11 shrink-0 items-center px-2 text-sm text-slate-600">登出</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a href="/" className={`${toolBtn} border-slate-200 text-slate-600`}>← 返回藍圖</a>
            <button type="button" onClick={run(onExit)} className={`${toolBtn} border-slate-200 text-slate-600`}>⌂ 專案清單</button>
          </div>
        </div>
      </div>
    </div>
  );
}
