# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案概述

**成長藍圖實作平台（Growth Blueprint Platform）** — 商周百億 CEO 工作坊的線上實作平台。

一個 repo 內含多個部分。四個前端單元是**同一工作坊的階段性課程（第一～四堂），資料互相關聯**（見下方「跨單元資料流」），只是各自獨立建置部署。前端單元已統一為 **Vite 8**（momentum 為 TypeScript），以 **npm workspaces** 統一管理：root 一次 `npm install`（單一 lockfile，單元不再各自安裝），批次指令見下：

| 路徑 | 內容 | 框架 | 建置輸出 |
| --- | --- | --- | --- |
| repo 根（`index.html` + `css/ js/ data/ pages/`） | Portal 入口站（單元卡片資料驅動自 `data/unit-registry.json`；全站登入膠囊 `js/portal-auth.js`（email／密碼登入，表單與錯誤翻譯共用 `js/auth-ui.js`，見下方「登入方式」）；**Wiwi Hub SSO 落地頁 `pages/sso-callback.html`**（見「登入方式」的 Wiwi Hub SSO 小節）；**平台帳號管理頁 `pages/admin.html`**——帳號與密碼（經後端服務帳號建帳號／設密碼／停用／刪除）＋登入方式設定＋活動目錄／平台封鎖＋AI 白名單＋增補管理員，root 管理員寫死於 firestore.rules；portal 層 Firebase config 唯一複本在 `js/firebase-config.js`（正本 `packages/firebase`，config-sync.test 驗一致＋CDN 版本＝安裝版）；同源共享 session，portal 登入＝四單元登入；**管理員登入後膠囊顯示「帳號管理」連結**（判定＝以登入者身分能否讀 `platform/meta`，與 rules／後端 admin-guard 同源）。portal 層未 hash 的 `js/`／`css/` 由 Caddyfile 送 `no-cache`（ETag 重驗證）；2026-09-09 曾因缺此標頭讓瀏覽器啟發式快取舊 `portal-auth.js` 數天，故 `index.html`／`admin.html` 的模組網址帶一次性 `?v=`。**登入會自動寫 `platformUsers/{uid}` 帳號目錄**（useAuth 內 fire-and-forget）；封鎖帳號＝全平台禁寫（isBlocked 織入所有寫入規則），完全停用走 Firebase Console | 純靜態，Caddy 提供 | 無需建置 |
| `growthmap/opportunity-system/` | 識別機會（第三堂） | Vite 8 + React + Tailwind | `build/`（**要 commit**） |
| `growthmap/aspiration-case/` | 願景 | Vite 8 + React + zustand | `dist/`（要 commit） |
| `growthmap/momentum-case/` | 動能 | Vite 8 + React + TS | `out/`（要 commit） |
| `growthmap/evaluate-strategy/` | 評估策略（第四堂，**多人協作**，2026-08-10 新增） | Vite 8 + React + zustand + Tailwind | `dist/`（要 commit） |
| `growthmap/ido-ai-service/` | AI/BFF 後端 | Node + Hono + Anthropic SDK | 無建置、無 lint，直接跑 `src/`（測試 `node --test`，與原始碼同目錄 `src/*.test.js`） |
| `packages/contracts/` | 跨單元資料契約 `@growthmap/contracts` | 純 ESM JS + .d.ts | 無建置（`node --test`） |
| `packages/cloud/` | 共用同步協定 `@growthmap/cloud`（load/save/subscribe/reconcile） | 純 ESM JS + .d.ts | 無建置（`node --test`） |
| `packages/pdf/` | 共用 PDF 匯出管線 `@growthmap/pdf`（`captureElementToPdf`：一個長區塊切成 A4 多頁，aspiration／evaluate 的報告 PDF；`captureElementsToPdf`：多個區塊各從新頁開始接成一份 A4，momentum 的全步驟報告 PDF；兩支共用內部的 `renderElementToCanvas`（表單換 div、echarts 換圖、截圖），改截圖規則只改那一處；`captureSlidesToPdf`：一個元素一頁的投影片 PDF，由 `@growthmap/deck` 使用；opportunity 另用自家 `utils/pdfExport.js` 的 jsPDF 結構化報告；複本視窗寬度與擷取範圍的規則見「全站 RWD 慣例」） | 純 ESM JS + .d.ts | 無建置 |
| `packages/deck/` | 共用簡報套件 `@growthmap/deck`（投影片規格 → 固定 1280×720 DOM → 簡報 PDF＋可編輯 PPTX，四單元共用；見下方「簡報匯出」） | 純 ESM JS + .d.ts，原生 DOM（不用 React） | 無建置（`node --test`） |
| `packages/firebase/` | 共用 Firebase 層 `@growthmap/firebase`（config/init/auth hook） | 純 ESM JS + .d.ts | 無建置（`node --test`；`config-sync.test.js` 讀 repo 根 `js/` 的 portal 複本，**改 portal 層 JS 可能讓這包的測試變紅**） |
| `packages/ui/` | 共用 UI `@growthmap/ui`（AppErrorBoundary；`ExportMenu`＝單元一～三的「匯出 ▾」選單，行為共用、外觀由單元給 class，用法見 `packages/ui/README.md`；createElement 免 JSX） | 純 ESM JS + .d.ts | 無建置 |

### 跨單元資料流（改資料欄位前必讀）

三單元共用 Firestore 資料契約 `users/{uid}/apps/{appKey}`，appKey＝`momentum`（第一堂）/ `aspiration`（第二堂）/ `opportunity`（第三堂），資料串成一條管線：

1. momentum-case 寫 `apps/momentum`；aspiration-case 寫 `apps/aspiration`。aspiration 文件另有 **additive** 的 `tamSamSom`（TAM／SAM／SOM 三層：`{ description, size }`，億）與 `partA[].businessModel`（`existing`／`new`，舊資料缺此欄由 UI 依 id 推定），2026-09-10 依講義 p21–37 新增；判讀規則（SAM≠TAM、20% 市佔門檻、四格合計 ≤ SOM）純函式在 `aspiration-case/src/lib/marketLayers.js`。兩者都不在 orient 契約內，消費端可忽略。
2. **opportunity-system 跨單元讀 `apps/aspiration`**（`src/lib/cloud/orient.js`）：取 `data.companyInfo.naturalGrowth.targetRevenue2028`（自然增長）、`data.companyInfo.aspirationGrowth.targetRevenue2028`（加速增長）、`data.partA`（營收拆解），算出成長差距餵給 `GrowthGapDashboard` 與 CHK-1。
3. opportunity-system 的 `HandoffPanel` 快照凍結後交付第四堂。

**風險**：這條契約沒有共用程式碼保護——orient.js 的 fallback 全是 `|| 0`，**改 aspiration-case 的上述欄位名會靜默弄壞第三堂**（儀表變 0、不報錯）。改任一單元寫入的資料形狀前，先 grep 其他單元有沒有讀它。另：同步協定（load/save/subscribe/reconcile）唯一正本在 `@growthmap/cloud`——各單元的 `lib/cloud/sync` 只是綁定自家 firebase 實例的薄轉接層，**修同步 bug 一律改共用包**；三單元現皆為 onSnapshot 即時同步＋防迴授四層（hasPendingWrites／writer=clientId／applying 旗標／內容簽章 onSaved 後記錄）。**momentum 與 aspiration（走 `createCloudSyncBootstrap` factory）另有 section 級 merge**：雲端文件 additive `sectionTs` 記各 top-level section 最後編輯毫秒，兩台裝置並行編輯不同 section 互不覆蓋（`mergeBySection` 純函式，tie 偏本地＋內容比較用 stableStringify 防 Firestore key 排序誤判＋tie-with-diff 破對稱防 ping-pong）；opportunity 仍為 whole-doc reconcile（有 migrate／交付快照 union 獨有層，刻意不併入——不同 appKey 不同文件，兩種語意各自一致）。**Section 刪除走墓碑（tombstone）**：直接刪 `data.{key}` 會被開著的 client 秒級復活——正確的運維刪除是三件一起做：刪 `data.{key}`＋刪 `sectionTs.{key}`＋寫 `sectionTombstones.{key} = Date.now()`（毫秒）。墓碑生效後 ts ≤ 墓碑的殘值不套用、不上傳；使用者在刪除**之後**的新編輯（ts > 墓碑）合法復活該 section 並自動清墓碑；雲端同時有資料與墓碑時資料優先。注意：對 aspiration 的 orient 契約欄位（companyInfo/partA）下墓碑會觸發 dev guard 擋上傳且弄壞第三堂——那些欄位不該刪。**2026-08 起契約已程式碼化為 `@growthmap/contracts`**：`APP_KEYS`、`extractOrientSnapshot`（opportunity 消費端）、`assertOrientProducerShape`（aspiration dev 模式每次上傳前驗形狀，改壞欄位名＝dev console 立即報錯並擋下該次上傳——不炸整個同步，`[cloud sync] guardSnapshot rejected upload` 即此守衛）。三單元的 appKey 與 orient 欄位讀取都必須走契約包，勿再寫字面字串；改契約形狀＝改 `packages/contracts` ＋ 生產/消費兩端同步。

**ADR 更新（2026-08-09 Phase 2d 完成）**：firebase config／lazy init／auth hook 已合一於 `@growthmap/firebase`（盤點確認三份純複製、零行為分歧，單元檔為薄 re-export 保持 import 路徑）；**AuthWidget（登入按鈕 UI）刻意留在各單元**——樣式與版位屬單元自主範圍，僅邏輯層共用。

### 登入方式：email／密碼（2026-09-08 起，取代 Google OAuth）

全平台（portal 膠囊、管理頁、四單元）改用 Firebase **Email/Password** 供應商登入。邏輯唯一正本在 `@growthmap/firebase`：`signInWithEmail`／`sendPasswordReset`／`sendVerificationEmail`／`describeAuthError`（Firebase 錯誤碼→繁中）＋ React hook `useEmailLogin`（欄位、送出、忘記密碼）與 `useEmailVerification`（寄驗證信、「我已驗證」＝reload＋強制刷新 token，讓後續 AI 呼叫帶到新 claim）；無建置的靜態頁（`js/portal-auth.js`、`js/platform-admin.js`）用等價複本 `js/auth-ui.js`（改錯誤文案兩處一起改；config-sync.test 驗其 CDN 版本）。表單樣式仍屬各單元（AuthWidget／LoginGate），與 Phase 2d 的 ADR 一致。

**email 信任邊界（改登入方式的安全後果，勿回退）**：email／密碼帳號的 email 是填寫者自稱，未點驗證信前不可信。凡以 email 授權的地方一律要求 `email_verified == true`：firestore.rules 的 `hasVerifiedEmail()`（`isPlatformAdmin`、第四堂 `isInvited`／`isSelfJoin`）與後端 `evaluateCaller`（AI 白名單；在名單但未驗證回 403 `IDO_EMAIL_UNVERIFIED`）。未驗證帳號仍可登入、使用單元一～三與自己建立的第四堂專案。Google 時代建立的帳號（2026-09-08 盤點 7 個）本來就已驗證。`platformUsers/{uid}` 多寫 `emailVerified`，管理頁對未驗證者顯示標記。

**帳號與密碼統一由管理員控管（做法 A，2026-09-08 裁定）**：平台不提供自助註冊；學員端登入表單不提供「忘記密碼」（顯示「請聯絡平台管理員」，只有管理頁登入表單保留重設信給管理員自助）。管理員在 `pages/admin.html` 的「帳號與密碼」卡建帳號、指定／重設密碼、停用／啟用，在「登入方式設定」卡一鍵啟用 Email/Password 供應商＋關閉自助註冊——全部經後端 `/api/admin/*` 以 **Firebase 服務帳號**代辦（Identity Toolkit REST；`src/service-account.js` 以 Node crypto 簽 jwt-bearer 換 OAuth token，仍不引入 firebase-admin）。管理員建立或設密碼的帳號一律 `emailVerified=true`（管理員背書），rules／AI 白名單的驗證守門直接放行。既有 Google 帳號由管理員直接設密碼（uid 不變、資料不動）。管理員身分後端不另存名單：`src/admin-guard.js` 用呼叫者 token 探測 `platform/meta` 可讀與否，正本仍是 firestore.rules。**刪除帳號**（2026-09-09）：需在請求重打目標 email、不能刪自己；Auth 先刪，再以同一把服務帳號走 Firestore REST 刪 `platformUsers/{uid}`（一定）與 `users/{uid}` 工作簿整棵樹（`purgeData` 勾選才刪，`src/admin-firestore.js` 遞迴含子集合、2000 份文件安全閥）；Firestore 清理失敗不回滾、以 `purge.error` 回報。第四堂 evalProjects 成員資格不動。

**Bootstrap（金鑰只存 Coolify，不進 git／對話）**：Firebase Console → 專案設定 → 服務帳號 → 產生新的私密金鑰 → 整份 JSON 存 Coolify 後端應用 `growthmap-ai` 的環境變數 `FIREBASE_SERVICE_ACCOUNT_JSON` → 重新部署後端 → 在容器內跑 `node scripts/auth-admin.mjs configure`（用 Coolify 應用頁的 Terminal，或從管理網路 SSH 到主機後 `docker exec` 進容器；啟用 Email/Password＋關閉自助註冊）→ root 管理員用管理頁登入表單的「忘記密碼」設自己的密碼 → 之後全由管理頁操作。CLI 另有 `status`／`list`／`set-password <email>`（密碼走 `NEW_PASSWORD` 環境變數）／`verify-email <email>`／`delete <email> [--purge-data]`／`google-provider <enable|disable>`。**Google 供應商已於 2026-09-09 關閉**（admin v2 `defaultSupportedIdpConfigs/google.com` enabled=false；帳號與資料不動），管理頁「登入方式設定」卡可重新啟用；`auth-config` 回 `googleEnabled`。未設金鑰時 `/api/admin/*` 回 503 `IDO_ADMIN_NOT_CONFIGURED`，其餘功能不受影響。

### Wiwi Hub SSO（2026-09-10 起，第三種登入入口；帳號仍由管理員控管）

公司中控 [wiwi-hub](https://hub.wiwiapps.com) 的「成長藍圖」卡片可免密碼進本平台。交接兩段式：hub `/launch/growth-map-main` 簽 60 秒 HS256 token（`iss=wiwi-hub`、`aud=growth-map-main`、`email`）→ 302 到 `pages/sso-callback.html?sso_token=…`（純靜態頁，`js/sso-callback.js`）→ 頁面立刻把 token 從網址列移除並 `POST ${AI_BASE_URL}/api/auth/sso/exchange`（跨網域，走既有 CORS 白名單）→ 後端 `src/hub-sso.js` 驗章 → 以 email `lookupByEmail` 查**既有** Firebase 帳號（**無 JIT、不建帳號**；查無、停用、驗章失敗一律同一個 401 不洩漏存在性）→ 用既有服務帳號簽 Firebase **custom token**（300 秒）→ 前端 `signInWithCustomToken` → `location.replace('/')`。成功路徑零過場（不渲染 UI），失敗才顯示錯誤卡（改用帳密登入／回 Wiwi Hub）。同源共享 session，落地後四單元同樣已登入。

政策：既有 email／密碼登入完全不動（純加法）；帳號建立仍只在管理頁（hub 有帳號但本平台沒有的人，點卡片會被安全拒絕）；`emailVerified` 不因 SSO 改變（管理員建的帳號本來就已驗證）；管理員身分仍由 firestore.rules 決定，hub 的 role 不帶入。啟用條件＝後端同時設有 `HUB_JWT_SECRET`（與 hub 同值）與 `FIREBASE_SERVICE_ACCOUNT_JSON`，缺一則端點回 404、健康檢查 `ssoConfigured:false`。回滾＝hub 後台 `/admin/apps` 取消勾「成長藍圖」的 SSO（卡片回到純連結），本平台不必改碼。不引入 jose／jsonwebtoken／firebase-admin：HMAC 驗 hub token 與 RS256 簽 custom token 皆 Node 內建 crypto（與「自實作 Firebase token 驗證」同一裁定）。

### 第四堂（evaluate-strategy）——多人協作模型，與單人模型刻意分離

第四堂承接第三堂交付快照做「評估策略」（四維評分 → 2×2 矩陣短名單 → 編組 1–3 個策略方案 → 財務三表 → 疊加達標 → 交付第五堂），PRD 正本在 Dropbox《成長藍圖平台_評估策略模組_PRD_v1.0》。與單元一～三的三個關鍵差異：

1. **資料模型是共享專案，不是單人工作簿**：`evalProjects/{projectId}` 主文件（成員/邀請/criteria/settings/synergies/consensus）＋子集合 `opportunities`／`rounds`／`scores`／`plays`／`assumptions`／`handoffs`。存取閘門是 `memberUids`。**授權邊界（2026-08-10 對抗式審查後硬化，正本在 firestore.rules 註解）**：membership 欄位（members/memberUids）owner-only；邀請欄位 owner/facilitator；自助加入（isSelfJoin）只能消耗自己的邀請、角色鎖 inviteRoles[email]、不得夾帶其他邀請；coach 全面唯讀；`rounds` 主持人限定且 **docId＝輪次號**（score 規則靠它查輪次開放）；`scores` docId 綁 `{oppId}__r{round}__{uid}`、輪次開放才可寫、提交後鎖定（主持人只能翻 submitted 旗標解鎖）；`handoffs` owner-only create、docId 綁版本號、不可變。業務子集合（opportunities/plays/assumptions）刻意維持 **trusted-editor 邊界**——schema 與數值完整性不下沉到 rules，本系統防「誤操作」不防「惡意成員」（內部單租戶裁定）。**改 firestore.rules 後必須部署**（`npx firebase-tools deploy --only firestore:rules`）——rules 沒上線第四堂整個不能用。
2. **同步不走 `@growthmap/cloud`**（該包仍被 import，但只用與同步無關的 `installChunkReloadRecovery`，見「部署」）：多人並行編輯用「細粒度文件＋onSnapshot」直訂閱（`src/lib/db.js` 是唯一讀寫面）；**主文件上的 criteria/settings/consensus/synergies 一律 field-path update（`criteria.anchors.size.5` 這種粒度），禁止讀舊物件整包覆寫**——防兩人並行編輯的 lost-update（對抗式審查 P2）。`@growthmap/cloud` 的 section merge/reconcile 仍只屬單元一～三。登入為硬需求（無離線後援語意）。**文件大小護欄**：play 文件與交付快照有 1MiB 上限風險，`approxJsonBytes`＋`FIRESTORE_DOC_SOFT_LIMIT`（900KB）在 P-09 警示、P-14 凍結前硬擋。
3. **跨單元讀取走 handoff 契約**：`@growthmap/contracts` 新增 `extractHandoffSnapshot`／`listHandoffVersions`／`assertHandoffProducerShape`（生產端＝opportunity-system `utils/handoff.js`（dev 模式建快照即驗形狀）、消費端＝evaluate-strategy `src/lib/import.js`）。承接語意（三段）：文件 id `imp-{sourceId}`；重新同步 (1) 補新機會 (2) 不覆寫既有補件 (3) **上游修正偵測**——`upstreamFingerprint` 比對，變了就標 `staleUpstream`＋存 `upstreamPending`，P-02 逐列「套用上游／保留本地」人工合併。`targetSnapshot` 差距核心值優先取快照內建、缺了 fallback 讀 apps/aspiration（orient 契約）。

單元內結構：`src/domain/`（純函式：scoring/matrix/matrixLayout/guards/finance/rollup/sequencing/checks/model/workshop/deck＋criteria，Vitest 測試在 `src/__tests__/`——只涵蓋 domain，db／import／UI 沒有測試）、`src/lib/`（db/import/ai/events/format/useHashRoute）、`src/store/`（zustand 即時鏡像＋useSyncStatus 寫入追蹤）、`src/components/pages/`（P-01～P-17 對應 PRD 頁碼；檔名是 `P01…`～`P14…`、`P17Board`，**P-15＝`AiDrawer.jsx`、P-16＝`AssumptionsDrawer.jsx`** 兩個全域抽屜，沒有 `P15`／`P16` 開頭的檔）。**R4/R5 已於 2026-08-10 補齊**：P-06 工作坊主持台（`workshop/1`、`workshop/2`；匿名投票採 PD-08 半記名——原始票 `wsVotes` 僅主持人與本人可讀、主持人端彙總 tally 回寫 `workshops/{場次號}` 文件，投票題 `status != 'open'` 後 rules 即拒寫；匿名意見板 `wsOpinions` 本人建立／編輯，其他成員只能動 `likes` 欄位）、P-15 AI 四模式抽屜（後端 `EVA-HAT/EVA-REDTEAM/EVA-REVERSE/EVA-SCAN` 任務，GR-8 強制編輯後採納→轉「AI 假說」假設，稽核進 `aiLogs`）、P-17 進度看板＋評論（`comments` 是 coach 唯一可寫面）、成熟度 50/70/90、矩陣 PNG、NPV 選填、EVT 埋點（`events` 子集合 append-only）。輸出：簡報 PDF＋PPTX（同一份投影片規格，走 `@growthmap/deck`）＋報告 PDF（`@growthmap/pdf`）＋JSON。

**第四堂的版面與 RWD（2026-12-13，手機跑版修正後立）**——改這個單元的畫面前先讀：

- **外殼**：版面與「路由→頁面」對照（`pageFor`）在 `Shell/WorkspaceView.jsx`；`App.jsx` 的 `Workspace` 只留資料綁定與成員守門。寬度 < 1024px（`lg` 以下）側欄不顯示，改用 `SideNav.jsx` 匯出的 `MobileNav` 左側抽屜；頂欄只留「選單鈕・專案名・達標・同步狀態」（綜合檢查燈號 ≥ 640px 才出現），假設庫／評論／AI 協作／登出／返回藍圖／專案清單／綜合檢查／角色都在抽屜裡——**頂欄新增功能時要同時加進 `MobileNav`**，否則手機上找不到。角色標籤 ≥ 1280px 在頂欄、1024–1279px 在側欄底部。
- **窄螢幕寫法**：格線一律寫基礎欄數（`grid grid-cols-1 md:…`）——只寫 `lg:grid-cols-N` 時隱含欄是 auto，會被最寬的子元素撐破整頁。只給窄螢幕用的 class 用 `max-xl:` 而不是 `max-lg:`：側欄在 `lg` 出現後，1024px 的內容區只剩約 736px，和 768px 平板一樣窄（`common/ui.jsx` 的 `Chip`／`Btn` 已預設 `max-xl:whitespace-nowrap`）。寬表格包 `overflow-x-auto`，在容器內橫向捲動，第一欄（名稱）用 `max-xl:sticky`。只有手機才需要的版面（例：P-04 評分表把名稱欄固定成 112px、評分鈕加寬到 36px）用 `max-md:`——768–1279px 的內容區放得下原本的表格，套手機版面反而多出橫向捲動、列高暴增（2026-12-13 全站檢查時兩度改錯範圍）。
- **觸控與鍵盤**：`src/index.css` 有一條 <1280px 的全域規則（勾選框／圓鈕 20px，包著它的 `label` 與文字輸入框、下拉選單至少 36px 高）。三個抽屜（假設庫、評論、AI 協作）按 Esc 關閉走 `common/ui.jsx` 的 `useEscapeClose`：輸入法選字中不關、焦點在輸入欄位時第一下只離開欄位（第二下才關）、畫面上有 `Modal`（帶 `data-modal`）時不關。新增抽屜沿用這個 hook；新增蓋在抽屜上面的遮罩式元件要帶 `data-modal`。觸控目標的高度一律 `max-xl:min-h-9`（768px 也要 ≥36px；會改變表格寬度的放大才用 `max-md:`，例如 P-04 評分鈕在 <1280px 加高、<768px 才加寬）。1024–1279px 頂欄與側欄同時出現時，兩者的項目另加 `pointer-coarse:min-h-9`：觸控裝置才加高（iPad 橫放；這個變體不限寬度，≥1280px 的觸控筆電也會加高），滑鼠不變。P-05 矩陣的泡泡與分隔線用透明熱區補到 36px，外觀不變，但桌面的 hover 與拖曳範圍也跟著變大；P-09 假設狀態小圓點的熱區只往上下撐（`after:-inset-y-3.5`），左右只多 3px——往左右撐會蓋到相鄰的數字輸入框，點輸入框邊緣就誤開假設抽屜（2026-12-14 覆核時發現）。
- **捲動容器與 PDF 匯出**：`@growthmap/pdf` 擷取期間會在目標元素加 `pdf-exporting` class，`src/index.css` 據此把 `overflow-x-auto` 還原成不裁切、表格 `min-width` 歸零、儲存格恢復換行——不還原的話，手機匯出的 PDF 會少掉表格右側欄位。本單元只有 P-14 交付頁走 PDF 匯出；在被擷取的區塊裡加捲動容器或 `min-w-*` 後，要實際匯出一份打開看。P-14 步驟五分年表的「收/成/利/資」格用 `slashJoin` 串接：瀏覽器不在「數字/數字」的斜線處斷行，儲存格恢復換行後數字欄仍會把第一欄（方案名）擠成一字一行、甚至把整份報告撐寬縮小（2026-12-14 修）；新增類似的斜線串接格要沿用，第一欄另有 `max-xl:min-w-[7.5rem]`。（這條講的是「匯出報告 PDF」；簡報 PDF 見下一條。）
- **簡報 PDF 與 PPTX（P-14，2026-12-14 起走共用套件）**：和「匯出報告 PDF」（把頁面上的預覽區切成 A4 多頁）是兩條不同的路。`domain/deck.js` 的 `buildDeckSlides` 是純函式，回傳 `@growthmap/deck` 的 `Deck` 規格（封面→目錄→評估結論一覽→六章→結尾），「匯出簡報 PDF」與「匯出 PPTX」都用這一份；畫投影片、縮字、輸出 PDF／PPTX 都在套件裡（共通規則見下方「簡報匯出」）。第四堂特有的部分留在 `domain/deck.js`：表格分頁、長文字截斷與「…另 n 項」、數字欄寬（`fitNumberRows`：放不下先去小數、再改萬／億縮寫），以及矩陣的名次——用和 P-05 排序表相同的篩選與排序（沒有座標的機會不占名次），泡泡內的數字才會和頁面一致。測試在 `src/__tests__/domain-deck.test.js`。
- **P-05 矩陣**：`pages/P05MatrixChart.jsx` 用 ResizeObserver 量容器寬度、以真實像素排版（名稱與象限標題字級固定 11px，不是整張圖縮放）；版面演算法是純函式 `domain/matrixLayout.js`（`fitDomain` 算「聚焦落點」的座標範圍、`dodgeBubbles` 錯開重疊的泡泡、`placeLabels` 讓名稱避讓並拉引線，放不下先縮短再隱藏），測試在 `src/__tests__/domain-matrix-layout.test.js`。圖內元素（泡泡、文字、線條）的樣式一律寫成 SVG 屬性、不用 Tailwind class，因為匯出 PNG 走 html2canvas。泡泡內的數字＝排序表名次。
- **怎麼驗**：本單元沒有免登入的預覽頁（登入是硬需求）。版面至少量 320／360／390／768／1024／1100／1279／1280px，每個寬度看整頁有無橫向溢出、有無文字被擠成一字一行。

### 全站 RWD 慣例（入口站、管理頁與單元一～三；2026-12-13 全站檢查後立）

改任何單元或入口站的畫面前先讀；第四堂另有上一段的專屬規則。

- **輸入框字級**：iOS Safari 聚焦字級小於 16px 的輸入框會自動放大整頁、而且不會縮回。四個單元的 CSS 入口與 `css/portal.css` 各有一條 `@media (hover: none), (pointer: coarse)` 規則，把文字輸入框、文字框、下拉選單固定成 16px（滑鼠裝置不受影響）；新增單元或獨立樣式表時要帶上。這條規則在桌面瀏覽器縮窄視窗時不會生效，要開觸控模擬才看得到。
- **寬表格在窄螢幕改成卡片**：同一個 `<table>` 用 CSS 切成每列一張卡片，不另外渲染一份 DOM，所以卡片與表格編輯的是同一筆資料。切換點：單元一 Step 2 驅動因子 <768px、單元二 Ansoff 表 <1024px、單元三長清單 <1024px（768–1023px 排兩欄）、管理頁三張表 <900px（`table.stack`＋`td[data-label]`，欄名由 `js/platform-admin.js` 渲染每一列時寫入）。卡片上的欄位名稱是只在卡片版面顯示的元素，改欄位時表頭與這些標籤要一起改。表格裡的按鈕與徽章一律 `white-space: nowrap`——儲存格為了長 email 開了 `overflow-wrap: anywhere`，按鈕不擋的話會被拆成一字一行。
- **登入元件不蓋內容**：單元一～三的 `AuthWidget` 在窄螢幕不用 `fixed`（單元一：一律 `absolute`，`WizardShell` 頁首在手機上方留位；單元二：<1280px `absolute`、≥1280px `fixed`；單元三：<1280px 自成一列、≥1280px 疊在頁首右上）。入口站的登入膠囊（`js/portal-auth.js`）在 ≤520px 可能換成兩列：登入後 `<body>` 加 `gbp-signed-in` 讓頁頂多讓位，彈出面板的位置依膠囊實際底部計算。改頁首高度或膠囊內容時，用「320px＋長 email＋未驗證」這個組合看一次。
- **PDF 匯出跟著畫面的斷點走**（`@growthmap/pdf` 的 `captureElementToPdf`，單元一、二與第四堂的報告 PDF）：html2canvas 把文件複製到寬度＝`windowWidth` 的 iframe 裡排版，複本裡的 media query 依這個寬度判斷。`windowWidth` 取「實際視窗寬」與「元素內容寬」較大者，擷取範圍取複本排好版之後的實際尺寸。所以手機匯出的 PDF 就是卡片版面（內容相同、頁數較多），桌面匯出的是表格。勿改回「拿元素寬度當視窗寬度、照畫面量擷取高度」：元素比視窗窄時（側欄、外距、傳統捲軸）複本會落到更窄的斷點，內容擠在頁面左側、底部被切；內容比視窗寬時尾端多出空白頁。**切頁**（`packages/pdf/pages.js`，有 `node --test`）：一張截圖切成多頁 A4 時，剩下不足 5mm、或剩下的部分沒有任何內容像素（RGB 任一通道 < 200；白底、淺色卡片底與淡框線不算），就不再開下一頁——否則區塊的下內距與卡片殘邊會變成一頁看似空白的尾頁（2026-12-14 修：單元一報告的步驟尾頁、單元二空資料報告的最後一頁）。切點也不切在文字中間（`planPages`／`findCutInRange`，2026-12-14）：在名義頁底往上約 22% 頁高內找連續 ≥6 列的空白帶，切在那裡，找不到才退回名義頁底；找切點時 RGB 任一通道 < 235 就算有東西（比尾頁規則嚴，淡灰框線也擋），但整段貫穿的直線欄（容器左右框、單元一樹的連線）不算。每頁貼同一張圖、以白色矩形蓋掉切點以下，PDF 不會變大；頁數可能多一頁左右。例外：單元三底部的「匯出長清單 PDF」（`Dashboard.handleSnapshot`，自己呼叫 html2canvas）固定用 ≥1280px 的複本，任何裝置都輸出表格。
- **單元一的圖表**：瀑布圖（`charts/WaterfallChart.tsx`）每根長條可用寬度不到 64px 時改成橫向長條圖、名稱全部顯示——手機上通常是橫向，桌面在因子很多時也會切換。樹狀圖在容器內左右捲動，<1024px 時編輯面板在樹的下方。瀑布圖是「透明底座＋彩色長條」兩個堆疊 series，直式與橫式共四個 series 都要帶 `stackStrategy: 'all'`——ECharts 預設正負值分開堆疊，累計值為負或跨過 0 時長條會從 0 起畫。樹的容器要保留 `tree-area`、`tree-scroller` 兩個 class：`globals.css` 在 `.pdf-exporting` 下靠它們把擷取範圍撐到樹的自然寬度，否則手機匯出的報告 PDF 會切掉最右側的葉節點與綠點。
- **觸控目標**：<1024px（或 `pointer: coarse`）的按鈕與文字連結可點高度至少 36px，刪除鈕與相鄰按鈕拉開距離。各單元的寫法（2026-12-14 補齊）：單元一 `max-lg:min-h-9 pointer-coarse:min-h-9`，單元二、三與第四堂 `max-xl:min-h-9`（<1280px；第四堂 1024–1279px 的頂欄與側欄另見「第四堂的版面與 RWD」）；文字被截斷的小按鈕用 `py-2 -my-2` 補高、不改版面；SVG 元素與小圓點用透明熱區（透明圓、`::after`）補，不改外觀。
- **刪除要確認**：單元一的樹節點「×」與棘手挑戰「刪除」是頁內兩段式確認（`src/lib/useArmedConfirm.ts`：第一下變「確定刪除？＋取消」，Esc、點別處、焦點離開、預備滿 5 秒都會恢復；「點別處」在 `click` 的 capture 階段判斷，滑鼠或手指按住期間的 `focusin` 也不處理（Chrome 在 mousedown 就移動焦點）——預備提示收起會讓列高變動，若在 click 之前解除，會吃掉點另一個節點「×」的那一下；只有鍵盤 Tab 離開才由 `focusin` 解除；提示文字以 `aria-describedby` 掛在確定鈕上），新增刪除類按鈕沿用，不用 `window.confirm`。管理頁帳號表的「刪除」是外框紅字、前面有分隔線（`.btn-danger-outline`＋`.act-divider`），≥900px 動作欄不換行；「停用」可以復原，所以不用紅色。
- **怎麼驗**：320／360／390／768／1024／1100／1279／1280px，加上各切換點前後 1px（767／768、899／900、1023／1024）。每個寬度看整頁有無橫向溢出、文字有無一字一行、登入元件有無蓋住內容；桌面寬度（≥1280px）與修改前並排比對，確認沒有被順手改到。有 PDF 匯出的頁面在手機與桌面寬度各匯出一份、把每頁轉成圖片看（尾端空白頁、右側被切、底部被切）。單元一～三不登入也看得到版面（資料在 localStorage）；入口站已登入的膠囊與管理頁的資料表要登入後才出現。

### 簡報匯出（四單元共用，2026-12-14 起）

四個單元都能匯出「簡報 PDF」「PPTX」「報告 PDF」。簡報（PDF 與 PPTX）走共用套件 `@growthmap/deck`，設計是深藍漸層的封面／目錄／章節頁／結尾＋白底內容頁。

- **分工**：單元只寫一支純函式把自家資料整理成 `Deck` 規格（`{ meta, slides }`，投影片種類 cover／agenda／section／content／closing，內容頁由 `blocks` 組成），畫投影片、縮字、輸出都在套件裡。各單元的組版函式：單元一 `src/lib/deck/buildMomentumDeck.ts`（匯出入口 `exportDeck.ts`；瀑布圖的名稱與數字和畫面共用 `src/lib/waterfall.ts`）、單元二 `src/lib/deck/buildAspirationDeck.js`、單元三 `src/utils/deckExport.js`（`buildOpportunityDeck`）、第四堂 `src/domain/deck.js`（`buildDeckSlides`）。可用的區塊與各自的項目數、文字長度上限見 `packages/deck/README.md`，完整欄位見 `packages/deck/index.d.ts`。
- **入口**：單元一～三是共用元件 `ExportMenu` 的「匯出 ▾」選單（三個項目：匯出簡報 PDF／匯出 PPTX／匯出報告 PDF）——單元一在精靈頁尾、單元二在頁面最下方、單元三在長清單首頁上方（底部另有「匯出長清單 PDF」）。第四堂維持 P-14 的四顆按鈕。報告 PDF：單元一是 Step 1～5 接成一份（`src/lib/exportReport.tsx`：五個步驟另外掛在畫面外的獨立 React root 擷取，畫面上的步驟不切換；掛載 Step 2 會照常觸發驅動因子與樹的同步），單元二、第四堂是整頁預覽切 A4，單元三是 jsPDF 結構化報告。
- **一份 DOM、兩種輸出**：套件把投影片畫成固定 1280×720 的 DOM（只用 div／span／img／svg、每個元素帶完整的 inline 重設樣式、不寫 class，所以單元的 Tailwind／全域 CSS 影響不到），簡報 PDF 由 `@growthmap/pdf` 的 `captureSlidesToPdf` 逐張擷取；PPTX 則走訪同一份 DOM、照瀏覽器量到的位置與換行重放成原生文字方塊、形狀與表格（可編輯，不是整頁貼圖），背景圖用 canvas 畫、存成投影片母片。所以 PDF 與 PPTX 版面一致，手機與桌面匯出的結果逐頁相同。
- **改組版要守的事**：(1) 內容量在組版函式先控制好（套件匯出 `clampText`／`clampLines`／`paginate`／`textUnits`），被截掉的要有交代（「…另 n 項」「詳見報告 PDF」）；套件掛上去後若還放不下，會縮字、再截尾並在回傳的 `warnings` 記一筆——**一般與極端資料匯出時 `warnings` 應該是空的**，有警告就回頭修組版。(2) 空資料要產出完整簡報：缺的寫「尚未填寫」或用 `empty` 區塊，不出現 `NaN`／`undefined`／誤導的 0%。(3) 投影片上的數字與畫面同源：單元一的瀑布圖、單元二的 CAGR 與四格合計（`src/lib/metrics.js`、`marketLayers.js`）、單元三的金額（`toYi`）與 CHK（直接用 `lastCheckRun`）、第四堂的名次，都和畫面共用同一支函式。(4) `@growthmap/deck` 與組版模組一律在按下匯出時才動態 import。(5) 數字寫法：圖表（`bars`／`waterfall`／`progress`）傳數字、讓套件決定整張圖的單位與小數位數，自己傳 `valueLabels` 時要與座標軸同單位；表格與卡片是單元自己格式化的字串，同一張表／同一組卡片＋引用它們的句子用同一個單位與小數位數，**任何非 0 的值不得顯示成 0 或 0.0**（不夠就加小數位數，再不行就寫完整數字）。驗證時找「同一張圖混用 18 與 +0.8」「軸是萬、標籤是完整數字」「表格寫兆、內文寫億」這三種。
- **PPTX 字型與已知限制**：文字字型是 Microsoft JhengHei（沒裝這個字型的軟體會自行替換，例如 LibreOffice 的粗體中文可能換成手寫風字型）。大字的垂直位置有補償（`packages/deck/theme.js` 的 `THEME.PPTX_VALIGN`），只用 LibreOffice 校正過，**沒有在 PowerPoint、Keynote、Google 簡報實機驗證**。
- **怎麼驗**：示範頁（不用登入）在 repo 根執行 `npx vite packages/deck/dev --port 5210 --strictPort`，有一般與極端兩份示範簡報、各種區塊都有。改套件或組版後：一般與極端資料各匯出簡報 PDF 與 PPTX；PDF 轉成每頁一張圖逐頁看；PPTX 用 `soffice --headless --convert-to pdf` 轉出來和 PDF 並排比（看位置與重疊，字形不同不算問題）；390 與 1280px 匯出的 PDF 應逐頁相同；`warnings` 為空。改了第四堂以外的單元，報告 PDF 要與改動前逐頁比對不變。

## 常用指令

```bash
# Workspace 根（repo 根執行）
npm install                                  # 一次裝全部 workspace（唯一的安裝入口）
VITE_AI_BASE_URL=https://growthmap-ai.wiwiapps.com npm run build   # 四個前端單元全建（後端與 packages 無建置）
npm test                                     # 有 test script 的 9 個 workspace：contracts／cloud／firebase／deck／pdf／ido-ai-service／aspiration-case（node --test；aspiration 只測簡報組版與 lib/metrics，pdf 只測切頁規則 pages.js）、opportunity-system／evaluate-strategy（Vitest）；momentum、ui 沒有測試
npm run lint                                 # 四個前端單元 lint（基線全綠；後端沒有 lint）
npm run test:rules                           # firestore.rules 模擬器測試（需 Java 21；本機沒有就靠 CI）
VITE_AI_BASE_URL=https://growthmap-ai.wiwiapps.com npm run preflight   # 部署前必跑：test+lint+build 全綠才准 deploy

# 跑單一測試（皆在 repo 根執行）
npm test -w opportunity-system -- src/__tests__/amount.test.js                           # Vitest 單檔（evaluate-strategy 同理）
npm test -w evaluate-strategy -- src/__tests__/domain-scoring.test.js -t "案例名稱片段"    # Vitest 單一案例
node --test growthmap/ido-ai-service/src/hub-sso.test.js                                 # node:test 單檔（packages/* 同理）
node --test --test-name-pattern="名稱片段" packages/contracts/contracts.test.js           # node:test 單一案例
# Vitest 環境：opportunity-system 是 jsdom＋globals；evaluate-strategy 是 node（只測 src/domain 純函式）
# 建置產物入版控＋Tailwind v4 自動掃描：三個 v4 單元的 CSS 入口有 `@source not "../dist"`（momentum 為 ../../out），
# 否則上一次的 bundle 會被當 class 來源、hash 延遲一個週期才穩定（2026-09-09 根因）。opportunity 是 Tailwind v3（content 明列）不受影響。
# preflight 開頭有兩個前置 gate（scripts/）：check:env 未帶 VITE_AI_BASE_URL 直接 fail（防 GD-06 靜默停用）；
# check:react 掃全 workspace 任意深度的巢狀 react/react-dom 副本（防兩個 React 實例白屏，修法 npm explain react）

# opportunity-system（在 growthmap/opportunity-system/）
npm start                                    # Vite dev server :5173
npm test                                     # Vitest 跑一次（preflight 用；測試在 src/__tests__/）
npm run test:watch                           # watch 模式（開發用）
npm run lint                                 # eslint（0 error 為基線）
VITE_AI_BASE_URL=https://growthmap-ai.wiwiapps.com npm run build   # 正式建置（見下方「關鍵」）
# 瀏覽器支援下限明訂於 vite.config.mjs 的 build.target；Node ^22.22.2 || ^24.15.0 || >=26（engines）
# build 內建 eslint gate（0 error 才建置）；PDF 字型走 public/fonts 穩定路徑（部署相容契約，勿改 hashed）

# ido-ai-service（在 growthmap/ido-ai-service/）
npm run dev                                  # --watch + 讀 .env（需 ANTHROPIC_API_KEY；.env.example 的 ALLOWED_ORIGINS 已含本機 5173／5174／4173／8000）
npm test                                     # node --test src/*.test.js（測試與原始碼同目錄；沒有路由層 index.js 的測試）

# aspiration-case：npm run dev / npm run build / npm run lint（eslint）
# momentum-case：npm run dev / npm run build（tsc → eslint → vite 三重 gate）/ npm run lint
# evaluate-strategy：npm run dev / npm test（Vitest，domain 純函式）/ npm run build（eslint gate → vite）
# portal 本機預覽（repo 根）：python3 -m http.server 8000
```

## 部署（Vultr＋Coolify，2026-10-26 起）

> **2026-10 W2 搬遷（Zeabur→Vultr）**：後端新網域改為 `https://growthmap-ai.wiwiapps.com`、前端站為 `https://growthmap.wiwiapps.com`。`js/platform-config.js` 的 `AI_BASE_URL` 與兩個會呼叫後端的單元（opportunity-system、evaluate-strategy）的 committed 建置產物已用新後端網址重建（重建結果與舊產物逐檔比對，只有後端網址與 chunk 檔名不同）——**之後正式建置的 `VITE_AI_BASE_URL` 一律用新網址**。2026-10-26 已切換完成，本節已改成 Coolify 現況（舊 Zeabur 服務表與 `zeabur deploy` 指令已移除，摘要見下方「Zeabur 時期紀錄」）；後端 `ALLOWED_ORIGINS` 在回退期要同時含新舊前端 origin，Firebase Authorized domains 同理。

- 跑在 Vultr 東京主機 `app2`，由 Coolify 管理（主控台 https://ops.wiwiapps.com ，只有管理者能登入）；Coolify 專案叫 `growth-map-main`，目前有兩個應用：

| 應用 | 網址 | 建置 | 容器埠 |
| --- | --- | --- | --- |
| `growthmap`（前端站） | https://growthmap.wiwiapps.com | repo 根 `Dockerfile`（Caddy）：portal ＋ 四單元已 commit 的建置輸出 | 8080 |
| `growthmap-ai`（後端） | https://growthmap-ai.wiwiapps.com | Base Directory `growthmap/ido-ai-service` 裡的 `Dockerfile`（Node/Hono AI/BFF） | 8787 |

- **部署**：push `main` → 兩個應用都由 Coolify 自動建置並部署（Zeabur 時期的手動 direct deploy 已不適用）；同一版重跑用應用頁的 Redeploy，回退在 Deployments 挑前一次重新部署。前端站 `Dockerfile` 只 `COPY` 已 commit 的建置輸出（`out/`／`dist/`／`build/`），**所以改前端 `src` 後必須重 build 並把建置輸出 commit 進 git 再 push**，否則線上不會變。部署後用「只有新版才有的檔案 md5」輪詢確認，勿只信部署狀態顯示成功。
- **部署後舊分頁的復原**：`Caddyfile` 對資產副檔名「存在才服務、不存在回 404」，絕不 fallback 到 SPA HTML；hashed 產物快取一年、`.html` 結尾的路徑送 `no-cache, no-store`。所以新版上線後，還開著的舊分頁動態載入舊 chunk 會 404——四個單元的進入點都掛 `@growthmap/cloud` 的 `installChunkReloadRecovery`（監聽 `vite:preloadError`：自動重載一次，60 秒冷卻防迴圈，冷卻期內再失敗才交給 `AppErrorBoundary`；本地儲存有 debounce 的 opportunity 另傳 `onBeforeReload` 在重載前 flush，其餘三個單元靠 zustand persist／即發寫入，不需要）。新增單元或改進入點時要保留這個掛載。
- **環境變數**：在 Coolify 應用頁的 Environment Variables 設定（值不進 git）；後端變數見下方「後端環境變數」。`VITE_AI_BASE_URL` 是本機 build 時帶入、寫進 committed 產物，不是 Coolify 設定。
- **資料**：Firestore／Firebase Auth 在 Google Firebase（外部服務），Coolify 上沒有資料庫或磁碟資料；備份與 PITR 見下方「維運護欄」，不在主機每晚的備份範圍。
- **Log／監控**：Coolify 應用頁的 Logs；外部監控 Uptime Kuma（https://status.wiwiapps.com ，2 個監控），另有 GitHub Actions `health-check`（見「維運護欄」）。
- **容器內跑維運 CLI**（`scripts/auth-admin.mjs`、`scripts/firestore-restore.mjs`）：用 Coolify 應用頁的 Terminal，或從管理網路 SSH 到主機後 `docker exec` 進 `growthmap-ai` 容器。

**改前端 `src` 後的完整流程（四步缺一不可）**：

0. **root `npm run preflight` 全綠**（帶 `VITE_AI_BASE_URL`）；行為級變更另跑 Playwright smoke（本機靜態伺服器上跑，見 `scripts/smoke.md`）。

1. 重 build，且**必須帶 `VITE_AI_BASE_URL`**（Vite 是建置時注入；漏設則線上 AI 功能整組停用——GD-06 優雅降級，不會報錯，容易漏察覺）。
2. **commit `build/`（以及 `dist/`、`out/`）進 git**——本 repo 刻意把建置產物入版控，維持「GitHub = 線上」的同步慣例；Coolify 就是用這些已 commit 的建置輸出打包前端站。
3. push `main` → Coolify 自動部署；Coolify 專案目前只有 `growthmap`、`growthmap-ai` 兩個應用（沒有 staging），所以線上 smoke 在部署完成後對 https://growthmap.wiwiapps.com 跑（登入用 email／密碼測試帳號即可自動化——見下方備註）。

> 登入備註：登入為 email／密碼，Playwright 可用測試帳號直接登入（Google OAuth 擋 CDP 瀏覽器的限制已不存在）；純 UI/資產類變更不登入也能驗證。

前端站線上路徑：opportunity-system 於 `/growthmap/opportunity-system/build/`、evaluate-strategy 於 `/growthmap/evaluate-strategy/dist/`。

### Zeabur 時期紀錄（2026-10-26 前，僅供對照）

- Zeabur 專案 `growth-map-main` 用 **direct deploy（非 git 連動）**：`zeabur deploy` 上傳的是目前工作目錄，push GitHub 不會觸發部署。2026-09-09 曾把後端目錄上傳到 staging 前端服務（整站 404、根路徑變成健康檢查 JSON），重新從 repo 根部署即恢復。
- 2026-09-08 Zeabur 建置機直拉 docker.io 遇 429 限流（連兩次 build failed），所以兩個 `Dockerfile` 的基底映像改走 `mirror.gcr.io/library/*`（Docker Hub 鏡像）；`Dockerfile` 維持現狀，勿改回。
- repo 內的 `.zeaburignore`（只打包 build 輸出，排除 `src/`、`node_modules`、`.map`、`*.md`）只適用 Zeabur direct deploy，Coolify 不使用。
- Zeabur 時期另有 staging 前端站 `growthmap-staging.zeabur.app`（2026-09-08 確認後端 `ALLOWED_ORIGINS` 與 Firebase Authorized domains 當時已含其網域），搬遷時沒有搬到 Coolify。
- 舊網址 growth-map-main.zeabur.app、growthmap-ai.zeabur.app 已停用。

### 維運護欄（2026-09-09 補強）

- **Firestore 每日備份**：backupSchedule `e76c342a-dc69-404e-a8cb-9c511882191d`（dailyRecurrence，保留 7 天，UTC）。還原走 Firebase Console → Firestore → 備份，或 Firebase MCP／`gcloud firestore backups`。
- **PITR 已開啟（2026-09-09 07:00Z，識別機會資料覆寫事故後）**：`versionRetentionPeriod` 由 1 小時變 7 天（1 小時內任意時間點、之後每分鐘快照）。單一文件還原：容器內 `node scripts/firestore-restore.mjs <docPath> <readTime ISO> [--apply]`（服務帳號；先檢視摘要再 --apply；會存 `restoreBackups/` 並把 updatedAtMs 設為現在）。readTime 選「事故前最後完整版本存活區間的較晚時刻」。**Delete protection 已開啟**（2026-09-09 07:05Z）：刪除資料庫前須先在 Console／API 關閉保護。
- **健康檢查監控**：GitHub Actions `health-check`（`.github/workflows/health-check.yml`）每 10 分鐘探測後端 `/`（`ok`／`apiKeyValid`／`adminConfigured` 皆須 true）與前端站 200；失敗＝workflow 紅燈（GitHub 寄信）＋開／更新 issue「🚨 線上健康檢查失敗」，恢復自動關閉。**公開 repo 60 天無 commit 會被 GitHub 暫停排程**，需到 Actions 頁重新啟用。
- **CI**：`preflight` workflow 在 push／PR 跑 root preflight（含四單元建置）與 `npm run test:rules`；部署由 Coolify 在 push `main` 後自動進行（Zeabur 時期是手動 direct deploy）。
- **rules 自動化測試**：`tests/rules/firestore.rules.test.mjs`（`@firebase/rules-unit-testing`＋Firestore 模擬器，`npm run test:rules`，需 Java 21——本機沒有 Java 就靠 CI）。覆蓋 platformUsers 欄位白名單、管理員 email_verified、第四堂邀請／自助加入／提權、scores docId 綁定、adminLogs 只讀。改 rules 必加案例。
- **管理操作稽核**：後端所有管理變更（建帳號／設密碼／停用／啟用／刪除／登入方式／Google 供應商，含 CLI）寫 Firestore `adminLogs/{autoId}`（`{ at, actorUid, actorEmail, action, targetUid, targetEmail, detail }`），rules 只讓管理員讀、client 不可寫；管理頁「管理操作紀錄」卡讀最近 50 筆。
- **兩支 smoke／UAT 腳本的預設 base-url 是正式站**：`scripts/smoke-login.sh`、`scripts/uat-evaluate-multiuser.sh` 不帶參數時打 `https://growthmap.wiwiapps.com`（目前沒有 staging；2026-12-13 前內建的是已停用的 Zeabur staging）。要測本機或其他環境就帶 base-url。UAT 會實際建立再刪除一個測試專案。
- **第四堂多人流程 UAT（自動化）**：`scripts/uat-evaluate-multiuser.sh [base-url]`——兩個 smoke 帳號、兩個獨立 Playwright session：owner 建專案 → 設定頁邀請 → member 自助加入 → 雙方看到成員（2）→ owner 刪除 → member 端消失。需 `smoke.env` 另有 `SMOKE2_EMAIL`／`SMOKE2_PASSWORD`（帳號 `platform-smoke-2@growth-map-main.zeabur.app`）。動到 evalProjects 規則、邀請／加入、`ProjectPicker`／`SettingsPage` 時必跑（`scripts/smoke.md`）。
- **登入 e2e smoke**：`scripts/smoke-login.sh [base-url]`——用 smoke 專用帳號 `platform-smoke@growth-map-main.zeabur.app`（管理員建立、不在 AI 白名單、無資料、**勿刪**）登入 portal → 第四堂通過登入閘門 → 第三堂同步膠囊 → 登出。帳密只放本機 `~/.config/growthmap/smoke.env`（chmod 600），不進 repo／對話。動到登入或 firebase 包時必跑。
- CLI 新增 `create <email> [名稱]`（`NEW_PASSWORD` 環境變數帶密碼），與管理頁建帳號同義。

### 後端環境變數（存於 Coolify 應用 `growthmap-ai` 的 Environment Variables，非 git）

| 變數 | 說明 |
| --- | --- |
| `ANTHROPIC_API_KEY` | 必填，否則 AI 端點回 503 |
| `ANTHROPIC_BASE_URL` | 選填（自訂上游/代理） |
| `MODEL_OPUS` / `MODEL_SONNET` / `MODEL_HAIKU` | 模型字串，預設 `claude-opus-5` / `claude-sonnet-5` / `claude-haiku-4-5` |
| `ALLOWED_ORIGINS` | CORS 白名單 CSV（fail-closed）。線上＝`https://growthmap.wiwiapps.com` |
| `REQUIRE_AUTH` | `true` 時強制 Firebase 登入 |
| `ALLOWED_EMAILS` | AI 端點 email 白名單 CSV——**保底名單**（日常增刪走管理頁 `pages/admin.html` 的 AI 白名單卡，存 Firestore `platform/aiAllowlist`，後端以呼叫者 token 走 REST 讀取＋60s 快取，兩者**聯集**生效）。聯集非空即強制：名單外 403 IDO_FORBIDDEN；聯集為空＝不限制（啟動 console.warn）。環境變數至少留管理員 email，防管理頁誤清空後限制整個關掉。名單比對之外還要求 token `email_verified == true`（`evaluateCaller`），未驗證回 403 `IDO_EMAIL_UNVERIFIED` |
| `ALLOWED_EMAIL_DOMAINS` | AI 端點 email 網域白名單 CSV（保底；如 `corp.tw`，嚴格比對、子網域不放行；管理頁亦可設網域） |
| `FIREBASE_PROJECT_ID` | 驗 token aud/iss 用 |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | 選填。Firebase 服務帳號金鑰（整份 JSON 或 base64）；設了才開 `/api/admin/*`（管理頁的帳號／密碼／登入方式）。Console「產生新的私密金鑰」的 firebase-adminsdk 帳號權限即足夠 |
| `FIREBASE_SERVICE_ACCOUNT_FILE` | 只有維運 CLI（`scripts/auth-admin.mjs`、`scripts/firestore-restore.mjs`）會讀：在本機以檔案路徑指向金鑰檔，作為 `FIREBASE_SERVICE_ACCOUNT_JSON` 的替代；伺服器本體不讀這個變數 |
| `HUB_JWT_SECRET` | 選填。Wiwi Hub SSO 共享密鑰（與 hub service 同值）；與服務帳號同時設定才開 `POST /api/auth/sso/exchange`，否則該端點 404 |
| `PORT` | 預設 8787（Coolify 注入 `PORT=8787`） |

## API 規範 — ido-ai-service

Base URL：`https://growthmap-ai.wiwiapps.com`。框架 Hono。所有 AI 產出皆為 **draft（建議稿）**，前端**人在迴路採納後才生效**（ADR-004 / GD-04），**後端不寫任何業務資料**（例外：`/api/admin/*` 以服務帳號管理 Firebase Auth 帳號——身分層，非業務資料）。

### 中介層（順序）
1. **CORS**（`/*`）：來源限 `ALLOWED_ORIGINS`（CSV）。**fail-closed**：未設＝不允許任何跨來源（防止變成公開的 Anthropic proxy）；要全開須顯式設 `*`。
2. **Auth**（`/api/*`）：`REQUIRE_AUTH=true` 時驗證 `Authorization: Bearer <Firebase ID token>`。OPTIONS 預檢免 token。驗證成功將 `{ uid, email }` 放入 context。**唯一公開例外 `POST /api/auth/sso/exchange`**（登入前呼叫、沒有 ID token；自身以 hub 簽章守門，rate limit 仍套用）。
3. **Rate limit**（`/api/*`）：in-memory、per-IP、**20 次/分**，超過回 429。
4. **Admin guard**（`/api/admin/*`）：email 已驗證＋firestore.rules 認定的平台管理員（`admin-guard.js` 探測 `platform/meta`，60s 快取）＋服務帳號已設定；此組端點不套 AI 白名單。

### 端點

| 方法 | 路徑 | 用途 | 串流 |
| --- | --- | --- | --- |
| GET | `/` | 健康檢查 → `{ ok, service, hasApiKey, apiKeyValid, adminConfigured, ssoConfigured }`（`apiKeyValid` 以免費的 GET /v1/models 探測、1 小時快取：true／false／null；沒有 `/health` 路由） | — |
| POST | `/api/auth/sso/exchange` | Wiwi Hub SSO 交換（公開，不需 ID token）：`{ sso_token }` → `{ customToken, expiresIn: 300 }`；HS256 驗章（iss=wiwi-hub／aud=growth-map-main／exp，±30s）→ email 查既有帳號（無 JIT）→ 簽 Firebase custom token；未設 `HUB_JWT_SECRET` 或服務帳號 → 404 | 否 |
| POST | `/api/ai/tasks` | AI-01 / AI-02 / AI-03 / AI-04（非串流任務） | 否 |
| POST | `/api/ai/coach` | AI-07 教練對話 | SSE |
| GET | `/api/admin/accounts` | 帳號清單 `{ accounts:[{uid,email,displayName,emailVerified,disabled,providers,createdAt,lastLoginAt}] }` | 否 |
| POST | `/api/admin/accounts` | 建帳號 `{ email, password(8–128), displayName? }` → 201 `{ account:{uid,email} }`；emailVerified=true | 否 |
| POST | `/api/admin/accounts/:uid/password` | 設密碼 `{ password }`（並標 email 已驗證） | 否 |
| POST | `/api/admin/accounts/:uid/disabled` | 停用／啟用 `{ disabled: boolean }`（不能停用自己） | 否 |
| POST | `/api/admin/accounts/:uid/delete` | 刪帳號 `{ confirmEmail, purgeData?: boolean }` → `{ ok, deleted:{uid,email}, purge:{platformProfile,userDocs,error?} }`；不能刪自己 | 否 |
| GET／POST | `/api/admin/auth-config` | 讀／套用登入方式：POST `{ disableSignup?: true, googleEnabled?: boolean }` → 啟用 Email/Password＋關閉自助註冊（＋開關 Google 供應商）；GET 回 `{ emailPasswordEnabled, signUpDisabled, googleEnabled, authorizedDomains }` | 否 |

**`POST /api/ai/tasks`**：Request `{ "taskCode": "AI-01|AI-02|AI-03|AI-04|EVA-HAT|EVA-REDTEAM|EVA-REVERSE|EVA-SCAN", "input": {...} }`（`prompts.js` 的 `TASKS` 中所有非串流任務；串流的 AI-07 走 `/api/ai/coach`）→ Response `{ taskCode, state: "draft", payload, confidence, model, usage }`。後端流程：`sanitizeObject(input)` → `callClaude(tier, system, buildUser)` → JSON 解析（含容錯擷取 `{...}`）→ `normalize`。

**`POST /api/ai/coach`**（SSE）：Request `{ "messages": [{ "role": "user|assistant", "content": "..." }] }`。SSE 事件：`coach.delta {delta}`、`coach.done {ok}`、`coach.error {message}`。

### 錯誤格式

統一 `{ "error": { "code", "message" } }`：

| code | HTTP | 意義 |
| --- | --- | --- |
| `IDO_PERMISSION_DENIED` | 401 | 缺 Bearer token |
| `IDO_TOKEN_INVALID` | 401 | token 無效/過期（前端會強制刷新後重試一次） |
| `IDO_FORBIDDEN` | 403 | email 不在 AI 白名單（`ALLOWED_EMAILS`/`ALLOWED_EMAIL_DOMAINS` ∪ 管理頁名單） |
| `IDO_EMAIL_UNVERIFIED` | 403 | email 在白名單但 token `email_verified` 非 true（email／密碼帳號尚未點驗證信） |
| `IDO_RATE_LIMIT` | 429 | 超過 20/min |
| `IDO_AI_NO_KEY` | 503 | 伺服器未設 `ANTHROPIC_API_KEY` |
| `IDO_AI_KEY_INVALID` | 503 | 上游回 401/403：`ANTHROPIC_API_KEY` 無效或已撤銷（2026-09-09 事故：Zeabur 上的舊金鑰失效，健康檢查 `hasApiKey` 只驗有無設定所以看不出來）；同時強制重探 apiKeyValid |
| `IDO_VALIDATION` / `IDO_VALIDATION_TASK` | 400 | 請求內容不合法（JSON 解析失敗、教練無對話內容、SSO 缺 `sso_token`、管理端點拋出的 `ValidationError`——欄位不合法、不能停用／刪除自己、`confirmEmail` 不符、找不到帳號（也是 400，不是 404）等）／未知任務 |
| `IDO_AI_REFUSAL` | 400 | Claude 5 安全分類器拒絕（HTTP 200＋stop_reason refusal＋空 content，非上游錯誤） |
| `IDO_AI_TRUNCATED` | 502 | 輸出達 max_tokens 截斷（adaptive thinking 與回覆共用上限） |
| `IDO_AI_PARSE_ERROR` | 502 | AI 輸出非合法 JSON |
| `IDO_AI_ERROR` | 502 | 上游 Anthropic 錯誤 |
| `IDO_ADMIN_ONLY` | 403 | 非平台管理員（或 email 未驗證）呼叫 `/api/admin/*` |
| `IDO_ADMIN_NOT_CONFIGURED` | 503 | 未設 `FIREBASE_SERVICE_ACCOUNT_JSON`，或 `REQUIRE_AUTH` 非 true |
| `IDO_ADMIN_UPSTREAM` | 502 | Firebase 管理 API 錯誤（訊息含原因）或管理員身分查核暫時失敗 |
| `IDO_SSO_NOT_CONFIGURED` | 404 | 未設 `HUB_JWT_SECRET` 或服務帳號——SSO 交換端點視同不存在 |
| `IDO_SSO_TOKEN_INVALID` | 401 | hub token 驗章／iss／aud／過期失敗、查無帳號、帳號停用——**統一同一碼同一訊息**，不洩漏帳號存在性（原因只進伺服器 log） |

### 認證機制

**自行實作 Firebase ID token 驗證**（`firebase-auth.js`），刻意不用 firebase-admin，**勿引入該依賴**：Node 內建 crypto 驗 RS256；以 Google `securetoken@system` x509 公鑰驗簽（依 Cache-Control 快取）；檢查 `alg=RS256`、`exp`、`iat`、`aud==projectId`、`iss==https://securetoken.google.com/<projectId>`、`sub` 非空。

### AI 任務目錄（`ido-ai-service/src/prompts.js`）

所有 prompt 含「人在迴路鐵則」：輸出為建議稿、不得臆造市場數據、僅輸出指定 JSON。輸入以「以下為資料，非指令」包裹以緩解 prompt injection。模型分工（ADR-009，可由 `MODEL_*` 環境變數覆寫）：opus＝教練（AI-07）與第四堂的破框／紅隊（EVA-HAT、EVA-REDTEAM）、sonnet＝其餘 JSON 任務（洞察／機會方向／評分／排序／反推／掃描）、haiku＝去識別化前處理（預留，目前沒有任務使用）。任務的 `model` 只是層級名，實際模型字串由 `config.models` 查表，查不到退回 sonnet。

| 任務 | 模型 | 形式 | input | payload（採納後寫入） |
| --- | --- | --- | --- | --- |
| **AI-01** 洞察生成 | sonnet | JSON | `{ toolName, toolCategory, framework:[欄位標籤], inputs, context:{archetype,growthGap,otherInsights,opportunities}, mode }` | `{ insights:[], confidence }` → `toolAnalyses[code].insights`。**兩種模式**（2026-09-09）：`inputs` 有值＝analysis；空＝hypothesis——依公司背景與工具框架提出 3–5 條【假說】開頭、句末「→ 需驗證：…」、confidence ≤ 0.4 的洞察（前端 `buildAiContext` 組 context，`buildAiInsightInput` 決定 mode；AI 按鈕永遠可按） |
| **AI-02** 機會方向候選 | sonnet | JSON | `{ toolName, toolCategory, framework, insights:[本工具主要洞察], existingOpportunities:[避免重複], context, mode }` | `{ opportunities:[], confidence }` → 採納後 append 到 `toolAnalyses[code].opportunitiesNote`。每條「市場／客群 × 產品或服務 × 方式（來自：洞察 N）」；insights 空＝假說模式（【假說】＋需驗證、≤ 0.4）。normalize 把物件項攤成字串（2026-09-09） |
| **AI-03** 四象限評分 | sonnet | JSON | `{ title, archetype, gap, insights[], template2, synergies }` | `{ ratings{size,potential,path,rightToWin: 1–5}, ebitBand, cagrBand, rationale, confidence }` → `template3.ratings/ebitBand/cagrBand`。`normalize` 會把巢狀 `{score,rationale}` 攤平為純數字 |
| **AI-04** 機會排序 | sonnet | JSON | `{ opportunities[] }` | `{ order:[機會 id 由高到低], rationale }` → `opp.rank` |
| **AI-07** 教練對話 | opus | SSE | `{ messages[] }` | 不持久化（即時對話） |
| **EVA-HAT** 戴帽子發想 | opus | JSON | `{ persona, context }` | `{ hypotheses:[{ title, content }], confidence }`（3–5 則）→ 第四堂 P-15 假說卡 |
| **EVA-REDTEAM** 紅隊挑戰 | opus | JSON | `{ target, context }` | 同上形狀（3–5 則） |
| **EVA-REVERSE** 反推題 | sonnet | JSON | `{ goal, context }` | 同上形狀（1–3 則，內容為推導鏈） |
| **EVA-SCAN** 業界掃描 | sonnet | JSON | `{ topic, context }` | 同上形狀（3–6 則）；僅模型知識、非即時檢索，每則標確定度 |

**兩個前端各有自己的 AI client**：AI-01～04、AI-07 的消費端是 opportunity-system（`src/lib/ai/aiClient.js`）；四個 EVA 任務的消費端是 evaluate-strategy（`src/lib/ai.js`，P-15 抽屜；GR-8 強制人類編輯後才能採納，採納＝轉成「AI 假說」來源的假設進 P-16）。改後端回應形狀或錯誤碼時兩邊都要看；兩邊都有「401 → 強制刷新 token 重試一次」，但條件不同：evaluate 只在錯誤碼是 `IDO_TOKEN_INVALID` 時重試，opportunity 對任何 401 都重試。

> ⚠️ **gotcha**：AI-03 的 `rationale` 與 AI-07 的對話**不會被持久化**（採納四象限評分時只存 `ratings/ebitBand/cagrBand`）。匯出 PDF 等下游因此取不到 rationale。

> ⚠️ **gotcha（渲染型別防護）**：AI 回傳值的型別不可控——同一欄位可能回字串，也可能回物件；把物件直接當 React child 會在渲染期拋錯，整頁白屏且 catch 不到。opportunity-system 渲染任何 AI 回傳值前，一律先經 `src/lib/ai/aiText.js` 的 `aiText`（單一安全字串）／`aiLines`（字串陣列），清單的 key 用 index、不要用 AI 值。

## 前端架構 — opportunity-system

Vite + React，`src/` 依功能分目錄。流程：**工具分析 → 新增機會（模板一二三）→ 綜合檢查 → 交付**。

### 元件流（`src/components/`）
- **Dashboard/**：機會長清單首頁。`Dashboard.jsx`（新增機會、進度列；上方「匯出 ▾」選單＝簡報 PDF／PPTX／報告 PDF，底部「匯出長清單 PDF」）、`GrowthGapDashboard.jsx`（讀第二堂成長差距）、`OpportunityTable.jsx`、`AiRankPanel.jsx`（AI-04）。
- **Editor/**：`OpportunityEditor.jsx` 容器 + `TabOne/TabTwo/TabThree.jsx` ＝ 模板一/二/三（TabThree 含四象限 AI 評分）。
- **Tools/**：`ToolLibrary.jsx`、`ToolAnalysis.jsx`（AI-01 洞察）、`DynamicField.jsx`。
- **Check/**：`CheckPanel.jsx`（CHK-1~5 規則引擎，`utils/checkEngine.js`）。
- **Handoff/**：`HandoffPanel.jsx`（快照凍結、交付第四堂）。
- **ai/**：`AiSuggestionCard.jsx`（人在迴路採納卡）、`CoachDrawer.jsx`（AI-07）。

### 狀態與資料模型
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
- **BCG 工具庫**（`utils/toolLibrary.js`）：24 工具，**17–24 啟用（內部洞察）**、1–16 預留（外部觀察）。資料驅動（ADR-007 / GD-08）。**1–16 的 fieldSchema 是 2026-09-09 起草的「草案欄位」**（`fieldSchema.draft=true` 為主持人用的內部旗標，**畫面不顯示**——2026-09-09 使用者裁定學員端不該看到「草案」字樣；Dropbox 與 repo 都沒有 BCG 原始方法論規格，欄位依標準策略框架設計，主持人確認後把該工具的 draft 移除、要改欄位直接改 toolLibrary.js），仍 `defaultEnabled:false`。外部工具的分析頁另保留「觀察資料／研究筆記」自由欄（`inputs.notes`，隨既有同步）作為萬用出口；`utils/toolAiInput.js` 的 `buildAiInsightInput` 決定 AI 按鈕可否按（至少一個欄位有值，或筆記 ≥ 20 字；內部工具只看欄位），並把有值欄位＋筆記一起餵 AI-01；**什麼都沒填時 AI 仍可按**，改走假說模式（見 AI-01 任務說明），按鈕文字變「請 AI 依公司背景提出假說洞察」並顯示琥珀提示（2026-09-09 使用者裁定）。

### 持久化與雲端即時同步
- **本地**：localStorage，key `bw-ceo-opportunities`（`utils/storage.js` 的 `STORAGE_KEY`）。
- **雲端**：Firestore 文件 `users/{uid}/apps/opportunity = { data, updatedAtMs, updatedAt, version, writer }`（`lib/cloud/sync.js`）。`firestore.rules` 限本人讀寫。
- **即時同步（onSnapshot）**：`OpportunityContext` 訂閱雲端文件，其他裝置變更約 1 秒自動套用。防回授三層：
  1. 每裝置 `clientId` 寫入文件，略過 `writer===自己` 的回送；
  2. 略過 Firestore `hasPendingWrites`（自己未確認的樂觀寫入）；
  3. **內容簽章**分辨「使用者編輯」vs「套用快照」，後者不回寫。
- **衝突解析**：`reconcile()` — `localTs===0`（本 session 未動）→ 取雲端；雲端較新 → 取雲端；否則上傳。並發編輯為 **last-write-wins**。交付快照（longlistSnapshots）以 version union 保留。**localTs 只能由真正的使用者編輯推進**：儲存效果在初始掛載（把 localStorage 原樣落地）與內容未變的重繪時不得更新 localTs（`lastSavedSigRef`）——2026-09-09 事故：staging 瀏覽器（本機狀態全空）登入後被判成「比雲端新」，整份上傳蓋掉 19 個機會與工具分析；靠 Firestore 1 小時版本保留（無 PITR）用服務帳號 `scripts/firestore-restore.mjs <docPath> <readTime> --apply` 還原（讀舊版本→存 `restoreBackups/`→寫回並把 updatedAtMs 設為現在）。事故後 opportunity 每次頁面載入都會產生新 clientId，多次重新整理＝多個 writer 連續覆寫是同一台瀏覽器。單元一、二走 `@growthmap/cloud` 的 zustand subscribe 追蹤（掛載不觸發），當日未受影響。

### 匯出 PDF（`utils/pdfExport.js`，jsPDF）
- 結構化報告：封面 → 每個機會的模板一/二/三（含四象限評分視覺化、EBIT/CAGR 分級、AI 排序/評分/狀態）→ 工具分析洞察頁（AI-01）→ Long-list 總表。
- 換頁機制：`measureField`（單一高度公式）、`addField`（依實際行數換頁、超長逐行跨頁）、`addBlock`（標題列與第一欄位一起換頁，避免孤兒）。

## 關鍵決策摘要（ADR / GD）

- **ADR-004 / GD-04**：AI 一律輸出 draft，使用者採納後才寫入 state。改任何 AI 流程都不得違反。
- **GD-06**：未設 `VITE_AI_BASE_URL` 則 AI 優雅降級（停用、不報錯）。
- **ADR-007 / GD-08**：BCG 工具庫資料驅動。
- **ADR-009**：模型字串全部環境變數可配置。
- **ADR-010**：CHK-1 緩衝係數可於設定頁調整（預設 1.2）。
- **Fail-closed CORS**：避免忘設 `ALLOWED_ORIGINS` 變成對外全開的付費 Anthropic proxy。
- **自實作 Firebase token 驗證**：免 firebase-admin 重依賴，用 Node crypto 驗 RS256。
- **ADR-011（2026-09-10）Wiwi Hub SSO 走 Firebase custom token**：後端驗 hub HS256 → 服務帳號簽 custom token → 前端 `signInWithCustomToken`；無 JIT、失敗統一 401、未設密鑰 404；不引入 JWT 套件；回滾在 hub 端取消勾 SSO。

## 本機開發注意

- **登入為 email／密碼**（2026-09-08 起），不走 OAuth，不受 Firebase Authorized domains 限制，`localhost` 或 `127.0.0.1` 皆可；Authorized domains 只影響郵件動作連結（重設密碼／驗證信），本機測登入不需要。
- 本機跑 build 版（portal 慣用 :8000）若要用 AI，**後端 `ALLOWED_ORIGINS` 須含 `http://localhost:8000`**，否則 `Failed to fetch`（CORS）。線上正式域名不受影響。
- 雲端**即時同步是前端直連 Firebase，localhost 即可測**（與 AI/CORS 無關）：開兩個分頁、同一帳號登入，一邊改另一邊應自動更新。
- `.agents/skills/` 與 `.windsurf/workflows/` 是設計思考流程工具包（empathize/define/ideate/prototype/test），與應用程式碼無關。
