// 單元二（Aspiration Case）→ 簡報規格。純函式：不碰 DOM、不讀 store，資料與日期由呼叫端傳入。
// 版面、縮字、輸出都由 @growthmap/deck 處理；這裡只決定「每張投影片放什麼」與分頁／截斷。
// 判讀規則與算式一律重用 marketLayers.js／metrics.js（畫面同一份），不在此重寫。

import { clampText } from '@growthmap/deck'
import {
  MARKET_LAYERS,
  SHARE_THRESHOLD,
  ANSOFF_TAGS,
  BUSINESS_MODEL_OPTIONS,
  effectiveBusinessModel,
  marketLayerWarnings,
  shareWarning,
  somConsistency,
  pctOf,
} from '../marketLayers.js'
import { calcCAGR, sumRevenue, countLowShare, growthGap } from '../metrics.js'

export const UNIT_LABEL = '成長藍圖｜第二堂\u3000Aspiration Case'
const EMPTY = '尚未填寫'

const finite = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
// 數字寫法只由「值」決定、與所在頁面或版位無關：同一個數字在整份簡報每一頁寫法相同。
// 一般資料與畫面同格式（營收固定 1 位小數、規模／比率最多 1 位小數）；數字很大時改大單位（億→兆、%→萬%），
// 每個數字都保留 1 位小數（兆在 10 萬以上才去小數），數值不變、只換寫法。
const loc = (n, min, max) => finite(n).toLocaleString('zh-TW', { minimumFractionDigits: min, maximumFractionDigits: max })
const BIG = 1e5
/**
 * 一組金額（同一張表、同一張圖、同一組並排卡片，以及直接引用它們的句子）共用一個單位與小數位數：
 * 依組內最大絕對值決定億或兆（10 萬億以上用兆）；小數位數預設 1 位，若組內有非 0 的值會被寫成 0，
 * 就加到至少兩位有效數字（上限 3 位）。mode 'fixed'＝營收類固定小數；'max'＝規模類（億時最多 d 位、兆時固定 d 位）。
 */
export function moneyGroup(values) {
  const vals = values.map(finite)
  const maxAbs = Math.max(0, ...vals.map(Math.abs))
  const unit = maxAbs >= BIG ? '兆' : '億'
  const div = unit === '兆' ? 1e4 : 1
  // 小數位數：預設 1 位；最大值已達 10 萬單位時（寫成 12 字以上會縮字）去掉小數
  let d = maxAbs / div >= BIG ? 0 : 1
  for (const v of vals) {
    const x = Math.abs(v) / div
    while (x > 0 && d < 3 && Math.round(x * 10 ** d) < 10) d++
  }
  return {
    unit,
    d,
    scale: (n) => finite(n) / div,
    fmt: (n, mode = 'fixed') => `${loc(finite(n) / div, mode === 'max' && unit === '億' ? 0 : d, d)} ${unit}`,
  }
}
/** 單一金額（單位億）的寫法，等同只有它自己一組。 */
export function formatYi(n, mode = 'fixed') {
  return moneyGroup([n]).fmt(n, mode)
}
/** 百分比（%，最多 1 位小數）；10 萬以上改「萬%」。 */
export function formatPercent(n) {
  const v = finite(n)
  return Math.abs(v) < BIG ? `${loc(v, 0, 1)}%` : `${loc(v / 1e4, 0, 1)}萬%`
}
/** 倍數（X）；10 萬以上改「萬 X」。 */
export function formatTimes(n) {
  const v = finite(n)
  return Math.abs(v) < BIG ? `${loc(v, 0, 1)} X` : `${loc(v / 1e4, 0, 1)} 萬 X`
}
const yiIn = (g, n, mode) => (finite(n) > 0 ? g.fmt(n, mode) : EMPTY)
const pct = formatPercent
const cagrText = (v) => (v > 0 ? `${v.toFixed(1)}%` : '—')
const text = (s) => (typeof s === 'string' ? s.trim() : '')
const orEmpty = (s, max) => (text(s) ? clampText(text(s), max) : EMPTY)

const CATEGORY_LABELS = { core: '既有市場/產品', newProd: '新產品/服務', newMarket: '新市場/客戶', newModel: '新商業模式' }
const BOTTLENECKS = [
  ['procurement', '採購'],
  ['manufacturing', '製造'],
  ['logistics', '物流'],
  ['tech', '技術'],
]

const pad = (n) => String(n).padStart(2, '0')
export function formatDeckDate(now) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date()
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}

/** 簡報檔名（不含副檔名）：Aspiration_Case_{公司名}_簡報；沒有公司名就省略那段 */
export function deckFileBase(companyName) {
  const safe = text(companyName).replace(/[\\/:*?"<>|\s]+/g, ' ').trim()
  const short = safe ? clampText(safe, 24).replace(/…$/, '') : ''
  return short ? `Aspiration_Case_${short}_簡報` : 'Aspiration_Case_簡報'
}

export function buildAspirationDeck(data, { now = new Date() } = {}) {
  const companyInfo = data?.companyInfo || {}
  const partA = Array.isArray(data?.partA) ? data.partA : []
  const partB = data?.partB || {}
  const partC = Array.isArray(data?.partC) ? data.partC : []
  const layers = data?.tamSamSom || {}

  const name = text(companyInfo.name)
  const revenue2025 = finite(companyInfo.revenue2025)
  const naturalTarget = finite(companyInfo.naturalGrowth?.targetRevenue2028)
  const aspirationTarget = finite(companyInfo.aspirationGrowth?.targetRevenue2028)
  const naturalCAGR = calcCAGR(revenue2025, naturalTarget)
  const aspirationCAGR = calcCAGR(revenue2025, aspirationTarget)
  const gap = growthGap(naturalTarget, aspirationTarget)
  const subtotal = sumRevenue(partA.map((r) => ({ revenue2028: finite(r.revenue2028) })))
  const somSize = finite(layers.som?.size)
  const somCheck = somConsistency(subtotal, somSize)
  const lowShareCount = countLowShare(partA)

  const sections = ['總目標', '市場破框', '安索夫矩陣落地', '股東面向：TSR', '供應鏈瓶頸與最終決策']
  const tagOf = (i) => `${pad(i + 1)}\u3000${sections[i]}`
  const slides = []

  // ── 封面、目錄 ──
  slides.push({
    kind: 'cover',
    hero: 'ASPIRATION',
    title: '建立加速增長情境',
    subtitle: name ? `第二堂\u3000Aspiration Case｜${clampText(name, 28)}` : '第二堂\u3000Aspiration Case',
    kicker: '商周百億 CEO 工作坊｜成長藍圖實作平台',
    date: formatDeckDate(now),
  })
  slides.push({ kind: 'agenda', items: sections })

  // ── 01 總目標 ──
  slides.push({ kind: 'section', no: '01', title: sections[0], subtitle: '2025 基準營收、自然增長與加速增長的 2028 目標' })
  const revenueBars = [
    ['2025 營收', revenue2025],
    ['自然增長 2028', naturalTarget],
    ['加速增長 2028', aspirationTarget],
  ]
  const hasRevenue = revenueBars.some(([, v]) => v > 0)
  const g1 = moneyGroup([revenue2025, naturalTarget, aspirationTarget, gap])
  slides.push({
    kind: 'content',
    title: '總目標：從 2025 基準到 2028 加速增長',
    tag: tagOf(0),
    cols: [3, 2],
    rows: [1, 2],
    blocks: [
      {
        type: 'kpis', colSpan: 2, col: 1, row: 1,
        items: [
          { value: yiIn(g1, revenue2025), label: '2025 年營收（基準）' },
          { value: yiIn(g1, naturalTarget), label: '2028 自然增長目標' },
          { value: yiIn(g1, aspirationTarget), label: '2028 加速增長目標', tone: 'dark' },
          { value: aspirationTarget > 0 && naturalTarget > 0 ? yiIn(g1, gap) : EMPTY, label: '成長差距（加速減自然）', tone: 'warn' },
        ],
      },
      hasRevenue
        ? {
            type: 'bars', col: 1, row: 2,
            categories: revenueBars.map(([k]) => k),
            series: [{ values: revenueBars.map(([, v]) => g1.scale(v)) }],
            valueLabels: [revenueBars.map(([, v]) => yiIn(g1, v))],
            compactAxis: false,
            axisUnit: g1.unit,
            highlight: 2,
          }
        : { type: 'empty', col: 1, row: 2, title: '尚未填寫營收', hint: '請先在「基本資訊與總目標設定」填入營收。' },
      {
        type: 'panel', col: 2, row: 2, title: '兩種情境的年複合成長率',
        lines: [
          `自然增長情境 CAGR：${cagrText(naturalCAGR)}`,
          `加速增長情境 CAGR：${cagrText(aspirationCAGR)}`,
          '以 2025 年營收為基準、三年（2025 至 2028）複合計算。',
        ],
      },
    ],
    note: `金額單位：${g1.unit}`,
  })

  // ── 02 市場破框 ──
  slides.push({ kind: 'section', no: '02', title: sections[1], subtitle: 'TAM／SAM／SOM：先描述需求、再估規模，層層收斂' })
  const sizes = MARKET_LAYERS.map((l) => finite(layers[l.key]?.size))
  const hasSizes = sizes.some((v) => v > 0)
  const g2 = moneyGroup(sizes)
  const layerTruncated = MARKET_LAYERS.some((l) => text(layers[l.key]?.description).length > 44)
  const layerWarnings = marketLayerWarnings(layers)
  const summary = hasSizes
    ? `TAM ${g2.fmt(sizes[0], 'max')} → SAM ${g2.fmt(sizes[1], 'max')}（占 TAM ${pctOf(sizes[1], sizes[0])}）→ SOM ${g2.fmt(sizes[2], 'max')}（占 SAM ${pctOf(sizes[2], sizes[1])}）`
    : '尚未填寫三層市場規模。'
  slides.push({
    kind: 'content',
    title: '市場破框：TAM／SAM／SOM',
    tag: tagOf(1),
    cols: [1, 1],
    rows: [3, 2],
    blocks: [
      hasSizes
        ? {
            type: 'bars', orientation: 'horizontal', col: 1, row: 1,
            categories: MARKET_LAYERS.map((l) => l.code),
            series: [{ values: sizes.map(g2.scale) }],
            valueLabels: [sizes.map((v) => yiIn(g2, v, 'max'))],
            compactAxis: false,
            axisUnit: g2.unit,
            highlight: 2,
          }
        : { type: 'empty', col: 1, row: 1, title: '尚未估算市場規模', hint: '請先描述需求，再填入 TAM／SAM／SOM 規模（億）。' },
      {
        type: 'facts', col: 2, row: 1, columns: 1,
        items: MARKET_LAYERS.map((l) => ({ label: l.code, value: orEmpty(layers[l.key]?.description, 44) })),
      },
      {
        type: 'callout', colSpan: 2, col: 1, row: 2, title: '市場層層收斂與判讀',
        text: [summary, ...layerWarnings.map((w) => `⚠ ${w}`)],
      },
    ],
    note: `規模單位：${g2.unit}；判讀規則同畫面（SAM 不等於 TAM、SOM 不超過 SAM）${layerTruncated ? '；過長的說明已截短，完整內容詳見報告 PDF' : ''}`,
  })

  // ── 03 安索夫矩陣落地 ──
  slides.push({ kind: 'section', no: '03', title: sections[2], subtitle: '把 TAM 落地到四種成長路徑：產品與市場、新舊商業模式' })
  const rowById = (id) => partA.find((r) => r && r.id === id) || { id }
  const g3 = moneyGroup(['core', 'newProd', 'newMarket', 'newModel'].flatMap((id) => [rowById(id).revenue2028, rowById(id).marketSize2028]))
  const cell = (id) => {
    const row = rowById(id)
    const bm = BUSINESS_MODEL_OPTIONS.find((o) => o.value === effectiveBusinessModel(row))
    const rev = finite(row.revenue2028)
    const hasData = rev > 0 || finite(row.marketSize2028) !== 0 || finite(row.marketShare2028) !== 0
    const lines = []
    if (hasData) lines.push(`市場 ${g3.fmt(row.marketSize2028, 'max')}｜市佔 ${pct(row.marketShare2028)}`)
    lines.push(bm ? bm.label : '')
    if (text(row.description)) lines.push(clampText(text(row.description), 40))
    return {
      title: CATEGORY_LABELS[id],
      value: yiIn(g3, rev),
      lines: lines.filter(Boolean),
      tone: id === 'newModel' ? 'dark' : id === 'core' ? 'primary' : id === 'newProd' ? 'light' : 'charcoal',
    }
  }
  const ansoffTruncated = partA.some((r) => text(r?.description).length > 40)
  slides.push({
    kind: 'content',
    title: '安索夫矩陣：四條成長賽道的 2028 營收',
    tag: tagOf(2),
    blocks: [
      {
        type: 'quadrants',
        xLabels: ['既有市場', '新市場'],
        yLabels: ['既有產品', '新產品'],
        center: '安索夫',
        cells: [cell('core'), cell('newMarket'), cell('newProd'), cell('newModel')],
      },
    ],
    note: `橫軸為市場、縱軸為產品；${ANSOFF_TAGS.newModel.product}×${ANSOFF_TAGS.newModel.market}＝新商業模式；營收單位：${g3.unit}${ansoffTruncated ? '；過長的說明已截短，完整內容詳見報告 PDF' : ''}`,
  })

  const g4 = moneyGroup([...['core', 'newProd', 'newMarket', 'newModel'].flatMap((id) => [rowById(id).revenue2028, rowById(id).marketSize2028]), subtotal, somSize])
  const tableRows = ['core', 'newProd', 'newMarket', 'newModel'].map((id) => {
    const row = rowById(id)
    const bm = BUSINESS_MODEL_OPTIONS.find((o) => o.value === effectiveBusinessModel(row))
    const share = finite(row.marketShare2028)
    const lowShare = Boolean(shareWarning(share))
    return [
      CATEGORY_LABELS[id],
      finite(row.marketSize2028) !== 0 ? g4.fmt(row.marketSize2028, 'max') : '—',
      share > 0 ? { text: pct(share), tone: lowShare ? 'warn' : undefined } : '—',
      finite(row.revenue2028) > 0 ? g4.fmt(row.revenue2028) : '—',
      bm ? bm.short : '',
    ]
  })
  tableRows.push(['客戶視角營收總計', '', '', subtotal > 0 ? g4.fmt(subtotal) : '—', ''])
  const shareLines = ['core', 'newProd', 'newMarket', 'newModel']
    .map((id) => ({ id, w: shareWarning(rowById(id).marketShare2028) }))
    .filter((x) => x.w)
    .map((x) => `${CATEGORY_LABELS[x.id]}：${x.w}`)
  const hasCheckData = ['core', 'newProd', 'newMarket', 'newModel'].some((id) => {
    const r = rowById(id)
    return finite(r.revenue2028) > 0 || finite(r.marketSize2028) !== 0 || finite(r.marketShare2028) !== 0
  }) || hasSizes
  // 句中的金額與表格同一組、同一個字串；語意與畫面（marketLayers.somConsistency）相同，只是金額改用本組寫法
  const somSentence = somCheck
    ? somCheck.level === 'warn'
      ? `⚠ 安索夫四格營收合計 ${g4.fmt(subtotal)}大於 SOM ${g4.fmt(somSize)}：市佔率假設可能過高，或 SOM 需重新定義。`
      : `✓ 四格合計 ${g4.fmt(subtotal)}落在 SOM ${g4.fmt(somSize)}內，約為 SOM 的 ${Math.round((subtotal / somSize) * 100)}%。`
    : ''
  const calloutLines = [
    ...(lowShareCount > 0 ? [`⚠ 有 ${lowShareCount} 個維度的市佔率低於 ${SHARE_THRESHOLD}%，請檢視賽道選擇或重新聚焦。`] : []),
    ...shareLines,
    ...(somCheck ? [somSentence] : []),
  ]
  slides.push({
    kind: 'content',
    title: '安索夫矩陣明細：市場規模、市佔率與營收',
    tag: tagOf(2),
    rows: [4, 2],
    blocks: [
      {
        type: 'table', totalRow: true,
        columns: [
          { label: '維度', width: 300 },
          { label: '2028 市場規模', width: 220, align: 'right' },
          { label: '市佔率', width: 150, align: 'right' },
          { label: '2028 營收', width: 220, align: 'right' },
          { label: '商業模式', width: 150, align: 'center' },
        ],
        rows: tableRows,
      },
      calloutLines.length
        ? { type: 'callout', title: `市佔門檻（${SHARE_THRESHOLD}%）與 SOM 檢核`, text: calloutLines }
        : {
            type: 'callout',
            title: `市佔門檻（${SHARE_THRESHOLD}%）與 SOM 檢核`,
            // 沒有可檢核的資料時，不能寫成「沒有問題」；有資料而且確實沒有要提醒的才寫原句
            text: hasCheckData ? '尚無需提醒的項目。' : '尚未填寫，無法檢核。',
          },
    ],
    note: '商業模式：原有／新',
  })

  // ── 04 股東面向 TSR ──
  slides.push({ kind: 'section', no: '04', title: sections[3], subtitle: '股東要求的三年總股東報酬與其貢獻拆解' })
  const contrib = partB.contributions || {}
  const targets = partB.targets2028 || {}
  const contribItems = [
    ['營收增長', finite(contrib.revenueGrowth), pct(contrib.revenueGrowth)],
    ['EBIT 增長', finite(contrib.ebitGrowth), pct(contrib.ebitGrowth)],
    ['EBIT 倍數擴張', finite(contrib.ebitMultiple), pct(contrib.ebitMultiple)],
  ]
  const hasContrib = contribItems.some(([, v]) => v !== 0)
  const g5 = moneyGroup([targets.revenue])
  const hasTargets = finite(targets.revenue) > 0 || finite(targets.ebitMargin) > 0 || finite(targets.ebitMultiple) > 0
  slides.push({
    kind: 'content',
    title: '股東面向：三年 TSR 目標與貢獻拆解',
    tag: tagOf(3),
    cols: [1, 1],
    rows: [1, 2],
    blocks: [
      {
        type: 'kpis', colSpan: 2, col: 1, row: 1,
        items: [
          { value: finite(partB.targetTsr3Years) > 0 ? pct(partB.targetTsr3Years) : EMPTY, label: '股東要求三年 TSR', tone: 'dark' },
          { value: finite(targets.revenue) > 0 ? g5.fmt(targets.revenue) : EMPTY, label: '2028 營收目標' },
          { value: finite(targets.ebitMargin) > 0 ? pct(targets.ebitMargin) : EMPTY, label: '2028 EBIT 利潤率' },
          { value: finite(targets.ebitMultiple) > 0 ? formatTimes(targets.ebitMultiple) : EMPTY, label: '2028 EBIT 倍數' },
        ],
      },
      hasContrib
        ? {
            type: 'bars', orientation: 'horizontal', col: 1, row: 2,
            categories: contribItems.map(([k]) => k),
            series: [{ values: contribItems.map(([, v]) => v) }],
            valueLabels: [contribItems.map(([, , label]) => label)],
            compactAxis: false,
            axisUnit: '%',
          }
        : { type: 'empty', col: 1, row: 2, title: '尚未填寫 TSR 貢獻拆解', hint: '請在「股東面向」填入三項貢獻。' },
      hasTargets
        ? {
            type: 'table', col: 2, row: 2,
            columns: [{ label: '2028 財務目標', width: 300 }, { label: '目標', width: 200, align: 'right' }],
            rows: [
              ['營收', finite(targets.revenue) > 0 ? g5.fmt(targets.revenue) : '—'],
              ['EBIT 利潤率', finite(targets.ebitMargin) > 0 ? pct(targets.ebitMargin) : '—'],
              ['EBIT 倍數', finite(targets.ebitMultiple) > 0 ? formatTimes(targets.ebitMultiple) : '—'],
            ],
          }
        : { type: 'empty', col: 2, row: 2, title: '尚未填寫 2028 財務目標', hint: '請在「股東面向」填入營收、利潤率與倍數。' },
    ],
    note: '假設未來三年不發股利；三項貢獻合計為 TSR',
  })

  // ── 05 供應鏈瓶頸與最終決策 ──
  slides.push({ kind: 'section', no: '05', title: sections[4], subtitle: '各條賽道的供應鏈瓶頸與突破做法，以及 CEO 最終拍板目標' })
  const ids = ['core', 'newProd', 'newMarket', 'newModel']
  const chainFor = (id) => partC.find((c) => c && c.categoryId === id) || { categoryId: id, bottlenecks: {}, breakthrough: '' }
  const g6 = moneyGroup(ids.map((id) => rowById(id).revenue2028))
  const chainRows = ids.map((id) => {
    const item = chainFor(id)
    const rev = finite(rowById(id).revenue2028)
    return [
      CATEGORY_LABELS[id],
      rev > 0 ? g6.fmt(rev) : '—',
      ...BOTTLENECKS.map(([k]) => (item.bottlenecks?.[k] ? { text: '●', bold: true, tone: 'primary' } : '')),
    ]
  })
  const breakthroughs = ids
    .map((id) => ({ id, text: text(chainFor(id).breakthrough) }))
    .filter((x) => x.text)
  const truncatedBreakthrough = breakthroughs.some((x) => x.text.length > 40)
  slides.push({
    kind: 'content',
    title: '供應鏈瓶頸評估與突破做法',
    tag: tagOf(4),
    rows: [4, 3],
    blocks: [
      {
        type: 'table', row: 1,
        columns: [
          { label: '維度', width: 300 },
          { label: '2028 營收', width: 200, align: 'right' },
          ...BOTTLENECKS.map(([, label]) => ({ label, width: 120, align: 'center' })),
        ],
        rows: chainRows,
      },
      breakthroughs.length
        ? {
            type: 'cards', row: 2, columns: 2,
            items: ids.map((id) => ({
              title: CATEGORY_LABELS[id],
              body: text(chainFor(id).breakthrough) ? clampText(text(chainFor(id).breakthrough), 40) : EMPTY,
            })),
          }
        : { type: 'empty', row: 2, title: '尚未填寫突破做法', hint: '請在「供應鏈面向瓶頸評估」描述如何突破瓶頸。' },
    ],
    note: truncatedBreakthrough ? '● 表示有該項瓶頸；過長的突破做法已截短，完整內容詳見報告 PDF' : '● 表示有該項瓶頸',
  })

  const finalAspiration = aspirationTarget
  const g7 = moneyGroup([subtotal, targets.revenue, finalAspiration, gap])
  slides.push({
    kind: 'content',
    title: 'CEO 最終拍板：2028 加速增長目標',
    tag: tagOf(4),
    cols: [1, 1],
    rows: [2, 3],
    blocks: [
      {
        type: 'kpis', colSpan: 2, col: 1, row: 1,
        items: [
          { value: yiIn(g7, subtotal), label: 'A. 客戶視角營收加總', note: 'Market View' },
          { value: yiIn(g7, targets.revenue), label: 'B. 股東視角 2028 營收', note: 'Shareholder View' },
          { value: yiIn(g7, finalAspiration), label: '最終拍板目標', note: 'Final Decision', tone: 'dark' },
        ],
      },
      {
        type: 'callout', col: 1, row: 2, valign: 'middle', title: '決策依據',
        text: '綜合客戶／市場視角與股東視角兩項參考數字，決定最終的 2028 加速增長營收目標。',
      },
      {
        type: 'panel', col: 2, row: 2, valign: 'middle', title: '對應成長',
        lines: [
          `加速增長情境 CAGR：${cagrText(aspirationCAGR)}`,
          `成長差距：${aspirationTarget > 0 && naturalTarget > 0 ? yiIn(g7, gap) : EMPTY}`,
        ],
      },
    ],
    note: `金額單位：${g7.unit}`,
  })

  // ── 結尾 ──
  slides.push({ kind: 'closing', title: '謝謝聆聽', subtitle: '下一堂：識別成長機會' })

  return { meta: { unit: UNIT_LABEL, fileBase: deckFileBase(name) }, slides }
}
