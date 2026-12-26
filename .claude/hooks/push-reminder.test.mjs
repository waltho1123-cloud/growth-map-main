// push-reminder 的測試：在暫存目錄建一個和本專案同結構的小 repo 與本機遠端，真的 commit、push 之後再跑 hook。
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recentlyPushed } from './push-reminder.mjs';

const HOOK = fileURLToPath(new URL('./push-reminder.mjs', import.meta.url));
const URL_OK = 'https://api.example.test';
const M = 'growthmap/momentum-case', A = 'growthmap/aspiration-case', O = 'growthmap/opportunity-system', E = 'growthmap/evaluate-strategy';
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.test', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.test' };
let tmp, repo, count = 0;

const sh = (command, cwd = repo) => execFileSync('/bin/sh', ['-c', command], { cwd, env, encoding: 'utf8', stdio: 'pipe' });
const write = (files, dir = repo) => {
  for (const path of [files].flat()) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), `${count += 1}\n`);
  }
};
const commit = (files) => { write(files); sh('git add -A && git commit -q -m x'); };
const start = (name) => sh(`git switch -q -C ${name} origin/main`);
const run = (input = { hook_event_name: 'PostToolUse', duration_ms: 0 }, root = repo) => {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const result = spawnSync('node', [HOOK], { input: text, encoding: 'utf8', env: { ...env, CLAUDE_PROJECT_DIR: root } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout) : null;
};
const flagged = (out) => [...new Set(out?.systemMessage.match(/growthmap\/[\w-]+(?=\/(?:out|dist|build)\/)/g) ?? [])];
// 每個測試開始前清掉推送紀錄，前一個測試推過的分支才不會被算進來
beforeEach(() => sh('git reflog expire --expire=all --all'));

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'push-reminder-'));
  repo = join(tmp, 'repo dir');
  mkdirSync(repo);
  sh(`git init -q --bare "${tmp}/origin.git" && git init -q -b main && git remote add origin "${tmp}/origin.git"`);
  write([`${M}/src/App.tsx`, `${M}/out/index.js`, `${A}/src/App.jsx`, `${A}/dist/index.js`, `${O}/src/App.jsx`, `${E}/src/App.jsx`, 'packages/cloud/index.js', 'package-lock.json']);
  for (const [path, text] of [['js/platform-config.js', `export const AI_BASE_URL = '${URL_OK}';`], [`${O}/build/index.js`, `"${URL_OK}"`], [`${E}/dist/index.js`, `"${URL_OK}"`]]) {
    write(path);
    writeFileSync(join(repo, path), text);
  }
  sh('git add -A && git commit -q -m init && git push -q -u origin main');
});
after(() => rmSync(tmp, { recursive: true, force: true }));

test('commit 和 push 寫在同一條指令、只改了 src：提醒該單元，而且沒有任何會擋下的欄位', () => {
  start('same-command');
  write(`${M}/src/App.tsx`);
  sh('git add -A && git commit -q -m x && git push -q -u origin same-command');
  const out = run();
  assert.deepEqual(flagged(out), [M]);
  assert.match(out.systemMessage, /合併前重建/);
  assert.deepEqual(Object.keys(out).sort(), ['hookSpecificOutput', 'systemMessage']);
  assert.deepEqual(Object.keys(out.hookSpecificOutput).sort(), ['additionalContext', 'hookEventName']);
});

test('輸出和 src 一起 commit，或之後才補：不提醒；補完又改 src：提醒', () => {
  start('order');
  commit([`${M}/src/App.tsx`, `${M}/out/index.js`]);
  sh('git push -q -u origin order');
  assert.equal(run(), null);
  commit(`${M}/src/App.tsx`);
  sh('git push -q');
  assert.deepEqual(flagged(run()), [M]);
  commit(`${M}/out/index.js`);
  sh('git push -q');
  assert.equal(run(), null);
});

test('共用包與 lockfile 影響四個單元；單元自己的設定檔只影響該單元', () => {
  for (const [name, file, expected] of [
    ['shared', 'packages/cloud/index.js', [M, A, O, E]], ['lock', 'package-lock.json', [M, A, O, E]],
    ['tsconfig', `${M}/tsconfig.json`, [M]], ['pkg-json', `${A}/package.json`, [A]], ['public', `${O}/public/a.svg`, [O]],
  ]) {
    sh('git reflog expire --expire=all --all');
    start(name);
    commit(file);
    sh(`git push -q -u origin ${name}`);
    assert.deepEqual(flagged(run()), expected, name);
  }
});

test('只改測試、文件、型別檔、lint 設定、示範頁、後端、入口站：不提醒', () => {
  start('not-built');
  commit(['packages/cloud/index.test.js', 'packages/cloud/README.md', 'packages/cloud/index.d.ts', 'packages/deck/dev/main.js', `${O}/src/__tests__/a.js`,
    `${M}/README.md`, `${A}/eslint.config.js`, 'CLAUDE.md', 'growthmap/ido-ai-service/src/index.js', 'js/portal.js', 'firestore.rules']);
  sh('git push -q -u origin not-built');
  assert.equal(run(), null);
});

test('建置輸出裡沒有正式後端網址：提醒；讀不到網址設定：說明沒檢查', () => {
  start('bad-url');
  commit([`${O}/src/App.jsx`, `${O}/build/index.js`]);
  sh('git push -q -u origin bad-url');
  const out = run();
  assert.match(out.systemMessage, /找不到正式後端網址 https:\/\/api\.example\.test/);
  assert.deepEqual(flagged(out), [O]);
  sh('git rm -q js/platform-config.js && git commit -q -m x && git push -q');
  assert.match(run().systemMessage, /讀不到 bad-url 的 js\/platform-config\.js/);
});

test('把檔案搬出建置範圍也算改了來源；一個分支出錯時，其他分支照樣提醒', () => {
  start('moved');
  sh(`mkdir -p ${A}/src/__tests__ && git mv ${A}/src/App.jsx ${A}/src/__tests__/App.jsx && git commit -q -m x`);
  sh('git switch -q --orphan orphan && git commit -q --allow-empty -m x && git push -q origin moved orphan');
  const out = run();
  assert.deepEqual(flagged(out), [A]);
  assert.match(out.systemMessage, /orphan 檢查沒有跑成功/);
});

test('一次推多個分支、推的不是目前分支、改名推送、從 worktree 推：都看得到', () => {
  start('one'); commit(`${M}/src/App.tsx`);
  start('feat/two'); commit(`${A}/src/App.jsx`);
  start('clean');
  sh('git push -q origin one feat/two clean one:renamed');
  const text = run().systemMessage;
  for (const name of ['one', 'feat/two', 'renamed']) assert.match(text, new RegExp(`(^|：|\\n)${name} 改了`), name);
  assert.doesNotMatch(text, /clean/);
  sh('git reflog expire --expire=all --all');
  sh(`git worktree add -q -b tree "${tmp}/tree" origin/main`);
  write(`${E}/src/App.jsx`, join(tmp, 'tree'));
  sh('git add -A && git commit -q -m x && git push -q -u origin tree', join(tmp, 'tree'));
  assert.deepEqual(flagged(run(undefined, join(tmp, 'tree'))), [E]);
});

test('直接推 main：和推送前的 main 比，並改用已經上線的說法', () => {
  sh('git switch -q main');
  commit(`${E}/src/App.jsx`);
  sh('git push -q');
  const out = run();
  assert.deepEqual(flagged(out), [E]);
  assert.match(out.systemMessage, /儘快重建/);
  commit(`${E}/dist/index.js`);
  writeFileSync(join(repo, `${E}/dist/index.js`), `"${URL_OK}"`);
  sh('git commit -qam x && git push -q');
});

test('沒有推送、推送失敗、刪分支、推標籤、試跑、很久以前推的：不提醒', () => {
  start('quiet'); commit(`${M}/src/App.tsx`);
  sh('git push -q --dry-run origin quiet; git tag t1 && git push -q --tags; git push -q nowhere quiet 2>/dev/null; git push -q origin --delete one');
  assert.equal(run(), null);
  sh('git push -q origin quiet');
  assert.equal(recentlyPushed(repo, 60_000).length, 1);
  assert.equal(recentlyPushed(repo, 60_000, Date.now() + 3_600_000).length, 0);
});

test('輸入壞掉或不在 git repo 裡：照樣結束碼 0，並說明沒檢查成功；失敗事件也用對的事件名', () => {
  for (const input of ['', 'not json', 'null']) assert.match(run(input).systemMessage, /檢查沒有跑成功/, input);
  assert.match(run(undefined, tmp).systemMessage, /檢查沒有跑成功/);
  start('failure'); commit(`${M}/src/App.tsx`);
  sh('git push -q -u origin failure');
  assert.equal(run({ hook_event_name: 'PostToolUseFailure' }).hookSpecificOutput.hookEventName, 'PostToolUseFailure');
});
