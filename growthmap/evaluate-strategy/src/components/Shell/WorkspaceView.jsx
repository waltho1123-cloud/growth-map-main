import { useEffect, useState } from 'react';
import { useHashRoute } from '../../lib/useHashRoute';
import TopBar from './TopBar';
import SideNav, { MobileNav } from './SideNav';
import AssumptionsDrawer from '../pages/AssumptionsDrawer';
import AiDrawer from '../pages/AiDrawer';
import CommentsDrawer from '../pages/CommentsDrawer';
import P17Board from '../pages/P17Board';
import P01Dashboard from '../pages/P01Dashboard';
import P02Longlist from '../pages/P02Longlist';
import P03Criteria from '../pages/P03Criteria';
import P04Scoring from '../pages/P04Scoring';
import P05Matrix from '../pages/P05Matrix';
import P06Workshop from '../pages/P06Workshop';
import P07Plays from '../pages/P07Plays';
import P08Templates from '../pages/P08Templates';
import P09Bizplan from '../pages/P09Bizplan';
import BizplanHub from '../pages/BizplanHub';
import P10Rollup from '../pages/P10Rollup';
import P11Sequencing from '../pages/P11Sequencing';
import P12Consensus from '../pages/P12Consensus';
import P13Check from '../pages/P13Check';
import P14Handoff from '../pages/P14Handoff';
import SettingsPage from '../pages/SettingsPage';

function pageFor(route, ctx) {
  switch (route.path) {
    case 'dashboard': return <P01Dashboard ctx={ctx} />;
    case 'longlist': return <P02Longlist ctx={ctx} />;
    case 'criteria': return <P03Criteria ctx={ctx} />;
    case 'scoring': return <P04Scoring ctx={ctx} />;
    case 'matrix': return <P05Matrix ctx={ctx} />;
    case 'workshop': return <P06Workshop ctx={ctx} n={Number(route.parts[1]) === 2 ? 2 : 1} />;
    case 'plays':
      if (route.parts[1] && route.parts[2] === 'templates') return <P08Templates ctx={ctx} playId={route.parts[1]} />;
      if (route.parts[1] && route.parts[2] === 'bizplan') return <P09Bizplan ctx={ctx} playId={route.parts[1]} />;
      return <P07Plays ctx={ctx} />;
    case 'bizplan': return <BizplanHub ctx={ctx} />;
    case 'rollup': return <P10Rollup ctx={ctx} />;
    case 'sequencing': return <P11Sequencing ctx={ctx} />;
    case 'consensus': return <P12Consensus ctx={ctx} />;
    case 'check': return <P13Check ctx={ctx} />;
    case 'handoff': return <P14Handoff ctx={ctx} />;
    case 'board': return <P17Board ctx={ctx} />;
    case 'settings': return <SettingsPage ctx={ctx} />;
    default: return <P01Dashboard ctx={ctx} />;
  }
}

// 工作台外殼（PRD 7.2.1）：頂欄＋左側導覽＋頁面＋右側抽屜。
// 資料綁定（bind／成員資格防護）留在 App 的 Workspace；這裡只管版面與路由→頁面。
//
// RWD（2026-12-13）：lg（1024px）以上是常駐側欄；以下側欄改成由頂欄漢堡鈕開啟的抽屜，
// 頂欄的次要動作（AI／假設庫／評論／角色／登出／返回）也收進抽屜——
// 修正前側欄在手機上固定佔 240px、頂欄按鈕不換行，內容區只剩約 150px 且整頁水平溢出。
export default function WorkspaceView({ ctx, onExit, storeError }) {
  const route = useHashRoute();
  const [navOpen, setNavOpen] = useState(false);
  const routeKey = route.parts.join('/');

  // 換頁即關抽屜（render 期調整 state，不用 effect——同 ui.jsx 的 useDraft 做法）
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (seenRoute !== routeKey) {
    setSeenRoute(routeKey);
    if (navOpen) setNavOpen(false);
  }

  // 抽屜開啟時鎖背景捲動、Esc 關閉；視窗放大到 ≥ lg（平板轉橫向、拉寬視窗）時自動關閉——
  // 抽屜本身是 lg:hidden，不關的話畫面上看不到抽屜、背景捲動卻還鎖著。
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setNavOpen(false); };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onDesktop = (e) => { if (e.matches) setNavOpen(false); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onDesktop);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onDesktop);
    };
  }, [navOpen]);

  return (
    <div className="min-h-screen bg-slate-100">
      <TopBar ctx={ctx} onExit={onExit} onOpenNav={() => setNavOpen(true)} />
      {storeError && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-1.5 text-xs text-red-700">
          雲端同步異常：{storeError}
        </div>
      )}
      <div className="flex">
        <SideNav activePath={route.path} ctx={ctx} />
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-4 sm:py-5 lg:px-6">
          <div className="mx-auto max-w-[1440px]">{pageFor(route, ctx)}</div>
        </main>
      </div>
      <MobileNav open={navOpen} onClose={() => setNavOpen(false)} ctx={ctx} activePath={route.path} onExit={onExit} />
      <AssumptionsDrawer ctx={ctx} />
      <AiDrawer ctx={ctx} />
      <CommentsDrawer ctx={ctx} />
    </div>
  );
}
