import { DriverData } from '@/types';

// 瀑布圖的共用算式：畫面上的圖（WaterfallChart）與簡報匯出（lib/deck）都從這裡取名稱與數值，確保兩邊一致。

// 名稱預設只取路徑最後一段；同名（例如好幾個「銷量」）才往上帶一層、再不行就再往上，
// 路徑完全相同時最後補 (2)(3) 序號。名稱不重複時結果與原本完全相同。
export function buildNames(drivers: DriverData[]): string[] {
  const segs = drivers.map((d) => d.name.split(' → '));
  const labelAt = (i: number, k: number) => {
    const parts = segs[i];
    const take = parts.slice(Math.max(0, parts.length - k));
    return (take.join(' ') || drivers[i].name);
  };
  const depth = drivers.map(() => 1);
  let names = drivers.map((_, i) => labelAt(i, 1));
  for (let round = 0; round < 12; round += 1) {
    const count = new Map<string, number>();
    names.forEach((n) => count.set(n, (count.get(n) ?? 0) + 1));
    let changed = false;
    names.forEach((n, i) => {
      if ((count.get(n) ?? 0) > 1 && depth[i] < segs[i].length) {
        depth[i] += 1;
        changed = true;
      }
    });
    if (!changed) break;
    names = drivers.map((_, i) => labelAt(i, depth[i]));
  }
  const seen = new Map<string, number>();
  return names.map((n) => {
    const c = (seen.get(n) ?? 0) + 1;
    seen.set(n, c);
    return c > 1 ? `${n} (${c})` : n;
  });
}

/** 瀑布圖畫面上的百分比標籤：+12.3% / -4.0%（與 WaterfallChart 的 label／tooltip 同一寫法） */
export function formatSignedPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
}

export type WaterfallMode = 'historical' | 'future';

export function driverValue(d: DriverData, mode: WaterfallMode): number {
  return mode === 'historical' ? d.historicalContribution : d.futureAssumption;
}
