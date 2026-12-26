import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRestoredFields } from './firestore-restore.js';
import { toFirestoreFields } from './admin-firestore.js';
// 用前端真正的同步協定判定（只有測試引用，後端映像裡沒有 packages/）
import { createCloudSync, mergeBySection, reconcile } from '../../../packages/cloud/index.js';

const NOW = 1_000_000;
const doc = (fields) => ({ fields: toFirestoreFields(fields) });

const decode = (v) => {
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]));
  return v.integerValue != null ? Number(v.integerValue) : v.stringValue ?? v.timestampValue ?? null;
};
// 前端讀回這份文件時看到的樣子
const asClient = (fields) => createCloudSync(async () => ({ db: {} }), {
  doc: () => ({}), getDoc: async () => ({ exists: () => true, data: () => decode({ mapValue: { fields } }) }),
}).loadCloud('u1', 'momentum');

// 事故前的好版本 → 事故把 tree 清空、又多出一個 extra
const good = doc({ data: { tree: '好', drivers: '好' }, sectionTs: { tree: 100, drivers: 200 }, updatedAtMs: 200, writer: 'a', version: 1 });
const bad = { data: { tree: '', drivers: '好', extra: '壞' }, sectionTs: { tree: 900, drivers: 200, extra: 900 }, updatedAtMs: 900 };

test('第一、二堂：開著的分頁手上是事故資料，會改用還原版，不會傳回雲端', async () => {
  const cloud = await asClient(buildRestoredFields(good, doc(bad), NOW));
  const r = mergeBySection(bad.data, bad.sectionTs, bad.updatedAtMs, cloud);
  assert.deepEqual(r.merged, { tree: '好', drivers: '好' });
  assert.equal(r.needUpload, false);

  // 對照：留著舊的 sectionTs，同一個分頁會把事故資料傳回去
  const stale = await asClient({ ...buildRestoredFields(good, doc(bad), NOW), sectionTs: good.fields.sectionTs });
  assert.equal(mergeBySection(bad.data, bad.sectionTs, bad.updatedAtMs, stale).needUpload, true);
});

test('第一、二堂：還原之後的新編輯照常保留並上傳，沒動到的 section 仍是還原版', async () => {
  const cloud = await asClient(buildRestoredFields(good, doc(bad), NOW));
  const r = mergeBySection({ ...bad.data, tree: '還原後重填' }, { ...bad.sectionTs, tree: NOW + 1 }, NOW + 1, cloud);
  assert.deepEqual(r.merged, { tree: '還原後重填', drivers: '好' });
  assert.equal(r.needUpload, true);
});

test('還原版沒有的 section 都留墓碑（含兩個版本既有的墓碑）；還原版有的不留', () => {
  const old = doc({ data: { tree: '好' }, sectionTs: { tree: 100 }, sectionTombstones: { a: 50, tree: 60 }, updatedAtMs: 100 });
  const current = doc({ data: { tree: '', extra: '壞' }, sectionTs: { tree: 900 }, sectionTombstones: { b: 800 }, updatedAtMs: 900 });
  const f = buildRestoredFields(old, current, NOW);
  assert.deepEqual(decode(f.sectionTs), { tree: NOW });
  assert.deepEqual(decode(f.sectionTombstones), { a: NOW, extra: NOW, b: NOW });
  const stale = doc({ data: { tree: '好' }, sectionTs: { tree: 100 }, sectionTombstones: { tree: 60 }, updatedAtMs: 100 });
  assert.equal('sectionTombstones' in buildRestoredFields(stale, stale, NOW), false, '沒有要留的就不寫欄位，過期墓碑也清掉');
});

test('只有其中一個版本有 sectionTs（另一個是舊版前端寫的）：一樣全部改用還原版', async () => {
  const noTs = (d) => doc({ ...d, sectionTs: undefined });
  for (const [old, current] of [[noTs({ data: { tree: '好' }, updatedAtMs: 100 }), doc(bad)], [good, noTs(bad)]]) {
    const cloud = await asClient(buildRestoredFields(old, current, NOW));
    const r = mergeBySection(bad.data, bad.sectionTs, bad.updatedAtMs, cloud);
    assert.deepEqual([r.merged, r.needUpload], [decode(old.fields.data), false]);
  }
});

test('第三堂整份比時間：只更新時間與 writer，其他欄位不動，也不多出 section 欄位', async () => {
  const old = doc({ data: { opportunities: 'x' }, updatedAtMs: 100, writer: 'a', version: 3 });
  const f = buildRestoredFields(old, doc({ data: {}, updatedAtMs: 900 }), NOW);
  assert.deepEqual(decode({ mapValue: { fields: f } }), {
    data: { opportunities: 'x' }, version: 3, updatedAtMs: NOW, updatedAt: new Date(NOW).toISOString(), writer: 'restore-cli',
  });
  assert.equal(reconcile(900, await asClient(f)), 'cloud');
});
