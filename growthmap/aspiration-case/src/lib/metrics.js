// 畫面與簡報共用的算式（純函式）。App.jsx 與簡報組版都由這裡取值，確保兩邊數字一致。
// 金額單位一律「億」。

import { SHARE_THRESHOLD } from './marketLayers.js'

// 年複合成長率（%）：起訖任一為空或 ≤ 0 時回 0（畫面顯示為「—」）
export function calcCAGR(start, end, years = 3) {
  if (!start || start <= 0 || !end || end <= 0) return 0
  return (Math.pow(end / start, 1 / years) - 1) * 100
}

// 安索夫四格 2028 營收合計（客戶視角營收總計）
export function sumRevenue(partA) {
  return partA.reduce((sum, row) => sum + row.revenue2028, 0)
}

// 市佔率低於門檻（講義 p31–32）的維度數
export function countLowShare(partA) {
  return partA.filter((r) => r.marketShare2028 > 0 && r.marketShare2028 < SHARE_THRESHOLD).length
}

// 成長差距＝加速增長目標減自然增長目標，不為負（與 @growthmap/contracts 的 growthGap 同義）
export function growthGap(naturalTarget, aspirationTarget) {
  const n = Number(naturalTarget)
  const a = Number(aspirationTarget)
  return Math.max((Number.isFinite(a) ? a : 0) - (Number.isFinite(n) ? n : 0), 0)
}
