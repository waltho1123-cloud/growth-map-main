# CLAUDE.md — opportunity-system（第三堂：識別機會）

本檔是 repo 根 `CLAUDE.md` 的延伸，Claude Code 讀到這個目錄的檔案時才會載入。常用指令、部署與跨單元約定在根檔（orient／handoff 契約的形狀看 `packages/contracts`）；RWD 慣例在 `.claude/rules/rwd.md`，簡報與報告匯出的共通規則在 `.claude/rules/export.md`；後端 API 與 AI 任務目錄在 `growthmap/ido-ai-service/CLAUDE.md`。

Vite + React，`src/` 依功能分目錄。流程：**工具分析 → 新增機會（模板一二三）→ 綜合檢查 → 交付**。

## 元件流（`src/components/`）
- **Dashboard/**：機會長清單首頁。`Dashboard.jsx`（新增機會、進度列；上方「匯出 ▾」選單＝簡報 PDF／PPTX／報告 PDF，底部「匯出長清單 PDF」）、`GrowthGapDashboard.jsx`（讀第二堂成長差距）、`OpportunityTable.jsx`、`ProgressBar.jsx`。
- **Editor/**：`OpportunityEditor.jsx` 容器 + `TabOne/TabTwo/TabThree.jsx` ＝ 模板一/二/三（TabThree 含四象限 AI 評分）。
- **Tools/**：`ToolLibrary.jsx`、`ToolAnalysis.jsx`（AI-01 洞察）、`DynamicField.jsx`。
- **Check/**：`CheckPanel.jsx`（CHK-1~5 規則引擎，`utils/checkEngine.js`）。
- **Handoff/**：`HandoffPanel.jsx`（快照凍結、交付第四堂）。
- **ai/**：`AiSuggestionCard.jsx`（人在迴路採納卡）、`CoachDrawer.jsx`（AI-07）、`AiRankPanel.jsx`（AI-04 排序面板，由 `Dashboard.jsx` 引入）。

## 狀態與資料模型
- **Context**：`OpportunityContext`（state + reducer + 雲端同步，唯一 state 來源）、`NavContext`（導覽）。
- **State**：`{ opportunities[], projectMeta, toolAnalyses, lastCheckRun, longlistSnapshots, editingId }`。
- **資料模型**（`utils/schema.js`；`SCHEMA_VERSION = 3` 定義在 `utils/constants.js`）：
  ```
  opportunity = {
    id, opportunityName, status, estRevenue, currency, usedTools[], aiScore, rank,
    template1: { companyType, growthDimension, growthLever, growthType[], insights },
    template2: { concept, method, targetCustomer, usp,
                 goToMarket:{rnd,production,pricing,marketing,channel,logistics,afterSales}, steps,
                 /* 舊欄位 goToMarketStrategy/implementationSteps 保留相容 */ },
    template3: { marketSize, unitPrice, competitiveEnvironment, topBrandsShare,
                 currentScale, cagr, ebitMargin, requiredInvestment, potentialHurdles,
                 successFactors, coreCapabilities, synergies /* 2026-09-10 講義 p102：操作潛力＝從綜效去思考 */,
                 ratings:{size,potential,path,rightToWin /* 0–5 */}, points, ebitBand, cagrBand }
  }
  toolAnalyses[code] = { inputs, insights[], opportunitiesNote[], status, updatedAt }
  ```
- **Migration**：`migrateData` / `migrateOpportunity` 為**冪等純增量補欄位**，不刪既有資料；新欄位與舊扁平欄位**並存**是刻意的漸進切換設計，勿「順手清理」舊欄位。各層先展開原物件再列舉已知欄位——**未列舉的鍵原樣保留**（2026-09-10 起）。
- **附加欄位協定（2026-09-10，Codex 對抗式審查後立；正本 `utils/additiveFields.js`）**：opportunity 文件是 whole-doc 覆寫，舊版分頁的 migration 若丟掉新欄位再整份寫回＝靜默資料遺失（已重現：新版寫 synergies → 舊版套用並回存 → 新版讀回變空）。兩層防護：(1) **firestore.rules 對 `users/{uid}/apps/opportunity` 要求 `data.schemaVersion ≥ 3`**（`opportunitySchemaOk()`），舊版客戶端被拒寫，新版收到 `permission-denied` 顯示「版本已過期，請重新整理」；(2) 純量附加欄位語意：**鍵不存在＝寫入者不認得，空字串＝使用者清空**——`migrate` 不得對它補預設值；`applyCloud` 以本地值補回缺鍵並回寫修復，reconcile 的 upload 分支先從雲端補回再上傳（`carryOverAdditiveFields`，路徑清單 `ADDITIVE_OPPORTUNITY_FIELDS`）。**新增純量欄位的 SOP**：加進 `ADDITIVE_OPPORTUNITY_FIELDS`、migrate 不補預設、`SCHEMA_VERSION` 與 rules 最低版本同步提升、**先部署前端再由使用者部署 rules**、補 `tests/rules` 與 `src/__tests__/additiveFields.test.js` 案例。任何繞過 app 的客戶端寫入（如 localhost 一次性匯入頁）也必須寫 `data.schemaVersion ≥ 3`。
- **狀態機**：`draft → insight_linked → evaluated → shortlisted → handed_off → archived`。
- **檢查引擎（CHK）**：例 CHK-1 機會營收總和 ≥ 成長差距 × 緩衝係數（預設 1.2，可於設定頁調整，ADR-010）；CHK-4 長清單合格數 7–12。資料一變動即令上次檢查失效。 **金額單位契約（2026-09-09 立，正本 `utils/amount.js`）**：第二堂所有營收欄位以「億」填寫 → `targetSnapshot.aspiration／momentum／growthGap` 皆為億；第三堂 `estRevenue` 以「元」填寫（既有資料全為元）。CHK-1、交付面板、PDF 顯示前一律以 `toYi()` 把元換算成億再比對／並列，顯示保留小數（`fmtAmount`）——修正前 CHK-1 拿元總和直接除以億差距，永遠 pass。
- **BCG 工具庫**（`utils/toolLibrary.js`）：24 工具，**17–24 啟用（內部洞察）**、1–16 預留（外部觀察）。資料驅動（ADR-007 / GD-08）。**1–16 的 fieldSchema 是 2026-09-09 起草的「草案欄位」**（`fieldSchema.draft=true` 為主持人用的內部旗標，**畫面不顯示**——2026-09-09 使用者裁定學員端不該看到「草案」字樣；Dropbox 與 repo 都沒有 BCG 原始方法論規格，欄位依標準策略框架設計，主持人確認後把該工具的 draft 移除、要改欄位直接改 toolLibrary.js），仍 `defaultEnabled:false`。外部工具的分析頁另保留「觀察資料／研究筆記」自由欄（`inputs.notes`，隨既有同步）作為萬用出口；`utils/toolAiInput.js` 的 `buildAiInsightInput` 決定 AI 按鈕可否按（至少一個欄位有值，或筆記 ≥ 20 字；內部工具只看欄位），並把有值欄位＋筆記一起餵 AI-01；**什麼都沒填時 AI 仍可按**，改走假說模式（見 `growthmap/ido-ai-service/CLAUDE.md` 的 AI 任務目錄 AI-01），按鈕文字變「請 AI 依公司背景提出假說洞察」並顯示琥珀提示（2026-09-09 使用者裁定）。

## 持久化與雲端即時同步
- **本地**：localStorage，key `bw-ceo-opportunities`（`utils/storage.js` 的 `STORAGE_KEY`）。
- **雲端**：Firestore 文件 `users/{uid}/apps/opportunity = { data, updatedAtMs, updatedAt, version, writer }`（`lib/cloud/sync.js`）。`firestore.rules` 限本人讀寫。
- **即時同步（onSnapshot）**：`OpportunityContext` 訂閱雲端文件，其他裝置變更約 1 秒自動套用。防回授三層：
  1. 每裝置 `clientId` 寫入文件，略過 `writer===自己` 的回送；
  2. 略過 Firestore `hasPendingWrites`（自己未確認的樂觀寫入）；
  3. **內容簽章**分辨「使用者編輯」vs「套用快照」，後者不回寫。
- **衝突解析**：`reconcile()` — `localTs===0`（本 session 未動）→ 取雲端；雲端較新 → 取雲端；否則上傳。並發編輯為 **last-write-wins**。交付快照（longlistSnapshots）以 version union 保留。**localTs 只能由真正的使用者編輯推進**：儲存效果在初始掛載（把 localStorage 原樣落地）與內容未變的重繪時不得更新 localTs（`lastSavedSigRef`）——2026-09-09 事故：staging 瀏覽器（本機狀態全空）登入後被判成「比雲端新」，整份上傳蓋掉 19 個機會與工具分析；靠 Firestore 1 小時版本保留（無 PITR）用服務帳號 `scripts/firestore-restore.mjs <docPath> <readTime> --apply` 還原（讀舊版本→存 `restoreBackups/`→寫回並把 updatedAtMs 設為現在）。事故後 opportunity 每次頁面載入都會產生新 clientId，多次重新整理＝多個 writer 連續覆寫是同一台瀏覽器。單元一、二走 `@growthmap/cloud` 的 zustand subscribe 追蹤（掛載不觸發），當日未受影響。

## 匯出 PDF（`utils/pdfExport.js`，jsPDF）
- 結構化報告：封面 → 每個機會的模板一/二/三（含四象限評分視覺化、EBIT/CAGR 分級、AI 排序/評分/狀態）→ 工具分析洞察頁（AI-01）→ Long-list 總表。
- 換頁機制：`measureField`（單一高度公式）、`addField`（依實際行數換頁、超長逐行跨頁）、`addBlock`（標題列與第一欄位一起換頁，避免孤兒）。

## AI 回傳值的兩個 gotcha

> ⚠️ **gotcha**：AI-03 的 `rationale` 與 AI-07 的對話**不會被持久化**（採納四象限評分時只存 `ratings/ebitBand/cagrBand`）。匯出 PDF 等下游因此取不到 rationale。

> ⚠️ **gotcha（渲染型別防護）**：AI 回傳值的型別不可控——同一欄位可能回字串，也可能回物件；把物件直接當 React child 會在渲染期拋錯，整頁白屏且 catch 不到。opportunity-system 渲染任何 AI 回傳值前，一律先經 `src/lib/ai/aiText.js` 的 `aiText`（單一安全字串）／`aiLines`（字串陣列），清單的 key 用 index、不要用 AI 值。
