import test from 'node:test'
import assert from 'node:assert/strict'
import { validateDeck, textUnits } from '@growthmap/deck'
import { buildAspirationDeck, deckFileBase, formatYi, moneyGroup, formatPercent, formatTimes, formatDeckDate } from './buildAspirationDeck.js'
import { marketLayerWarnings, somConsistency, shareWarning, SHARE_THRESHOLD } from '../marketLayers.js'
import { calcCAGR, sumRevenue, growthGap, countLowShare } from '../metrics.js'

const NOW = new Date(2026, 11, 14)
const ids = ['core', 'newProd', 'newMarket', 'newModel']
const cats = ['既有市場/產品', '新產品/服務', '新市場/客戶', '新商業模式']

const normal = {
  companyInfo: { name: '興濠企業股份有限公司', revenue2025: 120, naturalGrowth: { targetRevenue2028: 150, cagr: 0 }, aspirationGrowth: { targetRevenue2028: 240, cagr: 0 } },
  partA: [
    { id: 'core', category: cats[0], marketSize2028: 400, marketShare2028: 15, revenue2028: 60, description: '深耕既有通路。', businessModel: 'existing' },
    { id: 'newProd', category: cats[1], marketSize2028: 200, marketShare2028: 25, revenue2028: 50, description: '推出新品系列。', businessModel: 'existing' },
    { id: 'newMarket', category: cats[2], marketSize2028: 300, marketShare2028: 20, revenue2028: 60, description: '進入東南亞市場。', businessModel: 'existing' },
    { id: 'newModel', category: cats[3], marketSize2028: 100, marketShare2028: 30, revenue2028: 30, description: '訂閱制服務。', businessModel: 'new' },
  ],
  partB: { targetTsr3Years: 60, contributions: { revenueGrowth: 25, ebitGrowth: 20, ebitMultiple: 15 }, targets2028: { revenue: 230, ebitMargin: 12, ebitMultiple: 10 } },
  partC: ids.map((id, i) => ({ categoryId: id, bottlenecks: { procurement: i % 2 === 0, manufacturing: i === 1, logistics: i % 2 === 1, tech: i === 3 }, breakthrough: '突破做法 ' + id })),
  tamSamSom: { tam: { description: '居家生活總支出', size: 5000 }, sam: { description: '可觸及部分', size: 1500 }, som: { description: '可取得部分', size: 230 } },
}

const long = '這是一段非常長的中文公司名稱股份有限公司國際集團控股企業'.repeat(3)
const nospace = 'Supercalifragilisticexpialidocious_'.repeat(6)
const extreme = {
  companyInfo: { name: long + nospace, revenue2025: 123456789.5, naturalGrowth: { targetRevenue2028: 987654321, cagr: 0 }, aspirationGrowth: { targetRevenue2028: 1987654321, cagr: 0 } },
  partA: [
    { id: 'core', category: cats[0], marketSize2028: 99999999, marketShare2028: 12, revenue2028: 11999999.88, description: long + nospace, businessModel: 'existing' },
    { id: 'newProd', category: cats[1], marketSize2028: 5000, marketShare2028: 35, revenue2028: 1750, description: long, businessModel: 'new' },
    { id: 'newMarket', category: cats[2], marketSize2028: 3000, marketShare2028: 5, revenue2028: 150, description: nospace, businessModel: 'existing' },
    { id: 'newModel', category: cats[3], marketSize2028: 80000, marketShare2028: 50, revenue2028: 40000, description: long, businessModel: 'new' },
  ],
  partB: { targetTsr3Years: 123456.7, contributions: { revenueGrowth: 99999.9, ebitGrowth: 88888.8, ebitMultiple: 7777.7 }, targets2028: { revenue: 99999999, ebitMargin: 55.5, ebitMultiple: 12.3 } },
  partC: ids.map((id) => ({ categoryId: id, bottlenecks: { procurement: true, manufacturing: true, logistics: true, tech: true }, breakthrough: long + long + nospace })),
  tamSamSom: { tam: { description: long + nospace, size: 1000 }, sam: { description: long, size: 5000 }, som: { description: long, size: 100 } },
}

// 全新使用者：store 的初始值
const empty = {
  companyInfo: { name: '', revenue2025: 0, naturalGrowth: { targetRevenue2028: 0, cagr: 0 }, aspirationGrowth: { targetRevenue2028: 0, cagr: 0 } },
  partA: ids.map((id, i) => ({ id, category: cats[i], marketSize2028: 0, marketShare2028: 0, revenue2028: 0, description: '', businessModel: id === 'newModel' ? 'new' : 'existing' })),
  partB: { targetTsr3Years: 0, contributions: { revenueGrowth: 0, ebitGrowth: 0, ebitMultiple: 0 }, targets2028: { revenue: 0, ebitMargin: 0, ebitMultiple: 0 } },
  partC: ids.map((id) => ({ categoryId: id, bottlenecks: { procurement: false, manufacturing: false, logistics: false, tech: false }, breakthrough: '' })),
  tamSamSom: { tam: { description: '', size: 0 }, sam: { description: '', size: 0 }, som: { description: '', size: 0 } },
}

const CASES = { 一般: normal, 空資料: empty, 極端: extreme }
const blocksOf = (deck) => deck.slides.filter((s) => s.kind === 'content').flatMap((s) => s.blocks)
const textOf = (deck) => JSON.stringify(deck)
const kpiValues = (deck) => blocksOf(deck).filter((b) => b.type === 'kpis').flatMap((b) => b.items.map((i) => i.value))
const contentSlide = (deck, re) => deck.slides.find((s) => s.kind === 'content' && re.test(s.title))

for (const [name, data] of Object.entries(CASES)) {
  test(`${name}：validateDeck 無錯誤、骨架正確`, () => {
    const deck = buildAspirationDeck(data, { now: NOW })
    assert.deepEqual(validateDeck(deck), [])
    const kinds = deck.slides.map((s) => s.kind)
    assert.equal(kinds[0], 'cover')
    assert.equal(kinds[kinds.length - 1], 'closing')
    assert.equal(kinds[1], 'agenda')
    const sections = deck.slides.filter((s) => s.kind === 'section')
    assert.equal(sections.length, 5)
    assert.deepEqual(sections.map((s) => s.no), ['01', '02', '03', '04', '05'])
    assert.equal(deck.slides[1].items.length, sections.length)
    // 內容頁的 tag 對應所屬章節；每個章節至少有一張內容頁
    for (const s of sections) {
      assert.ok(deck.slides.some((x) => x.kind === 'content' && x.tag.startsWith(s.no)), `章節 ${s.no} 沒有內容頁`)
    }
    assert.ok(!/NaN|undefined|null|Infinity/.test(textOf(deck)), '規格裡不可出現 NaN／undefined／null／Infinity')
  })

  test(`${name}：沒有 emoji、區塊項目數在套件上限內`, () => {
    const deck = buildAspirationDeck(data, { now: NOW })
    assert.ok(!/\p{Extended_Pictographic}/u.test(textOf(deck).replace(/[⚠✓●]/g, '')), '不可有 emoji')
    for (const b of blocksOf(deck)) {
      if (b.type === 'table') assert.ok(b.rows.length <= 12, '表格列數 ≤ 12')
      if (b.type === 'kpis') assert.ok(b.items.length <= 6)
      if (b.type === 'cards') assert.ok(b.items.length <= 6)
    }
  })
}

test('一般：成長差距、CAGR、四格合計與畫面同一份算式', () => {
  const deck = buildAspirationDeck(normal, { now: NOW })
  const ci = normal.companyInfo
  const gap = growthGap(ci.naturalGrowth.targetRevenue2028, ci.aspirationGrowth.targetRevenue2028)
  assert.equal(gap, 90)
  const natural = calcCAGR(ci.revenue2025, ci.naturalGrowth.targetRevenue2028)
  const asp = calcCAGR(ci.revenue2025, ci.aspirationGrowth.targetRevenue2028)
  const s1 = contentSlide(deck, /總目標/)
  const kpis = s1.blocks.find((b) => b.type === 'kpis').items.map((i) => i.value)
  assert.deepEqual(kpis, ['120.0 億', '150.0 億', '240.0 億', '90.0 億'])
  const panel = s1.blocks.find((b) => b.type === 'panel')
  assert.ok(panel.lines.includes(`自然增長情境 CAGR：${natural.toFixed(1)}%`))
  assert.ok(panel.lines.includes(`加速增長情境 CAGR：${asp.toFixed(1)}%`))
  const subtotal = sumRevenue(normal.partA)
  assert.equal(subtotal, 200)
  const table = contentSlide(deck, /明細/).blocks.find((b) => b.type === 'table')
  assert.equal(table.rows.at(-1)[3], '200.0 億')
  const decision = contentSlide(deck, /最終拍板/).blocks.find((b) => b.type === 'kpis').items.map((i) => i.value)
  assert.deepEqual(decision, ['200.0 億', '230.0 億', '240.0 億'])
})

test('一般：警示文字直接取自 marketLayers 的判讀函式', () => {
  const data = structuredClone(normal)
  data.tamSamSom = { tam: { description: '', size: 1000 }, sam: { description: 'x', size: 1000 }, som: { description: 'y', size: 2000 } }
  const deck = buildAspirationDeck(data, { now: NOW })
  const callout = contentSlide(deck, /TAM／SAM／SOM|TAM \/ SAM/).blocks.find((b) => b.type === 'callout')
  const expected = marketLayerWarnings(data.tamSamSom)
  assert.ok(expected.length >= 2)
  for (const w of expected) assert.ok(callout.text.includes(`⚠ ${w}`), w)

  const detail = contentSlide(deck, /明細/).blocks.find((b) => b.type === 'callout')
  const som = somConsistency(sumRevenue(data.partA), data.tamSamSom.som.size)
  assert.ok(som)
  // 語意與畫面相同（同一個 level），句中金額改用表格同一組的寫法
  assert.equal(som.level, 'ok')
  assert.ok(detail.text.some((l) => l.includes('四格合計 200.0 億落在 SOM 2,000.0 億內')))
  // 低於 20% 的維度：逐列警示＋計數
  assert.equal(countLowShare(data.partA), 1)
  assert.ok(detail.text.some((l) => l.includes(shareWarning(15))))
  assert.ok(detail.text.some((l) => l.includes(`低於 ${SHARE_THRESHOLD}%`)))
  // 低於門檻的市佔率在表格裡標警示色
  const table = contentSlide(deck, /明細/).blocks.find((b) => b.type === 'table')
  assert.equal(table.rows[0][2].tone, 'warn')
  assert.equal(typeof table.rows[1][2], 'object')
  assert.equal(table.rows[1][2].tone, undefined)
})

test('一般：TAM／SAM／SOM 層層收斂的摘要與畫面（MarketLayersPanel）同格式', () => {
  const deck = buildAspirationDeck(normal, { now: NOW })
  const callout = contentSlide(deck, /TAM／SAM／SOM|TAM \/ SAM/).blocks.find((b) => b.type === 'callout')
  assert.equal(callout.text[0], 'TAM 5,000 億 → SAM 1,500 億（占 TAM 30%）→ SOM 230 億（占 SAM 15%）')
})

test('空資料：缺值寫「尚未填寫」，不出現誤導的 0／0%', () => {
  const deck = buildAspirationDeck(empty, { now: NOW })
  for (const v of kpiValues(deck)) assert.equal(v, '尚未填寫')
  const s = textOf(deck)
  assert.ok(!/0\.0 億|"0 億"|"0%"|0\.0%/.test(s), '不可顯示 0.0 億／0%')
  assert.ok(blocksOf(deck).some((b) => b.type === 'empty'))
  // 封面沒有公司名時不帶「｜」
  assert.equal(deck.slides[0].subtitle, '第二堂　Aspiration Case')
  assert.equal(deck.meta.fileBase, 'Aspiration_Case_簡報')
})

test('空資料：資料缺欄位或型別錯誤也不拋錯', () => {
  assert.doesNotThrow(() => buildAspirationDeck({}, { now: NOW }))
  assert.doesNotThrow(() => buildAspirationDeck(undefined, { now: NOW }))
  const odd = structuredClone(normal)
  odd.partA = [{ id: 'core', revenue2028: 'abc', marketShare2028: null }]
  odd.partC = []
  odd.tamSamSom = undefined
  const deck = buildAspirationDeck(odd, { now: NOW })
  assert.deepEqual(validateDeck(deck), [])
  assert.ok(!/NaN|undefined/.test(textOf(deck)))
})

test('極端：長文字截斷並有交代、大數字收斂在欄寬內', () => {
  const deck = buildAspirationDeck(extreme, { now: NOW })
  // 截斷處有「…」，且有註記說明完整內容在報告 PDF
  const quad = contentSlide(deck, /安索夫矩陣：/)
  assert.match(quad.note, /截短/)
  assert.ok(quad.blocks[0].cells.every((c) => c.lines.every((l) => textUnits(l) <= 40.5)))
  assert.ok(quad.blocks[0].cells[0].lines.some((l) => l.endsWith('…')))
  assert.match(contentSlide(deck, /供應鏈/).note, /截短/)
  assert.match(contentSlide(deck, /TAM／SAM／SOM|TAM \/ SAM/).note, /截短/)
  // 封面公司名被截短（含「…」）、檔名不含空白與路徑字元
  assert.ok(textUnits(deck.slides[0].subtitle) <= 44)
  assert.ok(deck.slides[0].subtitle.endsWith('…'))
  assert.ok(/^Aspiration_Case_[^\\/:*?"<>|\s]+_簡報$/.test(deck.meta.fileBase))
  // KPI 數字都在 12 字內（套件的上限），大數字已改用「兆」
  for (const v of kpiValues(deck)) assert.ok(v.length <= 12, v)
  assert.ok(kpiValues(deck).some((v) => v.endsWith('兆')))
})

test('長條圖：一律真實比例（不縮成相對高度），座標軸給完整數字與單位', () => {
  for (const d of [normal, extreme]) {
    const deck = buildAspirationDeck(d, { now: NOW })
    for (const sl of deck.slides) {
      for (const b of sl.blocks || []) {
        if (b.type !== 'bars') continue
        assert.equal(b.compactAxis, false)
        assert.ok(['億', '兆', '%'].includes(b.axisUnit))
        assert.notEqual(b.axisFormat, 'percent')
      }
    }
  }
  const bars = contentSlide(buildAspirationDeck(extreme, { now: NOW }), /總目標/).blocks.find((b) => b.type === 'bars')
  assert.equal(bars.axisUnit, '兆')
  assert.deepEqual(bars.series[0].values, [12345.67895, 98765.4321, 198765.4321])
  const tsr = contentSlide(buildAspirationDeck(normal, { now: NOW }), /股東面向/).blocks.find((b) => b.type === 'bars')
  assert.equal(tsr.axisUnit, '%')
  assert.deepEqual(tsr.categories, ['營收增長', 'EBIT 增長', 'EBIT 倍數擴張'])
  assert.deepEqual(tsr.valueLabels[0], ['25%', '20%', '15%'])
})

test('同一個數字整份簡報寫法一致：極端資料的股東 2028 營收與成長差距', () => {
  const deck = buildAspirationDeck(extreme, { now: NOW })
  const all = JSON.stringify(deck)
  // 99,999,999 億 在每一頁都是同一種寫法
  assert.ok(all.includes('10,000.0 兆'))
  assert.ok(!all.includes('99,999,999 億') && !all.includes('99,999,999.0 億'))
  assert.ok(all.includes('100,000 兆'))
  assert.ok(!all.includes('1,000,000,000.0 億'))
  // 股東要求 TSR 一位小數的百分比
  assert.ok(all.includes(formatPercent(123456.7)))
  assert.equal(formatPercent(123456.7), '12.3萬%')
  assert.equal(formatPercent(60), '60%')
  assert.equal(formatPercent(12.34), '12.3%')
})

test('formatYi／formatPercent／formatTimes', () => {
  assert.equal(formatYi(120), '120.0 億')
  assert.equal(formatYi(1234.56, 'max'), '1,234.6 億')
  assert.equal(formatYi(99999999), '10,000.0 兆')
  assert.equal(formatYi(1987654321), '198,765 兆')
  assert.equal(formatYi(-50, 'max'), '-50 億')
  assert.equal(formatTimes(10), '10 X')
})

test('市場規模為負數：四格與明細表都照畫面顯示原值，不一個顯示、一個變「—」', () => {
  const neg = JSON.parse(JSON.stringify(normal))
  neg.partA[0].marketSize2028 = -50
  const deck = buildAspirationDeck(neg, { now: NOW })
  const quad = contentSlide(deck, /安索夫矩陣：/).blocks.find((b) => b.type === 'quadrants')
  assert.ok(quad.cells.some((c) => c.lines.some((l) => l.includes('市場 -50 億'))))
  const table = contentSlide(deck, /明細/).blocks.find((b) => b.type === 'table')
  assert.equal(table.rows[0][1], '-50 億')
  // 0 或未填仍是「—」
  neg.partA[0].marketSize2028 = 0
  const t0 = contentSlide(buildAspirationDeck(neg, { now: NOW }), /明細/).blocks.find((b) => b.type === 'table')
  assert.equal(t0.rows[0][1], '—')
})

test('檢核區：沒有資料寫「尚未填寫，無法檢核」，有資料且無警示才寫「尚無需提醒」', () => {
  const callout = (d) => contentSlide(buildAspirationDeck(d, { now: NOW }), /明細/).blocks.find((b) => b.type === 'callout')
  assert.match(callout(empty).text, /尚未填寫，無法檢核/)
  assert.doesNotMatch(callout(empty).text, /尚無需提醒/)
  const ok = JSON.parse(JSON.stringify(normal))
  ok.partA.forEach((r) => { r.marketShare2028 = 30 })
  ok.tamSamSom = { tam: { size: 0 }, sam: { size: 0 }, som: { size: 0 } }
  const c = callout(ok)
  assert.ok(c.text === '尚無需提醒的項目。' || Array.isArray(c.text))
})

test('表格與區塊不分頁：項目固定（安索夫四格、供應鏈四類），投影片張數與資料量無關', () => {
  const a = buildAspirationDeck(normal, { now: NOW }).slides.length
  assert.equal(buildAspirationDeck(extreme, { now: NOW }).slides.length, a)
  assert.equal(buildAspirationDeck(empty, { now: NOW }).slides.length, a)
  const chain = contentSlide(buildAspirationDeck(extreme, { now: NOW }), /供應鏈/).blocks.find((b) => b.type === 'table')
  assert.equal(chain.rows.length, 4)
  // 勾選用「●」
  assert.deepEqual(chain.rows[0].slice(2).map((c) => (c ? c.text : '')), ['●', '●', '●', '●'])
})

test('deckFileBase／formatDeckDate', () => {
  assert.equal(deckFileBase('  興濠 / 企業:有限  '), 'Aspiration_Case_興濠 企業 有限_簡報')
  assert.equal(deckFileBase(''), 'Aspiration_Case_簡報')
  assert.equal(formatDeckDate(NOW), '2026.12.14')
  assert.match(formatDeckDate(undefined), /^\d{4}\.\d{2}\.\d{2}$/)
})

test('metrics：calcCAGR／growthGap 與畫面（App.jsx）原算式一致', () => {
  assert.equal(calcCAGR(0, 100), 0)
  assert.equal(calcCAGR(100, 0), 0)
  assert.equal(calcCAGR(-5, 100), 0)
  assert.ok(Math.abs(calcCAGR(100, 200) - (Math.pow(2, 1 / 3) - 1) * 100) < 1e-9)
  assert.equal(growthGap(150, 240), 90)
  assert.equal(growthGap(240, 150), 0)
  assert.equal(growthGap('x', 10), 10)
})

test('金額分組：同一組（表、圖、卡片、引用句）共用單位與小數位數', () => {
  // 兆與億同組：沒有任何非 0 的值被寫成 0.0
  const g = moneyGroup([99999999, 150])
  assert.equal(g.unit, '兆')
  assert.equal(g.d, 3)
  assert.equal(g.fmt(150), '0.015 兆')
  assert.equal(g.fmt(99999999), '10,000.000 兆')
  // 全是億：維持 1 位小數；max 模式不補 0
  const h = moneyGroup([400, 60])
  assert.equal(h.fmt(60), '60.0 億')
  assert.equal(h.fmt(400, 'max'), '400 億')
  assert.equal(moneyGroup([0.04]).fmt(0.04), '0.040 億')

  const deck = buildAspirationDeck(extreme, { now: NOW })
  const mono = (s) => !/[\d,.]+ 億/.test(s) || !/[\d,.]+ 兆/.test(s)
  // 第 9 頁：表格與檢核句同一個總計字串，且整頁只有一種單位
  const detail = contentSlide(deck, /明細/)
  const table = detail.blocks.find((b) => b.type === 'table')
  const total = table.rows.at(-1)[3]
  const callout = detail.blocks.find((b) => b.type === 'callout')
  assert.ok(callout.text.some((l) => l.includes(total)), total)
  assert.ok(mono(JSON.stringify([table.rows, callout.text])))
  assert.ok(!JSON.stringify(detail).includes(' 0.0 兆'))
  // 第 8 頁四張卡片同一單位
  const quad = contentSlide(deck, /安索夫矩陣：/).blocks.find((b) => b.type === 'quadrants')
  assert.ok(mono(JSON.stringify(quad.cells)))
  // 第 4 頁：軸單位＝標籤單位＝KPI 單位
  const s4 = contentSlide(deck, /總目標/)
  const bars = s4.blocks.find((b) => b.type === 'bars')
  const kp = s4.blocks.find((b) => b.type === 'kpis')
  assert.equal(bars.axisUnit, '兆')
  assert.ok(bars.valueLabels[0].every((l) => l.endsWith('兆')))
  assert.ok(kp.items.every((i) => i.value.endsWith('兆')))
  // 全形括號後不接全形句號
  assert.ok(!JSON.stringify(deck).includes('）。'))
})
