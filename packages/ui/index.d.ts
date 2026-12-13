import * as React from 'react';

export interface AppErrorBoundaryProps {
  children?: React.ReactNode;
  /** 錯誤畫面副標文案；預設為版本更新/網路不穩說明 */
  subtitle?: string;
  /** fallback 顯示前需移除的 #root 外遮罩元素 id（如 momentum 的 app-loading） */
  clearOverlayIds?: string[];
}

export declare class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, { hasError: boolean; error: unknown }> {
  static getDerivedStateFromError(error: unknown): { hasError: boolean; error: unknown };
}

export interface ExportMenuItem {
  key: string;
  /** 例：「匯出簡報 PDF」 */
  label: string;
  /** 選填的小字說明，例：「16:9 投影片」 */
  hint?: string;
}

export interface ExportMenuProps {
  items: ExportMenuItem[];
  /** 選單項目被選取時呼叫（選單已先關閉、焦點已回到按鈕） */
  onSelect: (key: string) => void;
  /** 按鈕文字，預設「匯出」 */
  label?: string;
  /** 非空字串＝匯出進行中：按鈕改顯示這段文字、停用、不可展開（例：「簡報產生中 3/14…」） */
  busyLabel?: string | null;
  disabled?: boolean;
  /** 選單往下（預設）或往上展開；空間不夠時自動翻到另一側 */
  placement?: 'bottom' | 'top';
  /** 選單對齊按鈕的左緣（預設）、右緣，或與按鈕同寬（stretch 時項目文字可換行） */
  align?: 'start' | 'end' | 'stretch';
  /** 外層容器、按鈕、選單、項目的 class；沒給 buttonClassName／menuClassName／itemClassName 時各自套用內建的中性外觀 */
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  itemClassName?: string;
  /** 按鈕文字左側的圖示（選填） */
  icon?: React.ReactNode;
}

export declare function ExportMenu(props: ExportMenuProps): React.ReactElement;
