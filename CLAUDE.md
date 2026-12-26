# 成長藍圖實作平台（Growth Blueprint Platform）

商周百億 CEO 工作坊的線上實作平台。四個前端單元是同一工作坊的第一～四堂，資料互相關聯。npm workspaces：只在 repo 根跑 `npm install`。

| 路徑 | 內容 | 建置輸出（要 commit） |
| --- | --- | --- |
| repo 根（`index.html`、`css/ js/ data/ pages/`） | 入口站與管理頁，純靜態 | 無建置 |
| `growthmap/momentum-case/` | 第一堂 動能（TypeScript） | `out/` |
| `growthmap/aspiration-case/` | 第二堂 願景 | `dist/` |
| `growthmap/opportunity-system/` | 第三堂 識別機會（Tailwind v3，其餘單元 v4） | `build/` |
| `growthmap/evaluate-strategy/` | 第四堂 評估策略（多人協作，資料模型與前三堂不同） | `dist/` |
| `growthmap/ido-ai-service/` | AI/BFF 後端（Hono），直接跑 `src/` | 無建置 |
| `packages/*` | 共用包：contracts、cloud、firebase、pdf、deck、ui | 無建置 |

- opportunity-system、evaluate-strategy、ido-ai-service 各有自己的 `CLAUDE.md`，讀到該目錄的檔案時才載入。
- 跨目錄的規則在 `.claude/rules/`，讀到對應檔案時自動載入；Codex 不會自動載入，改之前要自己先讀：`rwd.md`（入口站與前三堂的畫面）、`momentum.md`（第一堂的圖表與匯出）、`export.md`（簡報與報告匯出）、`auth-sso.md`（登入、管理頁、SSO）、`firestore-rules.md`（`firestore.rules`）、`ai-client.md`（前端呼叫後端）。
- 維運程序（重新部署、回退、Log、監控、帳號 CLI、備份還原、測試帳號）在 skill `growthmap-ops`，不寫進這個公開的 repo。

## 常用指令（都在 repo 根執行）

```bash
export VITE_AI_BASE_URL=https://growthmap-ai.wiwiapps.com   # 建置必帶；漏設時線上 AI 整組停用，而且不報錯（GD-06）
npm run preflight             # push 前必跑：環境檢查、測試、lint、四單元建置
npm run build                 # 只建四個前端單元
npm run lint                  # 四個前端單元；基線是 0 error
npm test                      # 9 個有測試的 workspace；momentum-case 與 packages/ui 沒有測試
npm run test:rules            # firestore.rules 模擬器測試，需 Java 21；本機沒有就靠 CI

npm test -w opportunity-system -- src/__tests__/amount.test.js                          # Vitest 單檔
npm test -w evaluate-strategy -- src/__tests__/domain-scoring.test.js -t "案例名稱片段"   # Vitest 單一案例
node --test growthmap/ido-ai-service/src/hub-sso.test.js                                # node:test 單檔（後端、packages、aspiration-case）
node --test --test-name-pattern="名稱片段" packages/contracts/contracts.test.js          # node:test 單一案例

scripts/smoke-login.sh              # 真帳號登入：動到登入或 packages/firebase 時必跑
scripts/uat-evaluate-multiuser.sh   # 第四堂多人流程：動到 evalProjects 規則、邀請／加入、ProjectPicker、SettingsPage 時必跑
python3 -m http.server 8000         # 本機看入口站與已建置的單元
```

- `-w` 吃套件名或路徑，不是目錄名：`-w aspiration-case`、`-w momentum-case` 會回 No workspaces found，寫路徑（`-w growthmap/momentum-case`）最不會錯。
- 兩支 `scripts/*.sh` 不帶網址就是打正式站；UAT 會實際建立再刪除一個測試專案。通過標準與其他 smoke 步驟在 `scripts/smoke.md`。
- 本機要用 AI，得自己起後端：線上後端的 CORS 只放行正式網域，已 commit 的建置產物在 localhost 會 `Failed to fetch`。在 `growthmap/ido-ai-service` 跑 `npm run dev`（要 `.env`），前端用開發伺服器並帶 `VITE_AI_BASE_URL=http://localhost:8787`。**不要拿這個網址去 build**：它會被寫進要 commit 的產物，preflight 也擋不住。

## 部署

- **合併或 push 到 `main` 就是上線**：Coolify 自動部署前端站 https://growthmap.wiwiapps.com 與後端 https://growthmap-ai.wiwiapps.com ，沒有 staging。main 沒有分支保護，CI 紅燈擋不住部署，所以 preflight 要在 push 前跑。
- **前端站只打包已 commit 的建置輸出**：改了單元的 `src` 或 `packages/*`，都要重建並一起 commit，否則線上不會變；merge 或 rebase 解完衝突也要重建。`VITE_AI_BASE_URL` 是建置時寫進產物的，不是 Coolify 設定。從這個資料夾開工的 Claude Code，推送分支後會自動檢查這兩件事並提醒，不會擋（`.claude/hooks/push-reminder.mjs`）。
- 建置可重現：沒改原始碼時，重建不會有 diff；有 diff 就是原始碼或相依套件真的變了。
- 行為級變更在 push 前要照 `scripts/smoke.md` 跑瀏覽器 smoke；動到進入點、chunk 結構、相依套件或同步邏輯時一定要跑。
- 部署後先用「只有新版才有的檔案」的 md5 輪詢確認新版已上線，不要只看部署狀態顯示成功；再對正式站跑線上 smoke（登入流程用 `scripts/smoke-login.sh`）。Runtime log 在 Coolify 應用頁的 Logs。
- 新增單元或改進入點時，保留 `@growthmap/cloud` 的 `installChunkReloadRecovery`：部署後舊分頁載入舊 chunk 會 404，靠它自動重載。
- 在 momentum-case、aspiration-case 目錄下新增 `.md`，要在該單元的 CSS 入口加 `@source not`：Tailwind v4 會掃描它，光是新增檔案就會讓建置輸出全部換 hash。
- `firestore.rules` 不會跟著 push 上線，改完要另外部署：`npx firebase-tools deploy --only firestore:rules`。
- 金鑰只存在 Coolify 的環境變數，不進 git，也不貼進對話；變數表在 `growthmap/ido-ai-service/CLAUDE.md`。

## 跨單元約定

- 第三堂讀第二堂、第四堂讀第三堂（交付快照缺 `targetSnapshot` 時也讀第二堂）。改任一單元寫入的欄位之前，先 grep 其他單元有沒有讀它；欄位在契約裡的話，`packages/contracts`、寫入端、讀取端要一起改。
- 改第三堂的交付快照（`utils/handoff.js`）或 `packages/contracts` 的 handoff 契約之前，先讀 `growthmap/evaluate-strategy/CLAUDE.md`。
- 同步 bug 一律改 `packages/cloud`，不改各單元的 `lib/cloud/sync`。第四堂例外：它不用這個包同步。
- 即時同步在 localhost 就能測：同一帳號開兩個分頁，一邊改，另一邊會自動更新。
- 第二堂的金額以「億」填寫，第三堂的 `estRevenue` 以「元」填寫；比對或並列前用 `toYi()` 換算。

## 不可違反的決策

- AI 只產出建議稿（draft），使用者採納後才生效；後端不寫業務資料，例外是 `/api/admin/*` 管理登入帳號（ADR-004／GD-04）。
- email 是使用者自己填的：凡以 email 授權，一律要求 `email_verified == true`（`firestore.rules` 的 `hasVerifiedEmail()`、後端的 `evaluateCaller`）。
- 帳號只由管理員建立：不開放自助註冊，學員端不提供「忘記密碼」，SSO 也不會自動建帳號。
- 不引入 firebase-admin、jose、jsonwebtoken：驗 token 與簽 token 都用 Node 內建 crypto，避免為此背上重依賴。
- 後端沒設 `ALLOWED_ORIGINS` 就拒絕所有跨網域請求：否則會變成任何人都能用、由我們付費的 Anthropic proxy。
