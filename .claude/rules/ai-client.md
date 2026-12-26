---
paths:
  - "growthmap/opportunity-system/src/lib/ai/**"
  - "growthmap/evaluate-strategy/src/lib/ai.js"
  - "js/{platform-admin,sso-callback,platform-config}.js"
---

# 前端呼叫後端的程式

- **先讀 `growthmap/ido-ai-service/CLAUDE.md`**：端點、`IDO_*` 錯誤碼、認證與環境變數都在那裡，不會因為讀到前端檔案而自動載入。
- **改後端的回應形狀或錯誤碼時，兩個前端的 AI client 都要看**：`growthmap/opportunity-system/src/lib/ai/aiClient.js`、`growthmap/evaluate-strategy/src/lib/ai.js`。
- **換網域時**：靜態頁的後端網址寫死在 `js/platform-config.js`，建置型單元用建置時的 `VITE_AI_BASE_URL`（要重建）。`.github/workflows/` 與 `scripts/` 也寫死了正式網址，用 `git grep -F wiwiapps.com` 找齊再一起改。
