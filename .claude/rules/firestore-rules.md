---
paths:
  - "firestore.rules"
  - "firebase.json"
  - "tests/rules/**"
  - "growthmap/opportunity-system/src/utils/{additiveFields,constants}.js"
---

# 改 firestore.rules

1. **先讀兩份檔**，它們不會因為讀到 `firestore.rules` 而自動載入：
   - `growthmap/evaluate-strategy/CLAUDE.md`：evalProjects 的授權邊界。
   - `growthmap/opportunity-system/CLAUDE.md` 的「附加欄位協定」：`opportunitySchemaOk()` 為什麼存在、怎麼提升版本。
2. **封鎖帳號要擋寫入**：`users/{uid}` 與 evalProjects 底下的每一條寫入規則都要帶 `!isBlocked()`，或用已經包含它的 `parentEditor()`／`parentFacil()`。
3. **必加測試案例**：加在 `tests/rules/firestore.rules.test.mjs`，用 `npm run test:rules` 跑（需 Java 21，本機沒有就靠 CI）。動到 evalProjects 時另跑 `scripts/uat-evaluate-multiuser.sh`。
4. **要另外部署**：`npx firebase-tools deploy --only firestore:rules`，不會跟著 push 上線。第四堂的功能靠 rules 授權，rules 沒上線就整個不能用。
5. **提高 `opportunitySchemaOk()` 的最低版本時，先部署前端、再部署 rules**；順序反了，線上的舊版前端會立刻存不進去。
6. 不經過 app 直接寫 `users/{uid}/apps/opportunity` 的工具，也要寫 `data.schemaVersion ≥ 3`，否則會被拒寫。
