# Cloud Sync Setup（Firebase Auth + Firestore）

> **現況（2026-12-13 更新）**：這份是 Firebase 專案 `growth-map-main` 的一次性建置紀錄，設定早已完成、線上運作中。
> 留著是為了哪天要從零重建 Firebase 專案時有步驟可循；日常維運不看這份：rules 部署見 repo 根 `CLAUDE.md` 的「部署」；帳號、登入方式、備份與還原在 skill `growthmap-ops`（維運者本機，不在這個 repo）。
> 原文寫於 Google 登入時期。**登入已於 2026-09-08 改為 email／密碼，Google 供應商於 2026-09-09 關閉**，以下步驟已照現況改寫。

## 1. 建立 Firebase Project

1. 前往 <https://console.firebase.google.com>
2. 「Add project」→ 名稱 `growth-map-main`（現行專案 ID）
3. 可關閉 Google Analytics（此 app 用不到）

## 2. 啟用 Email/Password 登入

1. 左側選單 → Build → **Authentication** → Get started
2. Sign-in method 分頁 → Email/Password → Enable → Save
3. 平台不開放自助註冊，帳號一律由管理員建立：後端的服務帳號金鑰設好後，在後端容器內跑
   `node scripts/auth-admin.mjs configure`（啟用 Email/Password＋關閉自助註冊）。完整流程見 skill `growthmap-ops` 的「首次啟用登入」。

## 3. 建立 Firestore

1. 左側選單 → Build → **Firestore Database** → Create database
2. Location：**asia-east1（Taiwan）** 或 **asia-northeast1（Tokyo）**（就近即可）
3. Mode：**Start in production mode**（rules 先封死，下一步再部署正確版）

## 4. 部署 Security Rules

rules 的唯一正本是 repo 根的 `firestore.rules`（含平台管理員、帳號目錄、第四堂多人協作等規則），用指令部署：

```bash
npx firebase-tools deploy --only firestore:rules
```

**不要手貼片段到 Console。** 這份文件的舊版在這裡附了一段只涵蓋 `users/{uid}` 的範例，把它貼上去會蓋掉其餘規則。
改 rules 前先跑 `npm run test:rules`（需 Java 21；本機沒有就靠 CI）。

## 5. 加入 Web App 並取得 config

1. Project Overview → ⚙ Settings → **General** 分頁
2. 底部「Your apps」→ 點「</>」加入 Web app
3. 暱稱隨便填（`growth-map-web`）→ 不勾 Firebase Hosting → Register
4. 畫面顯示的 `firebaseConfig` 形如：

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "growth-map-main.firebaseapp.com",
  projectId: "growth-map-main",
  storageBucket: "growth-map-main.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef..."
};
```

## 6. 加入 Authorized Domains

Authentication → Settings → Authorized domains → 新增正式網域 `growthmap.wiwiapps.com`
（2026-10-26 前在 Zeabur，網域是 `growth-map-main.zeabur.app`）。

email／密碼登入本身不受這份名單限制，名單只影響郵件動作連結（重設密碼信、驗證信）；本機測登入不需要加 `localhost`。

## 7. 把 config 寫進程式碼

`firebaseConfig` 有兩處，要一起改：

- 正本：`packages/firebase/index.js`（`@growthmap/firebase`，四個單元共用；各單元的 `src/lib/cloud/firebase-config.*` 只是 re-export）
- 複本：`js/firebase-config.js`（portal 層的無建置靜態頁用）

`packages/firebase/config-sync.test.js` 會驗兩處一致。改完依 `CLAUDE.md` 的「部署」段重建四個單元並 commit 建置產物。

## 什麼時候會「生效」？

- config 未填時：`isFirebaseConfigured` 為 `false`，單元的登入元件（AuthWidget）不顯示、cloud sync 不跑，資料只存在 localStorage。第四堂例外：登入是硬需求，沒有離線後援。
- config 填好後：使用者以管理員建立的 email／密碼帳號登入即啟用同步。同源共享 session，在入口站登入＝四個單元都已登入。
