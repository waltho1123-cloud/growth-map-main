// 簡報套件的示範頁（維護版型用）。不屬於任何單元的建置：單元只 import @growthmap/deck 的 index.js，不會碰到 dev/。
// 啟動（repo 根）：npm run dev -w @growthmap/deck，等同 npx vite packages/deck/dev --port 5210 --strictPort
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: here,
  server: { fs: { allow: [resolve(here, '../../..')] } },
  build: { outDir: resolve(here, 'dist'), emptyOutDir: true },
});
