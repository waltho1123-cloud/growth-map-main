import { SLIDE, DECK } from '../../domain/deck';
import MatrixChart from './P05MatrixChart';

// P-14 簡報 PDF 的投影片畫面：把 domain/deck.js 組好的描述畫成固定 1280×720 的版面。
// 只在匯出期間掛載在畫面外（P14Handoff 以 portal 放到 <body>），由 @growthmap/pdf 逐張擷取成圖片。
//
// 兩條寫法上的限制：
// 1. 樣式一律寫成 inline style、尺寸用固定 px——不要用 Tailwind 的響應式 class（md:／max-xl: 會跟著
//    「按下匯出的那台裝置」的螢幕寬度變化，手機匯出的簡報就會和桌面不同）。
// 2. 不靠 CSS 截斷文字（text-overflow／line-clamp 在擷取時不會畫出「…」）。
//    文字量由 domain/deck.js 依版面估算後截好；這裡的 overflow: hidden 只是最後一道保險。

const C = {
  ink: '#0f172a',
  text: '#1e293b',
  sub: '#475569',
  mute: '#64748b',
  idle: '#94a3b8',
  line: '#e2e8f0',
  soft: '#f8fafc',
  brand: '#4338ca',
  brandDeep: '#312e81',
  brandSoft: '#eef2ff',
};

const TONES = {
  ok: { bg: '#ecfdf5', fg: '#047857', dot: '#059669' },
  warn: { bg: '#fffbeb', fg: '#b45309', dot: '#d97706' },
  block: { bg: '#fef2f2', fg: '#b91c1c', dot: '#dc2626' },
  brand: { bg: '#eef2ff', fg: '#4338ca', dot: '#4338ca' },
  idle: { bg: '#f1f5f9', fg: '#475569', dot: '#94a3b8' },
};

// 瀑布圖配色與 P-10 畫面上的圖一致
const BAR = { base: '#64748b', play: '#4f46e5', synergy: '#0d9488', total: '#0f172a', negative: '#dc2626' };

const noop = () => {};
const oneLine = { whiteSpace: 'nowrap', overflow: 'hidden' };
const box = {
  boxSizing: 'border-box', border: `1px solid ${C.line}`, borderRadius: 10, background: C.soft, overflow: 'hidden',
};
const boxTitle = { fontSize: 13, lineHeight: '18px', fontWeight: 700, color: C.brand, marginBottom: 8, ...oneLine };

export default function P14Deck({ slides, ref }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      // 放在可視範圍外，但仍要有版面（display: none 的元素擷取不到）；fixed＋負的 left 不會撐出捲軸
      // textSpacingTrim：瀏覽器預設會把相鄰的全形標點擠在一起（「：【」），但 html2canvas 是逐字畫完整字形，
      // 被擠掉半格的「【」會疊到下一個字上。關掉標點擠壓，畫面量到的位置才和畫出來的一致。
      style={{ position: 'fixed', left: -20000, top: 0, width: SLIDE.width, pointerEvents: 'none', textSpacingTrim: 'space-all' }}
    >
      {slides.map((s) => <Slide key={s.key} slide={s} />)}
    </div>
  );
}

const BODIES = {
  summary: SummaryBody,
  table: TableBody,
  matrix: MatrixBody,
  plays: PlaysBody,
  grid: GridBody,
  bizplan: BizplanBody,
  waterfall: WaterfallBody,
  totals: TotalsBody,
  consensus: ConsensusBody,
};

function Slide({ slide }) {
  if (slide.kind === 'cover') return <Cover slide={slide} />;
  const Body = BODIES[slide.kind];
  return <Frame slide={slide}>{Body ? <Body slide={slide} /> : null}</Frame>;
}

const slideBase = {
  position: 'relative', width: SLIDE.width, height: SLIDE.height, overflow: 'hidden', boxSizing: 'border-box',
  textAlign: 'left', overflowWrap: 'anywhere', fontSize: 14, lineHeight: '21px',
};

function Frame({ slide, children }) {
  return (
    <div data-slide={slide.key} style={{ ...slideBase, background: '#ffffff', color: C.text }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: SLIDE.width, height: 6, background: C.brand }} />
      <div style={{ position: 'absolute', left: DECK.padX, top: 32, width: DECK.bodyWidth }}>
        <div style={{ fontSize: 13, lineHeight: '18px', fontWeight: 700, color: C.brand, ...oneLine }}>{slide.kicker}</div>
        <div style={{ marginTop: 4, fontSize: 28, lineHeight: '40px', fontWeight: 700, color: C.ink, ...oneLine }}>{slide.title}</div>
      </div>
      <div style={{ position: 'absolute', left: DECK.padX, top: 108, width: DECK.bodyWidth, height: 1, background: C.line }} />
      <div style={{ position: 'absolute', left: DECK.padX, top: DECK.bodyTop, width: DECK.bodyWidth, height: DECK.bodyHeight, overflow: 'hidden' }}>
        {children}
      </div>
      <div style={{
        position: 'absolute', left: DECK.padX, top: 680, width: DECK.bodyWidth, height: 40, boxSizing: 'border-box',
        borderTop: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        fontSize: 11, lineHeight: '16px', color: C.mute,
      }}>
        <span style={oneLine}>{slide.footer}｜成長藍圖・第四堂 評估策略</span>
        <span style={{ flex: 'none', marginLeft: 16 }}>{slide.page}／{slide.total}</span>
      </div>
    </div>
  );
}

function Cover({ slide }) {
  const stat = (label, value) => (
    <div style={{ width: 220 }}>
      <div style={{ fontSize: 13, lineHeight: '18px', color: '#c7d2fe' }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: 34, lineHeight: '42px', fontWeight: 700, color: '#ffffff' }}>{value}</div>
    </div>
  );
  return (
    <div data-slide={slide.key} style={{ ...slideBase, background: C.brandDeep, color: '#ffffff' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: 12, height: SLIDE.height, background: '#818cf8' }} />
      <div style={{ position: 'absolute', left: 96, top: 132, width: 1088 }}>
        <div style={{ fontSize: 16, lineHeight: '24px', fontWeight: 700, color: '#c7d2fe' }}>成長藍圖・第四堂｜評估策略 EVALUATE</div>
        <div style={{ marginTop: 20, fontSize: 48, lineHeight: '64px', fontWeight: 700 }}>{slide.projectName}</div>
        <div style={{ marginTop: 20, fontSize: 18, lineHeight: '28px', color: '#e0e7ff' }}>策略方案評估簡報｜{slide.versionLabel}｜{slide.dateLabel}</div>
      </div>
      {slide.target && (
        <div style={{
          position: 'absolute', left: 96, top: 520, width: 1088, paddingTop: 28, boxSizing: 'border-box',
          borderTop: '1px solid #6366f1', display: 'flex',
        }}>
          {stat('加速增長目標', slide.target.aspiration)}
          {stat('自然增長', slide.target.momentum)}
          {stat('成長差距', slide.target.growthGap)}
          {slide.attainment && stat('疊加效益達成率', slide.attainment)}
        </div>
      )}
    </div>
  );
}

function Chip({ tone = 'idle', children, dot = false }) {
  const t = TONES[tone] || TONES.idle;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 11, flex: 'none',
      background: t.bg, color: t.fg, fontSize: 12, lineHeight: '22px', fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      {dot && <span style={{ width: 7, height: 7, borderRadius: 4, background: t.dot, marginRight: 6 }} />}
      {children}
    </span>
  );
}

function List({ list, ordered = false, fontSize = DECK.gridFont, line = DECK.gridLine, bullet = DECK.gridBullet }) {
  if (!list || (list.items.length === 0 && !list.omitted)) {
    return <div style={{ fontSize, lineHeight: `${line}px`, color: C.idle }}>（未填寫）</div>;
  }
  return (
    <div style={{ fontSize, lineHeight: `${line}px` }}>
      {list.items.map((it, i) => (
        <div key={i} style={{ display: 'flex' }}>
          <div style={{ width: bullet, flex: 'none', color: C.idle }}>{ordered ? `${i + 1}.` : '•'}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {it.label ? <span style={{ fontWeight: 700, color: C.ink }}>{it.label}：</span> : null}{it.text}
          </div>
        </div>
      ))}
      {list.omitted > 0 && <div style={{ paddingLeft: bullet, color: C.mute }}>…另 {list.omitted} 項（詳見平台）</div>}
    </div>
  );
}

// ── 摘要 ────────────────────────────────────────────────────────────────────

function SummaryBody({ slide }) {
  return (
    <div>
      <div style={{ display: 'flex', gap: 16 }}>
        {slide.tiles.map((t) => {
          const tone = t.tone ? TONES[t.tone] : null;
          return (
            <div key={t.label} style={{ ...box, width: 280, height: 132, padding: '16px 18px', background: tone ? tone.bg : C.soft, borderColor: tone ? tone.bg : C.line }}>
              <div style={{ fontSize: 13, lineHeight: '18px', color: C.sub, fontWeight: 700 }}>{t.label}</div>
              <div style={{ marginTop: 6, fontSize: 38, lineHeight: '46px', fontWeight: 700, color: tone ? tone.fg : C.ink, ...oneLine }}>{t.value}</div>
              <div style={{ marginTop: 4, fontSize: 12, lineHeight: '18px', color: C.mute, ...oneLine }}>{t.note}</div>
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 16, height: 96, display: 'flex', alignItems: 'center' }}>
        {slide.funnel.map((f, i) => (
          <div key={f.label} style={{ display: 'flex', alignItems: 'center' }}>
            {i > 0 && <div style={{ width: 56, textAlign: 'center', fontSize: 22, lineHeight: '28px', color: C.idle }}>→</div>}
            <div style={{ width: 250, height: 80, boxSizing: 'border-box', borderLeft: `4px solid ${C.brand}`, paddingLeft: 16, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: 30, lineHeight: '38px', fontWeight: 700, color: C.ink }}>{f.value}</div>
              <div style={{ fontSize: 13, lineHeight: '18px', color: C.sub }}>{f.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 16, display: 'flex', gap: 24 }}>
        <div style={{ ...box, width: 572, height: 280, padding: '14px 18px' }}>
          <div style={boxTitle}>策略方案</div>
          {slide.plays.length === 0 && <div style={{ color: C.idle }}>（尚未建立策略方案）</div>}
          {slide.plays.map((p, i) => (
            <div key={i} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 15, lineHeight: '22px', fontWeight: 700, color: C.ink, ...oneLine }}>{i + 1}. {p.name}</div>
              {p.oneLiner && <div style={{ fontSize: 13, lineHeight: '20px', color: C.sub, paddingLeft: 18 }}>{p.oneLiner}</div>}
            </div>
          ))}
          {slide.playsOmitted > 0 && <div style={{ fontSize: 13, lineHeight: '20px', color: C.mute }}>…另 {slide.playsOmitted} 個方案</div>}
        </div>
        <div style={{ ...box, width: 572, height: 280, padding: '14px 18px' }}>
          <div style={boxTitle}>綜合檢查</div>
          {slide.checks.length === 0 && <div style={{ color: C.idle }}>（尚無檢查結果）</div>}
          {slide.checks.map((c) => (
            <div key={c.code} style={{ display: 'flex', alignItems: 'center', height: 36, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}` }}>
              <div style={{ width: 64, flex: 'none', fontSize: 12, lineHeight: '18px', fontWeight: 700, color: C.mute }}>{c.code}</div>
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{c.title}</div>
              <Chip tone={c.tone} dot>{c.lamp}</Chip>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 表格（長清單／評分排序／假設清單）──────────────────────────────────────────

function TableBody({ slide }) {
  const cellBase = { flex: 'none', boxSizing: 'border-box', padding: `0 ${DECK.tableCellPadX}px`, overflow: 'hidden' };
  return (
    <div style={{ fontSize: DECK.tableFont, lineHeight: `${DECK.tableLine}px` }}>
      <div style={{
        display: 'flex', alignItems: 'center', height: DECK.tableHeader, boxSizing: 'border-box', background: C.soft,
        borderBottom: `2px solid ${C.ink}`, fontSize: 12, fontWeight: 700, color: C.sub,
      }}>
        {slide.columns.map((col) => (
          <div key={col.label} style={{ ...cellBase, width: col.width, textAlign: col.align || 'left', whiteSpace: 'nowrap' }}>{col.label}</div>
        ))}
      </div>
      {slide.rows.map((row, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', height: row.height, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}` }}>
          {row.cells.map((cell, j) => {
            const col = slide.columns[j];
            return (
              <div key={j} style={{
                ...cellBase, width: col.width, textAlign: col.align || 'left',
                fontWeight: cell.strong ? 700 : 400, color: cell.strong ? C.ink : C.text,
              }}>
                {cell.tone ? <Chip tone={cell.tone}>{cell.text}</Chip> : cell.text}
              </div>
            );
          })}
        </div>
      ))}
      {slide.note && <div style={{ marginTop: 8, fontSize: 12, lineHeight: '18px', color: C.mute, ...oneLine }}>{slide.note}</div>}
    </div>
  );
}

// ── 優先排序矩陣 ────────────────────────────────────────────────────────────

function MatrixBody({ slide }) {
  return (
    <div style={{ display: 'flex', gap: 24, height: DECK.bodyHeight }}>
      {/* data-deck-wait：矩陣要先量到容器寬度才會畫，匯出前等裡面的 <svg> 出現（lib/deckExport.js） */}
      <div data-deck-wait style={{ width: 680, flex: 'none' }}>
        <MatrixChart
          scored={slide.scored} rankOf={slide.rankOf} sizeBy="tam"
          dividers={slide.dividers} baseDividers={slide.dividers} range="focus"
          hoverId={null} onHover={noop} editable={false}
          onToggle={noop} onDragDividers={noop} onDragEnd={noop}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ ...box, position: 'relative', height: 348, padding: '14px 18px' }}>
          <div style={boxTitle}>短名單（{slide.shortlistTotal} 個）</div>
          {slide.shortlist.length === 0 && <div style={{ color: C.idle }}>（尚未選出短名單）</div>}
          {slide.shortlist.map((o) => (
            <div key={o.rank} style={{ display: 'flex', alignItems: 'center', height: 28 }}>
              <div style={{
                width: 22, height: 22, borderRadius: 11, flex: 'none', marginRight: 10, background: C.brand, color: '#ffffff',
                fontSize: 11, lineHeight: '22px', fontWeight: 700, textAlign: 'center',
              }}>{o.rank}</div>
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{o.name}</div>
              <div style={{ flex: 'none', marginLeft: 8, fontSize: 12, color: C.mute, whiteSpace: 'nowrap' }}>{o.quadrant}</div>
            </div>
          ))}
          {slide.shortlistOmitted > 0 && <div style={{ fontSize: 13, color: C.mute, paddingLeft: 32 }}>…另 {slide.shortlistOmitted} 個</div>}
          <div style={{ position: 'absolute', left: 18, right: 18, bottom: 12, fontSize: 12, lineHeight: '18px', color: C.mute }}>
            讀圖：泡泡內的數字＝排序表的名次；泡泡大小＝TAM；粗框＝已入短名單；紅點＝機會名稱待修正（GR-3）。
          </div>
        </div>
        <div style={{ ...box, marginTop: 16, height: 176, padding: '14px 18px' }}>
          <div style={boxTitle}>象限分布（完成評分的機會）</div>
          {slide.quadrants.map((q) => (
            <div key={q.key} style={{ display: 'flex', alignItems: 'center', height: 28 }}>
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{q.label}</div>
              <div style={{ flex: 'none', fontWeight: 700, color: C.ink }}>{q.count}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 策略方案總覽 ────────────────────────────────────────────────────────────

function PlaysBody({ slide }) {
  return (
    <div>
      {slide.cards.map((c, i) => (
        <div key={c.index} style={{ ...box, height: 172, marginTop: i === 0 ? 0 : 12, padding: '12px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 0, fontSize: 20, lineHeight: '28px', fontWeight: 700, color: C.ink, ...oneLine }}>{c.index}. {c.name}</div>
            <div style={{ flex: 'none', display: 'flex', gap: 8, marginLeft: 12 }}>
              <Chip tone="brand">EBIT {c.ebitBand}</Chip>
              <Chip tone="brand">CAGR {c.cagrBand}</Chip>
            </div>
          </div>
          <div style={{ marginTop: 4, fontSize: 13, lineHeight: '20px', color: C.brand, fontWeight: 700, ...oneLine }}>{c.formation}</div>
          <div style={{ marginTop: 4, height: 42, overflow: 'hidden', color: C.sub }}>{c.oneLiner || '（未填寫一句話說明）'}</div>
          {[['來源機會', c.sources], ['分年財務', c.finance]].map(([label, value]) => (
            <div key={label} style={{ marginTop: 2, display: 'flex', height: 21 }}>
              <div style={{ width: 76, flex: 'none', color: C.mute }}>{label}</div>
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{value}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ── 六宮格（策略方案的模板內容）──────────────────────────────────────────────

function GridBody({ slide }) {
  const colW = Math.floor((DECK.bodyWidth - DECK.gridGap * 2) / 3);
  const rowH = Math.floor((DECK.bodyHeight - DECK.gridChipsHeight - DECK.gridGap) / 2);
  return (
    <div>
      <div style={{ height: DECK.gridChipsHeight, display: 'flex', alignItems: 'flex-start', gap: 8, overflow: 'hidden' }}>
        {slide.chips.map((c) => (
          <span key={c.label} style={{
            display: 'inline-flex', alignItems: 'center', height: 28, padding: '0 14px', borderRadius: 14, flex: 'none',
            background: C.brandSoft, fontSize: 13, lineHeight: '28px', whiteSpace: 'nowrap',
          }}>
            <span style={{ color: C.mute, marginRight: 6 }}>{c.label}</span>
            <span style={{ color: C.brand, fontWeight: 700 }}>{c.value}</span>
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: DECK.gridGap }}>
        {slide.boxes.map((b) => (
          <div key={b.title} style={{ ...box, width: colW, height: rowH, padding: `14px ${DECK.gridBoxPadX}px` }}>
            <div style={boxTitle}>{b.title}</div>
            <List list={b.list} ordered={b.ordered} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 財務預估、風險與可行性 ──────────────────────────────────────────────────

// 欄寬（yearCol）由 domain/deck.js 的 fitNumberRows 依最寬的數字算好；這裡的儲存格不裁切，欄寬不夠數字會疊到隔壁欄
function NumTable({ yearLabels, rows, yearCol, rowHeight = 30 }) {
  const cell = { flex: 'none', width: yearCol, textAlign: 'right', whiteSpace: 'nowrap' };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', height: 28, borderBottom: `2px solid ${C.ink}`, fontSize: 12, fontWeight: 700, color: C.sub }}>
        <div style={{ flex: 1, minWidth: 0 }} />
        {yearLabels.map((y) => <div key={y} style={cell}>{y}</div>)}
      </div>
      {rows.map((r, i) => (
        <div key={i} style={{
          display: 'flex', alignItems: 'center', height: rowHeight, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}`,
          fontWeight: r.strong ? 700 : 400, color: r.strong ? C.ink : C.text,
        }}>
          <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{r.label}</div>
          {r.values.map((v, j) => <div key={j} style={cell}>{v}</div>)}
        </div>
      ))}
    </div>
  );
}

function BizplanBody({ slide }) {
  return (
    <div style={{ display: 'flex', gap: 16 }}>
      <div style={{ width: 556, flex: 'none' }}>
        <div style={{ ...box, height: 222, padding: '12px 16px' }}>
          <div style={boxTitle}>財務預估</div>
          <NumTable yearLabels={slide.yearLabels} rows={slide.finRows} yearCol={slide.yearCol} rowHeight={28} />
        </div>
        <div style={{ ...box, marginTop: 16, height: 138, padding: '12px 16px' }}>
          <div style={boxTitle}>資源需求與時序</div>
          {slide.resources.map((r) => (
            <div key={r.label} style={{ display: 'flex', height: 21 }}>
              <div style={{ width: 138, flex: 'none', color: C.mute }}>{r.label}</div>
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{r.value}</div>
            </div>
          ))}
        </div>
        <div style={{ ...box, marginTop: 16, height: 148, padding: '12px 16px' }}>
          <div style={boxTitle}>關鍵成功要素 KSF</div>
          <div style={{ display: 'flex', gap: 16 }}>
            {[['基本門檻（不做就出局）', slide.ksf.threshold], ['成功關鍵（做好才會贏）', slide.ksf.winning]].map(([label, list]) => (
              <div key={label} style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, lineHeight: '18px', color: C.mute, ...oneLine }}>{label}</div>
                <List list={list} fontSize={13} line={19} bullet={14} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ ...box, height: 252, padding: '14px 16px' }}>
          <div style={boxTitle}>可行性四問</div>
          {slide.feasibility.map((f) => (
            <div key={f.q} style={{ height: 48, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}`, paddingTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 0, color: C.ink, ...oneLine }}>{f.q}</div>
                <Chip tone={f.answered ? 'brand' : 'idle'}>{f.answer}</Chip>
              </div>
              {f.note && <div style={{ fontSize: 13, lineHeight: '19px', color: C.mute, ...oneLine }}>{f.note}</div>}
            </div>
          ))}
        </div>
        <div style={{ ...box, marginTop: 16, height: 272, padding: '14px 16px' }}>
          <div style={boxTitle}>主要風險與緩解方式</div>
          {slide.risks.length === 0 && <div style={{ color: C.idle }}>（未填寫）</div>}
          {slide.risks.map((r, i) => (
            <div key={i} style={{ height: 52, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}`, paddingTop: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 0, color: C.ink, fontWeight: 700, ...oneLine }}>{r.risk}</div>
                <div style={{ flex: 'none', marginLeft: 8, fontSize: 12, color: C.mute, whiteSpace: 'nowrap' }}>可能性 {r.likelihood}｜影響 {r.impact}</div>
              </div>
              <div style={{ fontSize: 13, lineHeight: '19px', color: C.sub, ...oneLine }}>{r.mitigation ? `緩解：${r.mitigation}` : '緩解：—'}</div>
            </div>
          ))}
          {slide.risksOmitted > 0 && <div style={{ marginTop: 4, fontSize: 13, color: C.mute }}>…另 {slide.risksOmitted} 項（詳見平台）</div>}
        </div>
      </div>
    </div>
  );
}

// ── 疊加效益（瀑布圖）───────────────────────────────────────────────────────

const LEGEND = [['base', '自然增長'], ['play', '策略方案'], ['synergy', '綜效'], ['total', '疊加效益']];

// 以絕對定位的 <div> 畫（不用 SVG）：擷取成圖片時 <div> 的樣式一定帶得進去
function WaterfallChart({ segments, aspiration, targetLabel }) {
  const W = DECK.waterfallWidth;
  const H = 480;
  const padL = 8;
  const padR = 104; // 右側留給目標線的名稱與數字
  const top = 60;
  const plotH = 352;
  const hi = Math.max(aspiration || 0, ...segments.map((s) => Math.max(s.from, s.to)), 1);
  const lo = Math.min(0, ...segments.map((s) => Math.min(s.from, s.to)));
  const span = (hi - lo) || 1;
  const y = (v) => Math.round(top + plotH - ((v - lo) / span) * plotH);
  const slot = (W - padL - padR) / segments.length;
  const bw = Math.min(64, slot - 24);
  const x = (i) => Math.round(padL + slot * i + (slot - bw) / 2);
  const zeroY = y(0);
  return (
    <div style={{ position: 'relative', width: W, height: H }}>
      <div style={{ position: 'absolute', left: padL, top: 0, display: 'flex', gap: 16, fontSize: 12, lineHeight: '18px', color: C.sub }}>
        {LEGEND.map(([k, label]) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: BAR[k], marginRight: 6 }} />{label}
          </span>
        ))}
      </div>

      {segments.map((s, i) => {
        const yTop = y(Math.max(s.from, s.to));
        const h = Math.max(2, Math.abs(y(s.from) - y(s.to)));
        const floating = s.kind === 'play' || s.kind === 'synergy';
        const color = s.value < 0 ? BAR.negative : BAR[s.kind];
        return (
          <div key={i}>
            {/* 連接線：上一根的終點接到這一根的起點 */}
            {i > 0 && s.kind !== 'total' && (
              <div style={{ position: 'absolute', left: x(i - 1) + bw, top: y(s.from), width: x(i) - x(i - 1) - bw, height: 1, background: '#cbd5e1' }} />
            )}
            <div style={{
              position: 'absolute', left: x(i), top: yTop, width: bw, height: h, background: color,
              borderRadius: floating ? 3 : '4px 4px 0 0',
            }} />
            <div style={{
              position: 'absolute', left: Math.round(padL + slot * i), top: yTop - 24, width: Math.round(slot), textAlign: 'center',
              fontSize: 14, lineHeight: '20px', fontWeight: 700, color: C.ink, whiteSpace: 'nowrap',
            }}>{s.valueLabel}</div>
            <div style={{
              position: 'absolute', left: Math.round(padL + slot * i), top: top + plotH + 10, width: Math.round(slot), textAlign: 'center',
              fontSize: 12, lineHeight: '16px', color: C.sub,
            }}>
              {s.labelLines.map((line, k) => <div key={k} style={{ whiteSpace: 'nowrap' }}>{line}</div>)}
            </div>
          </div>
        );
      })}

      <div style={{ position: 'absolute', left: padL, top: zeroY, width: W - padL - padR, height: 1, background: '#94a3b8' }} />

      {aspiration > 0 && (
        <>
          <div style={{ position: 'absolute', left: padL, top: y(aspiration), width: W - padL - padR + 6, height: 0, borderTop: `2px dashed ${C.sub}` }} />
          <div style={{ position: 'absolute', left: W - padR + 12, top: y(aspiration) - 19, width: padR - 12, fontSize: 12, lineHeight: '18px', color: C.sub }}>
            <div style={{ whiteSpace: 'nowrap' }}>加速增長目標</div>
            <div style={{ fontSize: 14, lineHeight: '20px', fontWeight: 700, color: C.ink }}>{targetLabel}</div>
          </div>
        </>
      )}
    </div>
  );
}

function WaterfallBody({ slide }) {
  const tone = TONES[slide.tone] || TONES.idle;
  return (
    <div style={{ display: 'flex', gap: 24 }}>
      <div style={{ width: DECK.waterfallWidth, flex: 'none' }}>
        <WaterfallChart segments={slide.segments} aspiration={slide.aspiration} targetLabel={slide.targetLabel} />
        <div style={{ marginTop: 12, fontSize: 12, lineHeight: '18px', color: C.mute }}>
          口徑：{slide.yearLabel}營收。疊加效益＝自然增長＋各策略方案＋收入綜效。
          {slide.overshoot ? '達成率超過 120%，建議回頭確認目標是否訂得太低。' : ''}
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ ...box, height: 148, padding: '16px 18px', background: tone.bg, borderColor: tone.bg }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ flex: 1, fontSize: 13, lineHeight: '18px', fontWeight: 700, color: C.sub }}>目標達成率</div>
            <Chip tone={slide.tone} dot>{slide.statusLabel}</Chip>
          </div>
          <div style={{ marginTop: 6, fontSize: 44, lineHeight: '54px', fontWeight: 700, color: tone.fg }}>{slide.attainment}</div>
          <div style={{ fontSize: 13, lineHeight: '20px', color: C.sub }}>加速增長目標 {slide.targetLabel}｜{slide.gapLabel}</div>
        </div>
        <div style={{ ...box, marginTop: 16, height: 376, padding: '14px 18px' }}>
          <div style={boxTitle}>組成</div>
          {slide.segments.map((s, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', height: 34, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}`,
              fontWeight: s.kind === 'total' ? 700 : 400, color: s.kind === 'total' ? C.ink : C.text,
            }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, flex: 'none', marginRight: 10, background: s.value < 0 ? BAR.negative : BAR[s.kind] }} />
              <div style={{ flex: 1, minWidth: 0, ...oneLine }}>{s.name}</div>
              <div style={{ flex: 'none', marginLeft: 8, whiteSpace: 'nowrap' }}>{s.valueLabel}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 分年彙總 ────────────────────────────────────────────────────────────────

function TotalsBody({ slide }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      {slide.tables.map((t) => (
        <div key={t.title} style={{ ...box, width: 576, height: 262, padding: '12px 16px' }}>
          <div style={{ ...boxTitle, marginBottom: 2 }}>{t.title}</div>
          <NumTable yearLabels={slide.yearLabels} rows={t.rows} yearCol={slide.yearCol} rowHeight={26} />
        </div>
      ))}
    </div>
  );
}

// ── 附錄：Sanity Check 與 WHY／WHAT／HOW ─────────────────────────────────────

function ConsensusBody({ slide }) {
  return (
    <div style={{ display: 'flex', gap: 24 }}>
      <div style={{ ...box, width: 646, flex: 'none', height: DECK.bodyHeight, padding: '14px 18px' }}>
        <div style={boxTitle}>Sanity Check 七問</div>
        {slide.sanity.map((s, i) => (
          <div key={i} style={{ height: 68, boxSizing: 'border-box', borderBottom: `1px solid ${C.line}`, paddingTop: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 0, color: C.ink, ...oneLine }}>{i + 1}. {s.q}</div>
              <Chip tone={s.tone} dot>{s.impact}</Chip>
            </div>
            {s.note && <div style={{ fontSize: 13, lineHeight: '19px', color: C.mute, paddingLeft: 18 }}>{s.note}</div>}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {slide.lists.map((l, i) => (
          <div key={l.title} style={{ ...box, height: 168, marginTop: i === 0 ? 0 : 18, padding: '14px 18px' }}>
            <div style={boxTitle}>{l.title}</div>
            <List list={l.list} />
          </div>
        ))}
      </div>
    </div>
  );
}
