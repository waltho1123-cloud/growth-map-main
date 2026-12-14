import { useCallback, useEffect, useId, useRef, useState } from 'react';

/** 兩段式確認的逾時：第一次點擊後這麼久沒有第二次動作，就自動恢復成一般狀態。 */
const ARMED_TIMEOUT_MS = 5000;

/**
 * 頁內兩段式確認（取代 window.confirm）：第一次點擊「預備」（armed），第二次點擊才真的執行。
 * 以下情況都會恢復成一般狀態：按「取消」、按 Esc、點容器以外的地方、用鍵盤把焦點移出容器、逾時。
 *
 * 用法：容器元素掛 `containerRef`（預備時顯示的確認鈕與取消鈕都要在裡面）、
 * 一般狀態的觸發鈕掛 `triggerRef`、預備時的「確定」鈕掛 `confirmRef`。
 * 用鍵盤預備後焦點會移到確定鈕；用鍵盤取消（Esc／取消鈕）後焦點會回到觸發鈕。
 * 預備時才出現的說明文字（例：「將連同 n 個子節點一併刪除」）掛 `hintId`，確定鈕用 aria-describedby 指向它，
 * 焦點移到確定鈕時螢幕閱讀器才會唸出（單靠 role=status 的動態插入，部分螢幕閱讀器不會唸）。
 */
export function useArmedConfirm() {
  const [armed, setArmed] = useState(false);
  const hintId = useId();
  const containerRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef(false);
  const focusConfirmRef = useRef(false);

  /** viaKeyboard：由鍵盤觸發時，預備後把焦點移到確定鈕（滑鼠／觸控不搶焦點）。 */
  const arm = useCallback((viaKeyboard = false) => {
    focusConfirmRef.current = viaKeyboard;
    setArmed(true);
  }, []);
  const disarm = useCallback((restoreFocus = false) => {
    restoreFocusRef.current = restoreFocus;
    setArmed(false);
  }, []);

  useEffect(() => {
    if (armed) {
      if (focusConfirmRef.current) confirmRef.current?.focus();
      focusConfirmRef.current = false;
    } else if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [armed]);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), ARMED_TIMEOUT_MS);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      restoreFocusRef.current = containerRef.current?.contains(document.activeElement) ?? false;
      setArmed(false);
    };
    // 用 click（capture）而不是 pointerdown 偵測「點別處」：預備時容器多一行提示，pointerdown 就解除會讓列高縮回、
    // 別顆按鈕在 pointerdown 與 click 之間被移走，第一下點擊落空（要按兩次）。click 在目標元素已決定之後才送達，
    // 此時版面再變也不影響這次點擊，所以「預備 A 後直接點 B 的 ×」一次就讓 B 進入預備。
    const onClick = (e: Event) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setArmed(false);
    };
    // 滑鼠按住期間（pointerdown 到 pointerup）的 focusin 不處理：Chrome 在 mousedown 就把焦點移到被按的按鈕，
    // 若此時解除預備，版面一樣會在 click 之前變動、吃掉這一下。這段期間交給上面的 click 判斷；
    // 只有鍵盤（Tab）造成的焦點離開才在 focusin 解除。
    let pointerHeld = false;
    const onPointerDown = () => { pointerHeld = true; };
    const onPointerEnd = () => { pointerHeld = false; };
    const onFocusIn = (e: FocusEvent) => {
      if (pointerHeld) return;
      if (containerRef.current && e.target instanceof Node && !containerRef.current.contains(e.target)) setArmed(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerup', onPointerEnd, true);
    document.addEventListener('pointercancel', onPointerEnd, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerup', onPointerEnd, true);
      document.removeEventListener('pointercancel', onPointerEnd, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [armed]);

  return { armed, arm, disarm, containerRef, triggerRef, confirmRef, hintId };
}
