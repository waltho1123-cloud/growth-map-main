import { useEffect, useState } from 'react';
import { useAuth } from './lib/cloud/auth';
import { useProjectStore, roleOf } from './store/useProjectStore';
import { canEdit } from './domain/model';
import { navigate } from './lib/useHashRoute';
import LoginGate from './components/Auth/LoginGate';
import ProjectPicker from './components/Projects/ProjectPicker';
import WorkspaceView from './components/Shell/WorkspaceView';

const SELECTED_KEY = 'eva_selected_project';

// storage 可能被瀏覽器政策封鎖（封鎖所有 cookie／隱私模式）——不得因此白屏，
// 降級為「不記住選擇」（Firebase auth 的持久化失敗它自己會處理）
const safeStorage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* 封鎖環境：本 session 內仍可運作，只是不記住 */ }
  },
};

export default function App() {
  const { user, loading } = useAuth();
  const [pid, setPid] = useState(() => safeStorage.get(SELECTED_KEY));

  const select = (next) => {
    safeStorage.set(SELECTED_KEY, next);
    setPid(next);
    navigate('dashboard');
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">載入中…</div>;
  }
  if (!user) return <LoginGate />;
  if (!pid) return <ProjectPicker user={user} onSelect={select} />;
  return <Workspace key={pid} pid={pid} user={user} onExit={() => select(null)} />;
}

function Workspace({ pid, user, onExit }) {
  const bind = useProjectStore((s) => s.bind);
  const unbind = useProjectStore((s) => s.unbind);
  const project = useProjectStore((s) => s.project);
  const projectLoaded = useProjectStore((s) => s.projectLoaded);
  const projectFromCache = useProjectStore((s) => s.projectFromCache);
  const projectError = useProjectStore((s) => s.projectError);
  const storeError = useProjectStore((s) => s.error);

  useEffect(() => {
    bind(pid, user.uid);
    // 清理（code-review #7）：離開 Workspace 拆掉全部 onSnapshot——
    // 否則 listener 掛著且死掉的不會復活、殘留 error 讓紅色橫幅永駐
    return () => unbind();
  }, [pid, user.uid, bind, unbind]);

  // 換帳號防護：目前帳號不是成員（或專案被刪）→ 回選擇頁。
  // 只信伺服器快照：受邀者剛自助加入時，第一個快照可能是本機快取裡「加入前」的文件，
  // 若據此踢人會把剛加入的成員彈回選擇頁（2026-09-09 雙人 UAT 抓到的 bug）。
  useEffect(() => {
    if (projectLoaded && !projectFromCache && (!project || !project.members?.[user.uid])) onExit();
  }, [projectLoaded, projectFromCache, project, user.uid, onExit]);
  // 專案本體讀不到（被刪／已非成員／權限被拒）：新監聽不會有任何快照、只有錯誤——
  // 若不處理會永遠卡在「載入專案中…」（2026-09-09 雙人 UAT：member 在工作台時 owner 刪專案）
  useEffect(() => {
    if (projectError && !projectLoaded) onExit();
  }, [projectError, projectLoaded, onExit]);

  if (!projectLoaded || !project) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">載入專案中…</div>;
  }

  const role = roleOf(project, user.uid);
  const editable = canEdit(role); // coach＝唯讀（規則層同步強制）
  const ctx = { user, role, editable, pid };

  // 版面與路由→頁面在 WorkspaceView（外殼不碰資料綁定，本機測試頁可單獨掛載）
  return <WorkspaceView ctx={ctx} onExit={onExit} storeError={storeError} />;
}
