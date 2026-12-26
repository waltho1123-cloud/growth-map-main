// Claude Code 的 hook：Bash 指令推送分支之後，檢查兩件不會報錯的事，只提醒、不擋。
//   1. 改了會進建置的檔案，之後卻沒有 commit 重建的建置輸出 → 合併到 main 後線上不會變。
//   2. 建置輸出裡找不到正式後端網址（漏帶或帶錯 VITE_AI_BASE_URL）→ 線上 AI 停用或連錯。preflight 只檢查變數有沒有設。
// 在推送「後」檢查，是因為 commit 和 push 常寫在同一條指令，執行前只看得到還沒 commit 的舊狀態。
// 剛推了哪些分支，看 git 自己的紀錄（遠端追蹤分支的 reflog），不解析指令文字。
// 檢查不到：從別的資料夾開工的 Claude Code、Codex、自己在終端機 push、背景執行的 push、由 gh 或 script 代推、推到 origin 以外的遠端。
// 也看不出 merge 或 rebase 解完衝突卻沒重建：兩邊各自建的輸出都不含對方的改動，但先後順序看起來正常。
// 測試：node --test .claude/hooks/push-reminder.test.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const UNITS = [
  { dir: 'growthmap/momentum-case', out: 'growthmap/momentum-case/out' },
  { dir: 'growthmap/aspiration-case', out: 'growthmap/aspiration-case/dist' },
  { dir: 'growthmap/opportunity-system', out: 'growthmap/opportunity-system/build', callsBackend: true },
  { dir: 'growthmap/evaluate-strategy', out: 'growthmap/evaluate-strategy/dist', callsBackend: true },
];
const NOT_BUILT = /(^|\/)(__tests__\/|eslint\.config\.|[^/]+\.(test\.\w+|md|d\.ts)$)|^packages\/[^/]+\/dev\//;

const isOutput = (file, unit) => file.startsWith(`${unit.out}/`);
const isSource = (file, unit) => !NOT_BUILT.test(file) && !isOutput(file, unit)
  && (file.startsWith(`${unit.dir}/`) || file.startsWith('packages/') || file === 'package-lock.json'); // 後兩者四個單元都會用到

const git = (root, ...args) => execFileSync('git', ['-C', root, '-c', 'core.quotePath=false', ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000, maxBuffer: 64 * 1024 * 1024,
}).trim();

function contains(root, ref, dir, text) {
  try {
    git(root, 'grep', '-q', '-F', text, ref, '--', dir);
    return true;
  } catch (error) {
    if (error.status === 1) return false; // 1＝沒找到，其他＝真的出錯
    throw error;
  }
}

/** 最近 windowMs 毫秒內被 push 更新的遠端分支；before 是推送前的 commit。 */
export function recentlyPushed(root, windowMs, now = Date.now()) {
  const logs = resolve(root, git(root, 'rev-parse', '--git-common-dir'), 'logs/refs/remotes/origin');
  if (!existsSync(logs)) return [];
  return readdirSync(logs, { recursive: true })
    .filter((branch) => statSync(join(logs, branch)).isFile())
    .flatMap((branch) => {
      const last = readFileSync(join(logs, branch), 'utf8').trimEnd().split('\n').pop();
      const [, before, seconds] = last.match(/^(\w+) .*> (\d+) [+-]\d{4}\tupdate by push/) ?? [];
      return seconds && now - seconds * 1000 <= windowMs ? [{ branch, before }] : [];
    });
}

/** 回傳這個分支要提醒的句子；沒有問題就是空陣列。 */
export function findProblems(root, { branch, before }) {
  const ref = `refs/remotes/origin/${branch}`;
  const isMain = branch === 'main';
  const base = isMain ? before : git(root, 'merge-base', 'refs/remotes/origin/main', ref);
  if (/^0+$/.test(base)) return []; // 第一次推 main，沒有可以比的舊版
  // 每個 commit 改了哪些檔，新的在前；-c 讓 merge commit 也列出自己改的檔
  const commits = git(root, 'log', '--topo-order', '-c', '--name-only', '--no-renames', '--format=%x00', `${base}..${ref}`)
    .split('\0').slice(1).map((files) => files.split('\n').filter(Boolean));
  const newest = (matches) => commits.findIndex((files) => files.some(matches));
  const list = (units) => units.map((unit) => `${unit.out}/`).join('、');
  const problems = [];

  const stale = UNITS.filter((unit) => {
    const source = newest((file) => isSource(file, unit));
    const output = newest((file) => isOutput(file, unit));
    return source !== -1 && (output === -1 || output > source);
  });
  if (stale.length) {
    problems.push(`${branch} 改了會進建置的檔案，之後沒有 commit 重建的建置輸出：${list(stale)}。`
      + `前端站只打包已 commit 的輸出，${isMain ? '這次部署後線上不會變，請儘快重建並 commit' : '合併到 main 後線上不會變，請在合併前重建並 commit'}。重建過、確定沒有差異就可以忽略。`);
  }

  const config = 'js/platform-config.js';
  const backend = git(root, 'ls-tree', '--name-only', ref, '--', config)
    && git(root, 'show', `${ref}:${config}`).match(/AI_BASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
  if (!backend) return [...problems, `讀不到 ${branch} 的 ${config} 裡的 AI_BASE_URL，所以沒有檢查建置輸出裡的後端網址。`];
  const wrongUrl = UNITS.filter((unit) => unit.callsBackend && !contains(root, ref, unit.out, backend));
  if (wrongUrl.length) {
    problems.push(`${branch} 的建置輸出裡找不到正式後端網址 ${backend}：${list(wrongUrl)}。`
      + '多半是重建時漏帶或帶錯 VITE_AI_BASE_URL，上線後 AI 會停用或連錯。請帶正確網址重建並 commit。');
  }
  return problems;
}

const failure = (error, branch = '') => `${branch}檢查沒有跑成功（${String(error.message).split('\n')[0]}），請自己確認建置輸出有沒有一起更新。`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let event = 'PostToolUse';
  let message;
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    event = input.hook_event_name ?? event;
    const root = process.env.CLAUDE_PROJECT_DIR ?? fileURLToPath(new URL('../..', import.meta.url));
    const windowMs = (input.duration_ms ?? 600_000) + 30_000; // 指令執行期間，加上 hook 啟動的餘裕
    message = recentlyPushed(root, windowMs).flatMap((pushed) => {
      try {
        return findProblems(root, pushed);
      } catch (error) {
        return [failure(error, `${pushed.branch} `)]; // 一個分支出錯，不影響其他分支的提醒
      }
    }).join('\n');
  } catch (error) {
    message = failure(error);
  }
  if (message) {
    console.log(JSON.stringify({
      systemMessage: `推送後提醒：${message}`,
      hookSpecificOutput: { hookEventName: event, additionalContext: `推送後提醒（push 已完成，沒有被擋）：${message}` },
    }));
  }
}
