// 事故還原要寫回的欄位（scripts/firestore-restore.mjs 用；輸入輸出都是 Firestore REST 的 typed fields）。
import { toFirestoreValue } from './admin-firestore.js';

const keysOf = (v) => Object.keys(v?.mapValue?.fields || {});

// old＝要還原的版本，current＝現在（事故後）的版本，都是 getDocumentRaw 的回傳。
// 內容整份換回 old，時間一律改成現在，開著的分頁才會判定「雲端較新」而套用還原版：
//   - 第三堂整份比 updatedAtMs，設成現在就夠。
//   - 第一、二堂逐 section 比 sectionTs（packages/cloud 的 mergeBySection），所以也要全部設成現在；
//     留著舊值的話，開著的分頁會判定自己較新，馬上把事故資料傳回雲端蓋掉還原結果。
//   - 還原版沒有的 section 要留墓碑，否則開著的分頁會把它當成本地新增的內容傳回去。
export function buildRestoredFields(old, current, nowMs) {
  const fields = {
    ...old.fields,
    updatedAtMs: { integerValue: String(nowMs) },
    updatedAt: { timestampValue: new Date(nowMs).toISOString() },
    writer: { stringValue: 'restore-cli' },
  };
  if (!old.fields?.sectionTs && !current.fields?.sectionTs) return fields; // 不是逐 section 同步的文件

  const stamp = (keys) => toFirestoreValue(Object.fromEntries(keys.map((k) => [k, nowMs])));
  const kept = keysOf(old.fields?.data);
  const gone = [old, current]
    .flatMap((doc) => [...keysOf(doc.fields?.data), ...keysOf(doc.fields?.sectionTombstones)])
    .filter((k) => !kept.includes(k));
  fields.sectionTs = stamp(kept);
  if (gone.length > 0) fields.sectionTombstones = stamp(gone);
  else delete fields.sectionTombstones;
  return fields;
}
