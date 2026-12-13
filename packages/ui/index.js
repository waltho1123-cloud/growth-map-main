// @growthmap/ui — 跨單元共用的全域錯誤邊界。
// 接住 render 與 lazy-chunk 載入失敗（含部署切換後自動重載仍失敗的情況），
// 以可操作的畫面取代整頁白屏。刻意用 React.createElement（非 JSX）撰寫：
// 共用包不經各單元的 JSX transform，純 JS 在任何單元（含 TS）都直接可用。
// 樣式內聯：邊界觸發時不可依賴任何外部 chunk。

import React from 'react';

const h = React.createElement;

export class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    // hasError 獨立於 error 值：throw null/undefined/0 等 falsy 值也必須觸發 fallback
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch() {
    // 部分單元的 loading 遮罩是 #root 外的 fixed 覆蓋層（由主畫面掛載時移除）——
    // 錯誤發生時主畫面掛不上來，遮罩會蓋住本 fallback；在此顯式清除。
    for (const id of this.props.clearOverlayIds || []) {
      try { document.getElementById(id)?.remove(); } catch { /* 清不掉也不影響 fallback 邏輯 */ }
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const subtitle = this.props.subtitle
      || '可能剛完成版本更新，或網路暫時不穩；重新載入即可回到最新狀態。';
    return h('div', {
      style: {
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#eef1f5', fontFamily: 'system-ui, -apple-system, sans-serif',
      },
    },
      h('div', {
        style: {
          background: '#fff', borderRadius: 16, padding: '32px 40px', maxWidth: 420,
          textAlign: 'center', boxShadow: '0 4px 24px rgba(16,42,67,.08)',
        },
      },
        h('div', { style: { fontSize: '1.125rem', fontWeight: 700, color: '#102A43', marginBottom: 8 } }, '頁面載入失敗'),
        h('div', { style: { color: '#486581', fontSize: '.875rem', lineHeight: 1.6, marginBottom: 20 } }, subtitle),
        h('button', {
          type: 'button',
          onClick: () => window.location.reload(),
          style: {
            background: '#00A651', color: '#fff', border: 'none', borderRadius: 8,
            padding: '10px 24px', fontSize: '.9rem', fontWeight: 600, cursor: 'pointer',
          },
        }, '重新載入')
      )
    );
  }
}

// ───────────────────────── ExportMenu ─────────────────────────
// 「匯出 ▾」選單鈕：行為（鍵盤、Esc、點外面關閉、視窗內定位、busy、a11y）共用，
// 外觀由使用端給 class。沒給對應 class 時才套內建中性外觀（inline style）。
// 模組頂層不碰 document／window（可在 SSR／測試環境 import）。

// SSR 時 useLayoutEffect 會警告；useEffect 在伺服器端不執行，兩者擇一
const useIsoLayoutEffect = typeof document !== 'undefined' ? React.useLayoutEffect : React.useEffect;

const MENU_GAP = 4;       // 按鈕與選單的間距
const VIEW_MARGIN = 8;    // 選單離視窗邊緣的最小距離

const DEFAULT_BUTTON_STYLE = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
  padding: '8px 14px', minHeight: 36, border: '1px solid #d0d7de', borderRadius: 8,
  background: '#fff', color: '#1f2937', fontSize: '.875rem', fontWeight: 600,
  cursor: 'pointer', fontFamily: 'inherit',
};
const DEFAULT_MENU_STYLE = {
  background: '#fff', border: '1px solid #d0d7de', borderRadius: 8, padding: 4,
  boxShadow: '0 4px 16px rgba(16,42,67,.12)',
};
const DEFAULT_ITEM_STYLE = {
  border: 'none', borderRadius: 6, background: 'transparent', color: '#1f2937',
  padding: '8px 12px', fontSize: '.875rem', fontFamily: 'inherit', cursor: 'pointer',
};

function Chevron() {
  return h('svg', {
    'aria-hidden': 'true', focusable: 'false', width: 12, height: 12, viewBox: '0 0 12 12',
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round',
    strokeLinejoin: 'round', style: { flex: 'none' },
  }, h('path', { d: 'M2.5 4.5 6 8l3.5-3.5' }));
}

function Spinner() {
  return h('svg', {
    'aria-hidden': 'true', focusable: 'false', width: 14, height: 14, viewBox: '0 0 14 14',
    fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', style: { flex: 'none' },
  },
    h('path', { d: 'M7 1.5a5.5 5.5 0 1 1-5.5 5.5', opacity: 0.9 },
      h('animateTransform', {
        attributeName: 'transform', type: 'rotate', from: '0 7 7', to: '360 7 7',
        dur: '0.8s', repeatCount: 'indefinite',
      })));
}

export function ExportMenu(props) {
  const {
    items, onSelect, label = '匯出', busyLabel = null, disabled = false,
    placement = 'bottom', align = 'start',
    className, buttonClassName, menuClassName, itemClassName, icon,
  } = props;

  const uid = React.useId();
  const menuId = `${uid}-menu`;
  const rootRef = React.useRef(null);
  const buttonRef = React.useRef(null);
  const menuRef = React.useRef(null);
  const itemRefs = React.useRef([]);
  const refocusAfterBlock = React.useRef(false); // 選取後等按鈕恢復可用再還焦點
  const pendingFocus = React.useRef(null); // 'first' | 'last' | null：鍵盤開啟後要聚焦的項目
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState(null); // { side, shift }：量測後才顯示，避免閃爍
  const [hoverIdx, setHoverIdx] = React.useState(-1);
  const [focusIdx, setFocusIdx] = React.useState(-1);

  const list = Array.isArray(items) ? items : [];
  const busy = typeof busyLabel === 'string' && busyLabel !== '';
  const blocked = busy || disabled;

  const close = React.useCallback((restoreFocus) => {
    setOpen(false);
    setHoverIdx(-1);
    setFocusIdx(-1);
    if (restoreFocus && buttonRef.current) buttonRef.current.focus();
  }, []);

  // busy／disabled 時強制關閉
  React.useEffect(() => { if (blocked) setOpen(false); }, [blocked]);

  // 選取項目後若單元把按鈕設成 disabled（匯出中），焦點會掉到 body；
  // 等 disabled 解除時，若焦點仍在 body／null（使用者沒移到別處）才放回按鈕
  React.useEffect(() => {
    if (blocked || !refocusAfterBlock.current) return;
    refocusAfterBlock.current = false;
    if (disarmRef.current) disarmRef.current();
    const a = document.activeElement;
    if ((!a || a === document.body) && buttonRef.current) buttonRef.current.focus();
  }, [blocked]);

  // 關閉時清掉量測結果，下次開啟重新量
  React.useEffect(() => { if (!open) setPos(null); }, [open]);

  // 開啟後量測：水平超出視窗就平移，垂直放不下且另一側放得下就翻面
  useIsoLayoutEffect(() => {
    if (!open || !menuRef.current || !buttonRef.current) return;
    const menu = menuRef.current;
    const btn = buttonRef.current.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    let shift = 0;
    if (mr.right > vw - VIEW_MARGIN) shift = vw - VIEW_MARGIN - mr.right;
    if (mr.left + shift < VIEW_MARGIN) shift = VIEW_MARGIN - mr.left;
    const below = vh - btn.bottom - MENU_GAP - VIEW_MARGIN;
    const above = btn.top - MENU_GAP - VIEW_MARGIN;
    let side = placement === 'top' ? 'top' : 'bottom';
    if (side === 'bottom' && mr.height > below && above > below) side = 'top';
    else if (side === 'top' && mr.height > above && below > above) side = 'bottom';
    setPos({ side, shift: Math.round(shift) });
  }, [open, placement, align, list.length]);

  // 鍵盤開啟後把焦點放到第一／最後一項（滑鼠與觸控不搶焦點）
  React.useEffect(() => {
    if (!open || !pos || !pendingFocus.current) return;
    const els = itemRefs.current.filter(Boolean);
    const el = pendingFocus.current === 'last' ? els[els.length - 1] : els[0];
    pendingFocus.current = null;
    if (el) el.focus();
  }, [open, pos]);

  // 開啟期間的全域監聽：Esc、點外面、resize／orientationchange
  React.useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(true); }
    };
    const onPointer = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) close(false);
    };
    const onResize = () => close(false);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [open, close]);

  const openMenu = (focusTarget) => {
    if (blocked || list.length === 0) return;
    pendingFocus.current = focusTarget;
    setOpen(true);
  };

  const onButtonClick = (e) => {
    if (blocked) return;
    if (open) { close(false); return; }
    // detail===0：鍵盤（Enter／Space）或輔助科技觸發 → 聚焦第一項；滑鼠／觸控不聚焦
    openMenu(e.detail === 0 ? 'first' : null);
  };

  const onButtonKeyDown = (e) => {
    if (blocked) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) openMenu('first'); else focusAt(0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (!open) openMenu('last'); else focusAt(-1); }
  };

  const focusAt = (index) => {
    const els = itemRefs.current.filter(Boolean);
    if (!els.length) return;
    const i = index < 0 ? els.length - 1 : index % els.length;
    els[i].focus();
  };

  const onMenuKeyDown = (e) => {
    const els = itemRefs.current.filter(Boolean);
    const cur = els.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(cur < 0 ? 0 : (cur + 1) % els.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(cur <= 0 ? -1 : cur - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0); }
    else if (e.key === 'End') { e.preventDefault(); focusAt(-1); }
    else if (e.key === 'Tab') {
      // 先把焦點放回按鈕，讓預設的 Tab 從按鈕往前／往後走，再關閉
      if (buttonRef.current) buttonRef.current.focus();
      close(false);
    }
  };

  const onRootBlur = (e) => {
    // 焦點移到容器外（relatedTarget 為 null＝點到非可聚焦處，交給 pointerdown 處理）
    const next = e.relatedTarget;
    if (open && next && rootRef.current && !rootRef.current.contains(next)) close(false);
  };

  // 武裝「按鈕恢復可用後還焦點」：使用者之後把焦點移到別處或點了別處就解除，不搶焦點
  const disarmRef = React.useRef(null);
  const armRefocus = () => {
    if (disarmRef.current) disarmRef.current();
    refocusAfterBlock.current = true;
    const off = () => {
      refocusAfterBlock.current = false;
      document.removeEventListener('focusin', off, true);
      document.removeEventListener('pointerdown', off, true);
      disarmRef.current = null;
    };
    document.addEventListener('focusin', off, true);
    document.addEventListener('pointerdown', off, true);
    disarmRef.current = off;
  };
  React.useEffect(() => () => { if (disarmRef.current) disarmRef.current(); }, []);

  const select = (key) => {
    close(true);
    armRefocus();
    if (typeof onSelect === 'function') onSelect(key);
  };

  const stretch = align === 'stretch';
  const side = pos ? pos.side : (placement === 'top' ? 'top' : 'bottom');
  const menuStyle = {
    position: 'absolute', zIndex: 50, boxSizing: 'border-box',
    minWidth: '100%', maxWidth: 'calc(100vw - 16px)',
    ...(stretch ? { width: '100%' } : { width: 'max-content' }),
    ...(align === 'end' ? { right: 0 } : { left: 0 }),
    ...(side === 'top' ? { bottom: '100%', marginBottom: MENU_GAP } : { top: '100%', marginTop: MENU_GAP }),
    transform: pos && pos.shift ? `translateX(${pos.shift}px)` : undefined,
    visibility: pos ? 'visible' : 'hidden',
    display: open ? undefined : 'none',
    ...(menuClassName ? null : DEFAULT_MENU_STYLE),
  };

  const labelText = busy ? busyLabel : label;

  return h('div', {
    ref: rootRef,
    className,
    style: { position: 'relative', ...(className ? null : { display: 'inline-block' }) },
    onBlur: onRootBlur,
  },
    h('button', {
      ref: buttonRef,
      type: 'button',
      className: buttonClassName,
      style: buttonClassName ? undefined : { ...DEFAULT_BUTTON_STYLE, ...(blocked ? { opacity: 0.7, cursor: 'default' } : null) },
      'aria-haspopup': 'menu',
      'aria-expanded': open ? 'true' : 'false',
      'aria-controls': menuId,
      'aria-busy': busy ? 'true' : undefined,
      disabled: blocked,
      onClick: onButtonClick,
      onKeyDown: onButtonKeyDown,
    },
      busy ? h(Spinner) : icon,
      h('span', { 'aria-live': 'polite' }, labelText),
      busy ? null : h(Chevron)),
    h('div', {
      ref: menuRef,
      id: menuId,
      role: 'menu',
      className: menuClassName,
      style: menuStyle,
      onKeyDown: onMenuKeyDown,
    }, list.map((it, i) => {
      const hot = !itemClassName && (hoverIdx === i || focusIdx === i);
      return h('button', {
        key: it.key,
        ref: (el) => { itemRefs.current[i] = el; },
        type: 'button',
        role: 'menuitem',
        tabIndex: -1,
        className: itemClassName,
        style: {
          display: 'block', width: '100%', minHeight: 44, boxSizing: 'border-box',
          textAlign: 'left', whiteSpace: stretch ? 'normal' : 'nowrap',
          ...(itemClassName ? null : {
            ...DEFAULT_ITEM_STYLE,
            background: hot ? '#eef2f7' : 'transparent',
            outline: focusIdx === i ? '2px solid #2563eb' : 'none',
            outlineOffset: -2,
          }),
        },
        onClick: () => select(it.key),
        onMouseEnter: () => setHoverIdx(i),
        onMouseLeave: () => setHoverIdx(-1),
        onFocus: () => setFocusIdx(i),
        onBlur: () => setFocusIdx((cur) => (cur === i ? -1 : cur)),
      },
        h('span', { style: { display: 'block' } }, it.label),
        it.hint ? h('span', {
          style: { display: 'block', fontSize: '.75rem', opacity: 0.65, fontWeight: 400, marginTop: 1 },
        }, it.hint) : null);
    })));
}
