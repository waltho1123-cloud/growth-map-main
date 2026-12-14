import { useEffect, useState } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';
import { useSyncStatus } from '../../store/useSyncStatus';
import { useDerived } from '../../hooks/useDerived';
import { navigate } from '../../lib/useHashRoute';
import { signOut } from '../../lib/cloud/auth';
import { aiEnabled } from '../../lib/ai';
import { ROLES } from '../../domain/model';
import { Lamp, Chip } from '../common/ui';

// 同其他單元的「頭像＋已同步」膠囊；狀態來自在途寫入計數（useSyncStatus）。
// 2026-09-10 修正「評分時頂列晃動」：第四堂每個評分都是一筆即發寫入、幾十毫秒就完成，
// 膠囊文字在「已同步／同步中…」間切換時寬度不同，右側整組按鈕跟著左右位移。
// 兩個對策：(1) 「同步中」只在寫入持續超過 SHOW_PENDING_MS 才顯示，短寫入不閃；
// (2) 文字以三種狀態的最寬字樣佔位（不可見，同格疊放），換文字不換寬度。
const SHOW_PENDING_MS = 400;

function useDelayedPending(pending, pendingCycle) {
  const isPending = pending > 0;
  // armedCycle＝計時器到期時所屬的那一輪；寫入結束（isPending=false）立刻回「已同步」，
  // 下一輪開始時 armedCycle 已過期，要再等一次延遲——不在 effect 內同步 setState（react-hooks 規則）。
  const [armedCycle, setArmedCycle] = useState(0);
  useEffect(() => {
    if (!isPending) return undefined;
    const t = setTimeout(() => setArmedCycle(pendingCycle), SHOW_PENDING_MS);
    return () => clearTimeout(t);
  }, [isPending, pendingCycle]);
  return isPending && armedCycle === pendingCycle;
}

const PILL_STATES = {
  error: { text: '同步失敗', cls: 'border-red-200 bg-red-50 text-red-700', dot: '⚠' },
  pending: { text: '同步中…', cls: 'border-amber-200 bg-amber-50 text-amber-700', dot: '⟳' },
  synced: { text: '已同步', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: '✓' },
};

function SyncPill({ user }) {
  const pending = useSyncStatus((s) => s.pending);
  const lastError = useSyncStatus((s) => s.lastError);
  const pendingCycle = useSyncStatus((s) => s.pendingCycle);
  const showPending = useDelayedPending(pending, pendingCycle);
  const tone = lastError ? PILL_STATES.error : showPending ? PILL_STATES.pending : PILL_STATES.synced;
  return (
    <span title={lastError || '雲端寫入狀態'} data-testid="sync-pill"
      aria-label={`雲端同步狀態：${tone.text}`}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-xs font-medium transition-colors sm:pr-2.5 ${tone.cls}`}>
      {user.photoURL ? (
        <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-6 w-6 rounded-full" />
      ) : (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
          {(user.displayName || user.email || '?').slice(0, 1).toUpperCase()}
        </span>
      )}
      {/* 手機（< sm）：只留狀態符號，三種符號同寬、換狀態不位移 */}
      <span aria-hidden="true" className="w-3 text-center sm:hidden">{tone.dot}</span>
      {/* 三種狀態疊在同一格，最寬者決定寬度：文字切換不改變版面 */}
      <span className="hidden text-center whitespace-nowrap sm:grid">
        {Object.values(PILL_STATES).map((st) => (
          <span key={st.text} aria-hidden="true" className="invisible col-start-1 row-start-1">{st.dot} {st.text}</span>
        ))}
        <span className="col-start-1 row-start-1" data-testid="sync-pill-label">{tone.dot} {tone.text}</span>
      </span>
    </span>
  );
}

// 頂欄（PRD 7.2.1 區 A）：專案切換 · 達標水位徽章 · CHK 燈號群 · 假設庫 · 使用者
// RWD：< lg 只留「漢堡鈕 · 專案名 · 達標 · 同步」，其餘動作在 MobileNav 抽屜（SideNav.jsx）；
// 每個項目都 shrink-0＋不換行，放不下時只有專案名會截斷——不再出現按鈕被擠成直排字。
export default function TopBar({ ctx, onExit, onOpenNav }) {
  const project = useProjectStore((s) => s.project);
  const openAssumptions = useUiStore((s) => s.openAssumptions);
  const openAi = useUiStore((s) => s.openAi);
  const openComments = useUiStore((s) => s.openComments);
  const { rollup, checkRun } = useDerived();

  const att = rollup.attainmentPct;
  const attTone = att == null ? 'bg-slate-200 text-slate-500'
    : att >= 100 ? 'bg-emerald-100 text-emerald-800'
    : att >= 80 ? 'bg-amber-100 text-amber-800'
    : 'bg-red-100 text-red-700';

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-slate-200 bg-white px-2 sm:gap-3 sm:px-4">
      <button type="button" onClick={onOpenNav} aria-label="開啟導覽選單"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden">
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M3 5.5h14M3 10h14M3 14.5h14" />
        </svg>
      </button>
      <a href="/" title="返回成長藍圖入口"
        className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 pointer-coarse:min-h-9 lg:flex">
        <span>←</span>
        <span>返回藍圖</span>
      </a>
      <button type="button" onClick={onExit} title="回專案清單"
        className="hidden shrink-0 whitespace-nowrap rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 pointer-coarse:min-h-9 lg:block">
        ⌂ 專案
      </button>
      <div className="hidden shrink-0 leading-tight xl:block">
        <div className="text-sm font-bold tracking-tight text-slate-900">
          {/* 小字版品牌綠用深階 #00804A（5.0:1，AA 小字合格）；大標題版保留 #00A651（大字 3:1 合格） */}
          <span className="text-[#00804A]">BW</span> 成長藍圖實作平台
        </div>
        <div className="text-[11px] leading-none text-slate-500">評估策略 (Evaluate)</div>
      </div>
      <div className="hidden h-7 w-px shrink-0 bg-slate-200 xl:block" />
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-slate-900">{project?.name}</div>
        <div className="truncate text-[11px] leading-none text-slate-500 xl:hidden">第四堂 · 評估策略 Evaluate</div>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        <button type="button" onClick={() => navigate('rollup')} title="疊加效益 ÷ 加速增長目標"
          className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold max-xl:min-h-9 pointer-coarse:min-h-9 ${attTone}`}>
          達標 {att == null ? '—' : `${att}%`}
        </button>

        <button type="button" onClick={() => navigate('check')} title="綜合檢查（點擊查看）"
          aria-label="綜合檢查燈號（點擊查看）"
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 hover:bg-slate-50 max-xl:min-h-9 pointer-coarse:min-h-9 sm:flex">
          {checkRun.results.map((r) => <Lamp key={r.code} lamp={r.lamp} />)}
        </button>

        {aiEnabled && (
          <button type="button" onClick={() => openAi()}
            className="hidden shrink-0 whitespace-nowrap rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-100 pointer-coarse:min-h-9 lg:block">
            AI 協作
          </button>
        )}
        <button type="button" onClick={() => openAssumptions()}
          className="hidden shrink-0 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 pointer-coarse:min-h-9 lg:block">
          假設庫
        </button>
        <button type="button" onClick={() => openComments()}
          className="hidden shrink-0 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 pointer-coarse:min-h-9 lg:block">
          評論
        </button>

        <div className="flex shrink-0 items-center gap-2 lg:border-l lg:border-slate-200 lg:pl-3">
          <SyncPill user={ctx.user} />
          {/* 角色標籤較長（如「負責人（R-LEAD）」），1024–1279px 放不下：xl 以上才顯示，其餘寬度在抽屜／設定頁看 */}
          <span className="hidden shrink-0 whitespace-nowrap xl:inline-flex">
            <Chip tone={ctx.editable ? 'brand' : 'idle'}>{ROLES[ctx.role]?.label || ctx.role}</Chip>
          </span>
          <button type="button" onClick={() => signOut()} className="hidden shrink-0 whitespace-nowrap text-xs text-slate-500 hover:text-slate-700 pointer-coarse:min-h-9 pointer-coarse:px-2 lg:block">登出</button>
        </div>
      </div>
    </header>
  );
}
