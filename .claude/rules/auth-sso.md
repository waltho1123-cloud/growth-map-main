---
paths:
  - "packages/firebase/**"
  - "js/*.js"
  - "pages/{admin,sso-callback}.html"
  - "growthmap/*/src/components/**/{AuthWidget,LoginGate}.*"
  - "growthmap/*/src/lib/cloud/{auth,firebase,firebase-config}.*"
  - "growthmap/ido-ai-service/src/{index,hub-sso,service-account,firebase-auth,allowlist,admin-*}.js"
  - "growthmap/ido-ai-service/scripts/auth-admin.mjs"
---

# 登入、帳號管理與 Wiwi Hub SSO

根檔「不可違反的決策」有三條和這裡直接相關：email 要驗證過才可信、帳號只由管理員建立、不引入 firebase-admin／jose／jsonwebtoken。

- **登入文案有兩份，要一起改**：正本在 `packages/firebase/index.js`（`describeAuthError`、`useEmailLogin`、`useEmailVerification`），無建置的靜態頁用等價複本 `js/auth-ui.js`。
- **改 `js/` 可能讓 `packages/firebase` 的測試變紅**：`config-sync.test.js` 會讀 `js/` 的 Firebase 設定與 CDN 版本。新增會從 CDN 載入 firebase 的 JS 時，要加進那個測試的名單。
- **AuthWidget／LoginGate 刻意留在各單元**：樣式與版位由各單元決定，只有邏輯共用，不要抽成共用元件。
- **管理員身分的正本是 `firestore.rules`**：root 管理員寫死在 rules，增補名單在 `platform/meta`。入口站與後端都用「能不能讀 `platform/meta`」判定，不另存一份名單。
- **未驗證 email 的帳號仍可登入**，也能用前三堂和自己建立的第四堂專案；擋下的只有以 email 授權的功能（平台管理、AI 白名單、第四堂的邀請與自助加入）。
- **SSO 只是多一個登入入口，不改變帳號政策**：hub 有帳號、本平台沒有的人會被拒絕，不自動建帳號；hub 的角色不帶入；`emailVerified` 不因 SSO 改變。
- **改完必跑**：`scripts/smoke-login.sh`，以及 `scripts/smoke.md` 的「登入表單 smoke」。

首次啟用、關閉 SSO、帳號維運的步驟在 skill `growthmap-ops`。
