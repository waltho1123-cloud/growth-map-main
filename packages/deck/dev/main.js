// 示範頁：把投影片依序排出來預覽（可縮放），並提供匯出簡報 PDF／PPTX 的按鈕。網址參數 ?deck=normal|extreme。
import { renderDeck, exportDeckPdf, exportDeckPptx, buildDeckPptxBlob, THEME } from '../index.js';
import { normalDeck, extremeDeck } from './decks.js';
import { auditSlides, dumpTexts } from './audit.js';

const params = new URLSearchParams(location.search);
const which = params.get('deck') === 'extreme' ? 'extreme' : 'normal';
const deck = which === 'extreme' ? extremeDeck : normalDeck;
document.getElementById(`tab-${which}`).classList.add('on');

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };

function showWarnings(warnings) {
  const lines = warnings.map((w) => `第 ${w.slide} 張${w.block ? ` 區塊 ${w.block}` : ''}　[${w.type}] ${w.detail}`);
  $('warn').textContent = lines.length ? `${lines.length} 則提示\n${lines.join('\n')}` : '沒有提示';
}

let mounted;
async function preview() {
  status('排版中…');
  const stage = $('stage');
  stage.textContent = '';
  const holder = document.createElement('div');
  holder.style.cssText = 'width:1280px;transform-origin:top left;';
  stage.append(holder);
  mounted = await renderDeck(deck, { container: holder });
  mounted.slides.forEach((s) => { s.style.marginBottom = '24px'; });
  showWarnings(mounted.warnings);
  const apply = () => {
    const k = Number($('zoom').value) / 100;
    holder.style.transform = `scale(${k})`;
    stage.style.height = `${(deck.slides.length * (720 + 24) + 16) * k}px`;
  };
  $('zoom').oninput = apply;
  apply();
  status(`${deck.slides.length} 張`);
}

async function run(label, fn, btn) {
  btn.disabled = true;
  const t0 = performance.now();
  try {
    const r = await fn((done, total) => status(`${label} ${done}/${total}`));
    status(`${label}完成（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
    return r;
  } catch (e) {
    console.error(e);
    status(`${label}失敗：${e.message}`);
    throw e;
  } finally { btn.disabled = false; }
}

$('btn-pdf').onclick = () => run('匯出 PDF', (onProgress) => exportDeckPdf(deck, { onProgress }), $('btn-pdf'));
$('btn-pptx').onclick = () => run('匯出 PPTX', (onProgress) => exportDeckPptx(deck, { onProgress }), $('btn-pptx'));

// 驗收腳本用的入口
window.__deck = {
  normalDeck, extremeDeck, THEME, renderDeck, exportDeckPdf, exportDeckPptx, buildDeckPptxBlob, auditSlides, dumpTexts,
  async audit(d) {
    const m = await renderDeck(d);
    const r = auditSlides(m.slides);
    const out = { ...r, warnings: m.warnings };
    m.unmount();
    return out;
  },
};

preview().catch((e) => { console.error(e); status(`失敗：${e.message}`); });
