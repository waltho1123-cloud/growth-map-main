// 示範用的兩份簡報規格：一般資料（每種投影片與區塊各一）、極端資料（證明「不溢出」）。
const UNIT = '成長藍圖｜第一堂　成長動能 Momentum Case';

export const normalDeck = {
  meta: { unit: UNIT, fileBase: 'deck-demo-normal' },
  slides: [
    { kind: 'cover', hero: 'MOMENTUM', title: '成長動能盤點', subtitle: '第一堂　建立自然增長情境 Momentum Case', kicker: '商周百億 CEO 工作坊｜成長藍圖實作平台', date: '2026.12.13' },
    { kind: 'agenda', items: ['營收拆解', '驅動因子', '歷史與未來動能', '棘手挑戰'] },
    { kind: 'section', no: '02', title: '驅動因子', subtitle: '各因子的歷史貢獻與未來成長假設' },
    {
      kind: 'content', title: '棘手挑戰與指導原則', tag: '04　棘手挑戰',
      blocks: [{
        type: 'cards',
        items: [
          { title: '既有客戶回購率下滑', body: '近三年回購率由 62% 降至 48%，主力客群年齡層上移，需重新設計會員經營機制。' },
          { title: '通路毛利持續被壓縮', body: '大型通路議價力提高，進貨條件每年調整 1–2 個百分點，直營占比仍低於三成。' },
          { title: '新品上市節奏放慢', body: '研發到上市平均 14 個月，高於同業的 9 個月；跨部門決策點過多。' },
          { title: '海外市場缺乏在地團隊', body: '東南亞營收占比 8%，目前仍由總部遠距支援，在地通路與法規知識不足。' },
        ],
      }],
    },
    {
      kind: 'content', title: '歷史動能：各因子對營收成長的貢獻', tag: '03　歷史與未來動能',
      cols: [17, 10], rows: [118, 200, 154],
      blocks: [
        { type: 'kpis', col: 1, row: 1, items: [
          { value: '12.4%', label: '近三年營收年複合成長' },
          { value: '5', label: '主要驅動因子' },
          { value: '+38%', label: '最大貢獻：客單價提升', tone: 'dark' },
        ] },
        { type: 'bars', col: 1, row: 2, rowSpan: 2, categories: ['客單價提升', '新客數成長', '回購頻率', '新通路', '價格調整'], series: [{ values: [38, 27, 18, 12, 5] }], max: 40, axisFormat: 'percent', highlight: 0 },
        { type: 'panel', col: 2, row: 1, rowSpan: 2, title: '重點觀察', lines: [
          '客單價與新客數合計貢獻 65%，是過去三年的主要成長來源。',
          '回購頻率的貢獻逐年下降，需在未來假設中另外檢視。',
          '價格調整空間有限，不宜作為主要成長槓桿。',
        ] },
        { type: 'callout', col: 2, row: 3, title: '下一步', text: '以歷史貢獻為基準，在「未來預測」逐一設定各因子的成長假設，並標示哪些假設需要外部資料佐證。' },
      ],
    },
    {
      kind: 'content', title: '驅動因子總表', tag: '02　驅動因子', rows: [358, 138],
      blocks: [
        {
          type: 'table', totalRow: true,
          columns: [
            { label: '驅動因子', width: 300 }, { label: '所屬節點', width: 250 },
            { label: '歷史貢獻', width: 150, align: 'right' }, { label: '未來假設', width: 150, align: 'right' },
            { label: '變化', width: 130, align: 'right' }, { label: '判讀', width: 156 },
          ],
          rows: [
            ['客單價提升', '既有客戶 × 客單價', '38.0%', '30.0%', '−8.0', '動能趨緩'],
            ['新客數成長', '新客戶 × 客戶數', '27.0%', '32.0%', '+5.0', '加碼投入'],
            ['回購頻率', '既有客戶 × 購買次數', '18.0%', '15.0%', '−3.0', '需重新設計'],
            ['新通路', '通路拓展', '12.0%', '18.0%', '+6.0', '加碼投入'],
            ['價格調整', '既有客戶 × 客單價', '5.0%', '5.0%', '0.0', '維持'],
            ['合計', '', '100.0%', '100.0%', '', ''],
          ],
        },
        { type: 'callout', title: '判讀說明', text: '「變化」為未來假設減歷史貢獻（百分點）。增加超過 3 個百分點的因子標為加碼投入，減少超過 3 個百分點者需說明動能趨緩的原因。' },
      ],
    },
    { kind: 'closing', title: '謝謝聆聽', subtitle: '下一堂：建立加速增長情境 Aspiration Case' },
    // 以下是原型沒有、套件另外支援的版型
    {
      kind: 'content', title: '各通路營收與毛利率', tag: '01　營收拆解', cols: [3, 2], rows: [1, 1],
      blocks: [
        { type: 'bars', orientation: 'horizontal', rowSpan: 2, categories: ['直營門市', '大型量販', '電商平台', '經銷夥伴', '企業團購', '海外通路'], series: [
          { name: '2024 年', values: [42, 35, 28, 22, 12, 8], tone: 'light' }, { name: '2025 年', values: [46, 31, 36, 20, 15, 12] },
        ], axisFormat: 'percent' },
        { type: 'kpis', items: [
          { value: '1,280 萬', label: '直營單店月均營收', note: '較去年 +12%', tone: 'primary' },
          { value: '−3.2 pt', label: '量販通路毛利率變化', note: '議價力提高', tone: 'warn' },
        ] },
        { type: 'text', title: '管理重點', bullets: true, lines: ['直營與電商成長，量販占比下降。', '海外通路基期低，成長率高但絕對值小。', '企業團購需要獨立的報價與帳期規則。'] },
      ],
    },
    {
      kind: 'content', title: '加速增長的六個行動', tag: '05　行動計畫',
      blocks: [{ type: 'cards', columns: 3, items: [
        { title: '會員分級經營', body: '依購買頻率與金額分三級，各級設計不同權益。' },
        { title: '通路組合調整', body: ['提高直營與電商占比', '量販通路改以專屬款供貨'] },
        { title: '縮短上市週期', body: '建立 9 個月的上市標準流程。' },
        { title: '東南亞在地化', body: '設立在地團隊，優先處理法規與通路。' },
        { title: '客單價提升', body: '組合式商品與加購機制。' },
        { title: '數據儀表板', body: '每週追蹤驅動因子的實際值與假設的差距。' },
      ] }],
      note: '註：行動順序依預估貢獻排序，實際推動時程見第四堂。',
    },
    // ── 里程碑 2：新區塊與左側面板版型 ──
    {
      kind: 'content', title: '營收成長橋接：從 2025 到 2028 目標', tag: '02　驅動因子', cols: [5, 2], rows: [1],
      blocks: [
        { type: 'waterfall', steps: [
          { label: '2025 年營收', value: 120, kind: 'base' },
          { label: '客單價提升', value: 18, kind: 'delta' },
          { label: '新客數成長', value: 14, kind: 'delta' },
          { label: '回購頻率', value: -6, kind: 'delta' },
          { label: '新通路', value: 22, kind: 'delta' },
          { label: '價格調整', value: -3, kind: 'delta' },
          { label: '自然增長 2028', value: 165, kind: 'total' },
        ], target: { value: 190, label: '目標 190 億' } },
        { type: 'facts', items: [
          { label: '自然增長（2028）', value: '165 億（年複合 11.2%）' },
          { label: '成長目標', value: '190 億' },
          { label: '尚缺差距', value: ['25 億', '需由新機會補足'] },
        ] },
      ],
    },
    {
      kind: 'content', title: '推動流程與三大支柱', tag: '05　行動計畫', rows: [1, 1],
      blocks: [
        { type: 'steps', items: [
          { title: '盤點現況', body: '彙整近三年營收、客戶與通路資料。' },
          { title: '設定假設', body: '逐一設定各因子的未來成長假設。' },
          { title: '檢核差距', body: '與成長目標比對，找出缺口。' },
          { title: '交付第二堂', body: '把自然增長情境帶進加速增長討論。' },
        ] },
        { type: 'pillars', items: [
          { badge: '01', title: '會員經營', body: '分級權益與回購機制，穩住既有客戶。' },
          { badge: '02', title: '通路組合', body: '提高直營與電商占比，改善毛利結構。' },
          { badge: '03', title: '新品節奏', body: '縮短研發到上市的週期。' },
        ] },
      ],
    },
    {
      kind: 'content', title: '成長路徑與團隊準備度', tag: '05　行動計畫', cols: [3, 2],
      blocks: [
        { type: 'quadrants', xLabels: ['既有客戶', '新客戶'], yLabels: ['既有', '新'], center: '成長', cells: [
          { title: '深耕既有', value: '+38%', lines: ['會員分級、回購機制'] },
          { title: '拓展新客', value: '+27%', lines: ['新通路、海外市場'] },
          { title: '新品導入', value: '+18%', lines: ['現有客戶的新品類'], tone: 'light' },
          { title: '新市場新品', value: '+7%', lines: ['長期探索項目'], tone: 'charcoal' },
        ] },
        { type: 'progress', title: '各項準備度', items: [
          { label: '資料盤點', value: 90, max: 100, valueLabel: '90%' },
          { label: '假設設定', value: 70, max: 100, valueLabel: '70%' },
          { label: '團隊共識', value: 55, max: 100, valueLabel: '55%' },
          { label: '資源配置', value: 40, max: 100, valueLabel: '40%' },
        ] },
      ],
    },
    {
      kind: 'content', title: '驅動因子樹：營收由哪些因素構成', tag: '02　驅動因子',
      blocks: [{ type: 'tree', root: { label: '營收', children: [
        { label: '既有客戶', badge: '＋', children: [
          { label: '客戶數', badge: '×', children: [{ label: '留存率' }, { label: '流失客戶' }] },
          { label: '客單價', children: [{ label: '購買次數' }, { label: '每次金額' }] },
        ] },
        { label: '新客戶', badge: '＋', children: [
          { label: '客戶數', children: [{ label: '新通路' }, { label: '推薦' }] },
          { label: '客單價' },
        ] },
        { label: '價格調整' },
      ] } }],
    },
    {
      kind: 'content', title: '機會優先排序矩陣', tag: '03　歷史與未來動能',
      blocks: [{ type: 'matrix', xLabel: '執行容易度', yLabel: '營收潛力', quadrants: ['長期布局', '優先投入', '暫緩', '快速取勝'], legendTitle: '機會對照', points: [
        { x: 0.85, y: 0.9, no: '1', label: '會員分級經營', tone: 'dark' },
        { x: 0.7, y: 0.62, no: '2', label: '通路組合調整' },
        { x: 0.2, y: 0.8, no: '3', label: '東南亞在地化', tone: 'light' },
        { x: 0.3, y: 0.25, no: '4', label: '新品類探索', tone: 'charcoal' },
        { x: 0.78, y: 0.3, no: '5', label: '客單價提升' },
        { x: 0.55, y: 0.45, no: '6', label: '數據儀表板' },
      ] }],
    },
    {
      kind: 'content', title: '方案 A：會員經營升級', tag: '方案', cols: [1, 1], rows: [1, 2],
      side: { kicker: '方案 A', title: '會員經營升級', lines: ['以回購率為核心，分三級設計會員權益。', '預計三年內帶動 18 億營收。', '主要風險：權益成本與跨部門協作。'] },
      blocks: [
        { type: 'kpis', colSpan: 2, items: [{ value: '18 億', label: '三年營收貢獻' }, { value: '2.4 億', label: '所需投資', tone: 'warn' }, { value: '14 個月', label: '回收期', tone: 'dark' }] },
        { type: 'facts', columns: 1, items: [
          { label: '核心假設', value: '回購率由 48% 回升至 58%。' },
          { label: '關鍵資源', value: ['會員系統升級', '客服團隊 6 人'] },
          { label: '主要風險', value: '權益成本高於預期。' },
        ] },
        { type: 'text', title: '下一步', bullets: true, lines: ['確認三級門檻', '試辦兩個月', '評估成本與回購變化'] },
      ],
    },
    {
      kind: 'content', title: '垂直置中與空資料佔位', tag: '版型', cols: [1, 1],
      blocks: [
        { type: 'facts', valign: 'middle', items: [{ label: '範例', value: '內容比格子矮時，valign: middle 讓它垂直置中。' }, { label: '預設', value: 'top：靠上對齊。' }] },
        { type: 'empty', title: '尚未建立方案', hint: '請先到「編組方案」建立至少一個方案。' },
      ],
    },
    {
      kind: 'content', title: '增長機會長清單（7 欄 × 9 列）', tag: '表格', note: '一張只有表格的內容頁，一般列高在不縮字時最多放 9 列（dense 為 13 列）。',
      blocks: [{
        type: 'table',
        columns: [
          { label: '序', width: 0.9, align: 'right' }, { label: '機會名稱', width: 4 }, { label: '成長槓桿／面向', width: 3 },
          { label: '預估營收（億）', width: 2.1, align: 'right' }, { label: '四象限評分', width: 1.6, align: 'center' }, { label: '分數', width: 1.1, align: 'right' }, { label: '狀態', width: 1.5 },
        ],
        rows: Array.from({ length: 9 }, (_, i) => [
          String(i + 1), { text: ['Direct-to-Consumer Expansion', '企業禮贈與員工福利平台', 'Cross-border E-commerce', '會員訂閱制穿搭盒', 'Live Commerce Studio', '大尺碼專屬產品線', 'Silver Economy Apparel', '童裝親子聯名', 'Logistics Automation'][i], bold: true },
          i % 2 ? 'Expand Adjacent Markets' : '通路擴張／新市場', (12.5 + i * 3.25).toFixed(2), `${1 + (i % 5)} / 3 / 5 / 2`, String(70 + i), i % 3 ? '納入長清單' : '已評估',
        ]),
      }],
    },
    {
      kind: 'content', title: '長條圖座標軸單位：axisUnit 與 compactAxis', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'bars', categories: ['2023', '2024', '2025', '2026'], series: [{ name: '預設（自動縮寫）', values: [128000, 96500, 143200, 187000] }] },
        { type: 'bars', axisUnit: '億', compactAxis: false, categories: ['2023', '2024', '2025', '2026'], series: [{ name: '資料單位已是億', values: [128000, 96500, 143200, 187000] }], highlight: 3 },
      ],
    },
    {
      kind: 'content', title: '評分條：長標籤自動加寬、換成兩行', tag: '評分', cols: [1, 1],
      blocks: [
        { type: 'text', title: '說明', lines: ['標籤欄寬依最長標籤決定，最多佔區塊寬度的 45%。', '放不下的長標籤換成兩行，仍放不下才縮字。', '標籤都很短時，版面與先前相同。'], bullets: true },
        { type: 'progress', title: '各項準備度', items: [
          { label: '客戶旅程與接觸點盤點完整度', value: 4, max: 5 },
          { label: '資料治理與隱私合規', value: 3, max: 5 },
          { label: '跨部門協作機制', value: 2, max: 5 },
          { label: '關鍵人才與組織能力', value: 4.5, max: 5 },
          { label: '短標籤', value: 1, max: 5 },
        ] },
      ],
    },
    {
      kind: 'content', title: '含負值的雙數列長條圖：橫向與直向', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'bars', orientation: 'horizontal', axisFormat: 'percent', categories: ['產品線 A 銷量', '產品線 A 單價', '訂閱方案 銷量', '東南亞通路', '日本通路', '歐美通路', '跨境電商 單價'], series: [{ name: '歷史貢獻', values: [8.5, 6, 9, 7, -5, 6, 9.3], tone: 'light' }, { name: '未來假設', values: [9, 7, 8, 6, 6.5, 5, 6] }] },
        { type: 'bars', axisFormat: 'percent', categories: ['東南亞', '日本', '歐美', '跨境'], series: [{ name: '歷史', values: [7, -5, 6, -2.5], tone: 'light' }, { name: '未來', values: [6, 6.5, 5, 6] }] },
      ],
    },
    {
      kind: 'content', title: '瀑布圖：相鄰標籤很寬、座標軸加單位', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'waterfall', axisUnit: '%', steps: [
          { label: '基準', value: 100, kind: 'base' }, { label: '因子一', value: 310.2, kind: 'delta' }, { label: '因子二', value: 12000, kind: 'delta' },
          { label: '因子三', value: 343, kind: 'delta' }, { label: '因子四', value: 543, kind: 'delta' }, { label: '合計', value: 13296.2, kind: 'total' },
        ] },
        { type: 'waterfall', steps: [
          { label: '一', value: 10, kind: 'base' }, { label: '二', value: 1.2, kind: 'delta', valueLabel: '+310.2%' }, { label: '三', value: 1.3, kind: 'delta', valueLabel: '+1.2萬%' },
          { label: '四', value: 1.1, kind: 'delta', valueLabel: '+343.0%' }, { label: '五', value: 1.4, kind: 'delta', valueLabel: '+543.0%' }, { label: '六', value: 1.2, kind: 'delta', valueLabel: '+0.0萬%' },
          { label: '七', value: 1.3, kind: 'delta', valueLabel: '+1.2萬%' }, { label: '八', value: 17.5, kind: 'total', valueLabel: '17.5' },
        ] },
      ],
    },
  ],
};

// ───────────────────────── 極端資料 ─────────────────────────
const long = (s, n) => s.repeat(n);
const LONG_TITLE = '這是一個非常非常長的投影片標題用來測試標題單行縮字與截斷的行為是否正確並且不會蓋到右上角的章節標籤';
const manyRows = Array.from({ length: 25 }, (_, i) => Array.from({ length: 8 }, (_, c) => (
  c === 0 ? `項目 ${i + 1} 名稱較長一點的列` : c === 1 ? `說明文字 ${i + 1}-${c}` : `${(i * 7 + c * 13) % 1000}.${c}`
)));

export const extremeDeck = {
  meta: { unit: `${UNIT}　${long('超長的頁尾單元名稱', 6)}`, fileBase: 'deck-demo-extreme' },
  slides: [
    { kind: 'cover', hero: 'EVALUATE STRATEGY PORTFOLIO', title: long('評估策略', 12), subtitle: long('這是超長的副標題', 8), kicker: long('商周百億 CEO 工作坊｜', 6), date: '2026.12.13 12:00:00 UTC+08:00' },
    { kind: 'agenda', items: ['營收拆解', '驅動因子', '歷史與未來動能', '棘手挑戰與指導原則', '第一階段：既有客戶回購率下滑與通路毛利持續被壓縮的根因分析', 'Strategic Option Evaluation and Prioritisation Framework', '加速增長情境設定', '交付與下一步'] },
    { kind: 'agenda', title: '兩個項目', items: ['只有兩項', '第二項'] },
    { kind: 'section', no: '12', title: long('章節標題很長', 6), subtitle: long('章節副標也很長', 8) },
    { kind: 'content', title: LONG_TITLE, tag: '12　一個很長很長的章節標籤文字', blocks: [{ type: 'text', title: '只有一個段落', lines: ['單一項目'] }] },
    {
      kind: 'content', title: '九張卡片、長文字', tag: '卡片',
      blocks: [{ type: 'cards', items: Array.from({ length: 9 }, (_, i) => ({ title: `${i + 1} ${long('很長的卡片標題', 3)}`, body: [long('卡片內文很長很長。', 8), long('第二段說明文字。', 4)] })) }],
    },
    { kind: 'content', title: '單一卡片、空卡片', blocks: [{ type: 'cards', items: [{ title: '只有一張', body: '單一項目時版面仍應置中且不拉伸。' }] }] },
    {
      kind: 'content', title: '超大數字的 KPI', tag: 'KPI',
      blocks: [{ type: 'kpis', items: [
        { value: '1,234,567,890,123 元', label: long('標籤很長很長很長的 KPI 說明文字', 3), note: long('備註很長很長', 6) },
        { value: '999,999,999,999%', label: '短標籤', tone: 'dark' },
        { value: '−12,345.678', label: '負數', tone: 'warn' },
        { value: '0', label: '零', tone: 'muted' },
        { value: '8888888888888888', label: '沒有空格的長數字' },
        { value: '1', label: 'a' },
      ] }],
    },
    {
      kind: 'content', title: '25 列 × 8 欄的表格', tag: '表格',
      blocks: [{ type: 'table', totalRow: true,
        columns: ['名稱', '說明', '甲', '乙', '丙', '丁', '戊', '己'].map((label, i) => ({ label, align: i > 1 ? 'right' : 'left' })),
        rows: [...manyRows, ['合計', '', '1', '2', '3', '4', '5', '6']] }],
    },
    {
      kind: 'content', title: '表格：長文字與空表', tag: '表格', rows: [2, 1],
      blocks: [
        { type: 'table', dense: true, columns: [{ label: '項目', width: 1 }, { label: '很長的說明欄位', width: 3 }, { label: '數值', width: 1, align: 'right' }],
          rows: [['A', long('這個儲存格的文字非常長，需要換行。', 4), '12,345,678,901,234'], ['B', 'Supercalifragilisticexpialidocious_Supercalifragilisticexpialidocious_Supercalifragilisticexpialidocious', '1'], ['C', '', { text: '警示', tone: 'warn', bold: true }]] },
        { type: 'table', columns: [{ label: '空表' }, { label: '沒有資料列' }], rows: [] },
      ],
    },
    {
      kind: 'content', title: '12 個長條', tag: '圖表', cols: [1, 1], rows: [1],
      blocks: [
        { type: 'bars', categories: Array.from({ length: 12 }, (_, i) => `第 ${i + 1} 類很長的名稱`), series: [{ name: '甲', values: Array.from({ length: 12 }, (_, i) => 10 + ((i * 37) % 90)) }, { name: '乙', values: Array.from({ length: 12 }, (_, i) => 5 + ((i * 53) % 60)), tone: 'dark' }] },
        { type: 'bars', orientation: 'horizontal', categories: Array.from({ length: 12 }, (_, i) => `橫向 ${i + 1} ${long('長', i % 5)}`), series: [{ values: Array.from({ length: 12 }, (_, i) => (i % 4 === 3 ? -(i * 3) : i * 9 + 4)) }], axisFormat: 'number' },
      ],
    },
    {
      kind: 'content', title: '超大數值的長條圖與單一類別', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'bars', categories: ['A', 'B', 'C'], series: [{ values: [123456789012, 98765432101, 5000000000] }], axisFormat: 'number' },
        { type: 'bars', categories: ['唯一'], series: [{ values: [42] }] },
      ],
    },
    {
      kind: 'content', title: '面板、重點框、文字：十二行長文字', tag: '文字', cols: [1, 1, 1],
      blocks: [
        { type: 'panel', title: long('超長的面板標題', 4), lines: Array.from({ length: 12 }, (_, i) => `${i + 1}. ${long('面板項目文字很長。', 3)}`) },
        { type: 'callout', title: long('重點框標題', 6), text: Array.from({ length: 10 }, (_, i) => `${i + 1}. ${long('重點框的段落文字很長很長。', 4)}`) },
        { type: 'text', bullets: true, lines: Array.from({ length: 30 }, (_, i) => `項目 ${i + 1}：${long('文字', (i % 5) + 1)}`) },
      ],
    },
    {
      kind: 'content', title: '空陣列與沒有區塊', tag: '空',
      blocks: [
        { type: 'cards', items: [] }, { type: 'kpis', items: [] }, { type: 'panel', title: '空面板', lines: [] },
        { type: 'text', lines: [] }, { type: 'bars', categories: [], series: [] }, { type: 'callout', text: '' },
      ],
    },
    { kind: 'content', title: '完全沒有區塊', blocks: [] },
    // ── 里程碑 2：新區塊的極端資料 ──
    {
      kind: 'content', title: '14 段瀑布圖（含負值、長標籤）', tag: '圖表',
      blocks: [{ type: 'waterfall', steps: Array.from({ length: 14 }, (_, i) => (
        i === 0 ? { label: '期初營業收入基準年度', value: 1200000, kind: 'base' }
          : i === 13 ? { label: '期末營業收入預估年度', value: 1650000, kind: 'total' }
            : { label: `第 ${i} 個驅動因子名稱很長`, value: (i % 3 === 0 ? -1 : 1) * (30000 + ((i * 53000) % 90000)), kind: 'delta' }
      )), target: { value: 1900000, label: '目標 190 萬，比自然增長高出很多很多很多' } }],
    },
    {
      kind: 'content', title: '兩根長條的瀑布圖與負起點', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'waterfall', steps: [{ label: '起', value: 10, kind: 'base' }, { label: '終', value: 25, kind: 'total' }] },
        { type: 'waterfall', steps: [{ label: '虧損基準', value: -40, kind: 'base' }, { label: '改善', value: 55, kind: 'delta' }, { label: '再惡化', value: -20, kind: 'delta' }, { label: '結果', value: -5, kind: 'total' }], target: { value: 0, label: '損益兩平' } },
      ],
    },
    {
      kind: 'content', title: '六個步驟且文字很長', tag: '流程',
      blocks: [{ type: 'steps', items: Array.from({ length: 6 }, (_, i) => ({
        title: `${i + 1}. ${long('步驟標題很長', 3)}`, body: long('每個步驟的說明文字都非常非常長，需要多行顯示。', 4),
      })) }],
    },
    {
      kind: 'content', title: '三個步驟（最少）', tag: '流程',
      blocks: [{ type: 'steps', valign: 'middle', items: [{ title: 'A' }, { title: 'B', body: '只有標題的步驟也要正常。' }, { title: '很長的步驟標題很長的步驟標題很長的步驟標題' }] }],
    },
    {
      kind: 'content', title: '四象限：很長的文字與五個字的徽章', tag: '矩陣', cols: [1, 1],
      blocks: [
        { type: 'quadrants', xLabels: ['很長很長的左端標示文字', '右端'], yLabels: ['上端很長標示', '下'], center: '中央文字很長很長', cells: [
          { title: long('超長的方塊標題', 3), value: '1,234,567,890', lines: [long('說明很長', 8), long('第二行說明', 6), long('第三行說明', 6), long('第四行', 6), long('第五行說明', 6)] },
          { title: '右上', lines: ['短'], tone: 'dark' },
          { title: '左下', value: '−12.5%', tone: 'light' },
          { title: '右下', lines: [long('說明', 20)], tone: 'charcoal' },
        ] },
        { type: 'pillars', items: [
          { badge: '一二三', title: long('很長的支柱標題', 3), body: long('支柱說明文字很長很長。', 8) },
          { badge: '2', title: '短', body: '短說明' },
          { badge: 'A1', title: '第三個支柱' },
          { badge: '四', title: '第四個支柱的標題', body: long('說明', 30) },
          { badge: '5', title: '第五個支柱' },
        ] },
      ],
    },
    {
      kind: 'content', title: '八列評分條與長標籤', tag: '評分',
      blocks: [{ type: 'progress', title: long('評分條的標題很長', 4), items: Array.from({ length: 8 }, (_, i) => ({
        label: `${i + 1} ${long('評分項目名稱很長', (i % 3) + 1)}`, value: (i * 13) % 100, max: 100, valueLabel: i === 3 ? '99,999,999 / 100,000,000' : undefined,
      })) }],
    },
    {
      kind: 'content', title: '四層、二十四個最末層節點的樹', tag: '樹',
      blocks: [{ type: 'tree', root: { label: '根節點營收很長很長的名稱', children: Array.from({ length: 3 }, (_, a) => ({
        label: `第一層 ${a + 1} 很長的節點名稱`, badge: a === 0 ? '＋' : undefined, children: Array.from({ length: 2 }, (_, b) => ({
          label: `第二層 ${a + 1}-${b + 1}`, badge: b === 1 ? '×' : undefined, children: Array.from({ length: 4 }, (_, c) => ({ label: `最末層節點 ${a + 1}-${b + 1}-${c + 1} 名稱` })),
        })),
      })) } }],
    },
    {
      kind: 'content', title: '只有根的樹與兩層樹', tag: '樹', cols: [1, 1],
      blocks: [
        { type: 'tree', root: { label: '只有一個根節點' } },
        { type: 'tree', root: { label: '根', children: [{ label: 'A', badge: '＋' }, { label: 'B' }, { label: '很長很長很長很長很長很長的 C' }] } },
      ],
    },
    {
      kind: 'content', title: '三十個點的矩陣（八個座標相同）', tag: '矩陣',
      blocks: [{ type: 'matrix', xLabel: '執行容易度（很長的軸標示文字）', yLabel: '營收潛力與策略重要性', quadrants: ['長期布局', '優先投入', '暫緩', '快速取勝'], legendTitle: '機會對照表', points: Array.from({ length: 30 }, (_, i) => (
        i < 8 ? { x: 0.5, y: 0.5, no: String(i + 1), label: `座標相同的機會 ${i + 1}`, tone: 'primary' }
          : { x: ((i * 37) % 100) / 100, y: ((i * 61) % 100) / 100, no: String(i + 1), label: `機會 ${i + 1} ${long('名稱很長', (i % 3) + 1)}`, tone: ['primary', 'dark', 'light', 'charcoal'][i % 4] }
      )) }],
    },
    {
      kind: 'content', title: '空矩陣、零個點', tag: '矩陣',
      blocks: [{ type: 'matrix', xLabel: 'X', yLabel: 'Y', points: [] }],
    },
    {
      kind: 'content', title: '左側面板：很長的文字', tag: '版型', cols: [1, 1], rows: [1, 1],
      side: { kicker: long('方案名稱很長', 4), title: long('方案標題非常非常長', 5), lines: Array.from({ length: 12 }, (_, i) => `${i + 1}. ${long('面板說明文字很長很長', 3)}`) },
      blocks: [
        { type: 'facts', columns: 2, items: Array.from({ length: 14 }, (_, i) => ({ label: `欄位 ${i + 1}`, value: i % 3 === 0 ? [long('內容很長很長', 4), '第二行'] : long('內容', i + 1) })) },
        { type: 'empty', title: long('沒有資料的標題很長', 3), hint: long('提示文字也很長很長很長', 4) },
        { type: 'kpis', items: [{ value: '1,234,567 元', label: '側欄版型下的 KPI' }, { value: '98%', label: '第二個' }] },
        { type: 'table', dense: true, columns: [{ label: '項目' }, { label: '值', align: 'right' }], rows: Array.from({ length: 8 }, (_, i) => [`列 ${i + 1}`, String(i * 11)]) },
      ],
    },
    {
      kind: 'content', title: '左側面板：只有標題', side: { title: '只有標題的面板' },
      blocks: [{ type: 'text', title: '內容', lines: ['右側只有一小段文字，版面仍應穩定。'], valign: 'middle' }],
    },
    {
      kind: 'content', title: '空的 facts、單一 empty、無提示', tag: '版型', cols: [1, 1],
      blocks: [{ type: 'facts', items: [] }, { type: 'empty', title: '沒有資料' }],
    },
    {
      kind: 'content', title: '長清單：多列換行、十一列', tag: '表格', note: '換行的列在放不下時會先收緊上下內距，仍放不下才縮字。',
      blocks: [{
        type: 'table',
        columns: [
          { label: '序', width: 0.9, align: 'right' }, { label: '機會名稱', width: 4 }, { label: '成長槓桿／面向', width: 3 },
          { label: '預估營收（億）', width: 2.1, align: 'right' }, { label: '四象限評分', width: 1.6, align: 'center' }, { label: '分數', width: 1.1, align: 'right' }, { label: '狀態', width: 1.5 },
        ],
        rows: Array.from({ length: 11 }, (_, i) => [
          String(i + 1), { text: i % 2 ? 'International Subscription Commerce Platform' : '企業禮贈與員工福利採購平台', bold: true },
          i % 3 === 0 ? 'Expand Adjacent Opportunities Globally' : '通路擴張', '123,456.78', '4 / 3 / 5 / 2', String(70 + i), '納入長清單',
        ]),
      }],
    },
    {
      kind: 'content', title: '長條圖：橫向、負值、百分比與單位', tag: '圖表', cols: [1, 1],
      blocks: [
        { type: 'bars', orientation: 'horizontal', axisUnit: '億', compactAxis: false, categories: ['A 區', 'B 區', 'C 區', 'D 區', 'E 區'], series: [{ name: '營收', values: [1234567, 987654, -45678, 300000, 12] }] },
        { type: 'bars', axisFormat: 'percent', compactAxis: false, axisUnit: '', categories: ['甲', '乙', '丙'], series: [{ name: '占比', values: [12.5, -3, 48] }, { name: '目標', values: [20, 10, 50] }] },
      ],
    },
    {
      kind: 'content', title: '評分條：八列、超長標籤', tag: '評分', cols: [1, 1],
      blocks: [
        { type: 'text', title: '說明', lines: ['標籤超過兩行會截斷並加「…」。'] },
        { type: 'progress', items: Array.from({ length: 8 }, (_, i) => ({
          label: i % 3 === 0 ? long('非常非常長的評分項目名稱', 4) : i % 3 === 1 ? 'A very long English scoring item label that keeps going on' : '短標籤', value: i * 11, max: 100,
        })) },
      ],
    },
    { kind: 'closing', hero: 'THANK YOU VERY MUCH INDEED', title: long('謝謝聆聽', 10), subtitle: long('下一堂的預告文字很長很長', 6) },
  ],
};
