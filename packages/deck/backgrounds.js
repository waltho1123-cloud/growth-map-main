// 背景：以 canvas 程式繪製（深色頁、淺色頁各一張），PDF 與 PPTX 共用同一張圖。
// 不下載、不嵌入任何外部圖片。亂數用固定種子，每次畫出來都一樣。
import { COLORS as C } from './theme.js';

function mulberry32(a) {
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function paintDark(canvas, seed = 20261213) {
  const W = canvas.width; const H = canvas.height; const k = W / 1280; const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H * 0.9);
  g.addColorStop(0, '#1798E0'); g.addColorStop(0.3, '#0E6DB8'); g.addColorStop(0.62, '#0A5197'); g.addColorStop(1, '#06305F');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 右側壓暗，讓文字區更沉穩
  const v = ctx.createLinearGradient(W * 0.45, 0, W, 0);
  v.addColorStop(0, 'rgba(4,34,72,0)'); v.addColorStop(1, 'rgba(4,34,72,0.42)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  // 斜向光帶
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rays = [[0.02, 0.16, 0.026], [0.10, 0.34, 0.018], [0.30, 0.52, 0.014]];
  for (const [y0, y1, a] of rays) {
    const rg = ctx.createLinearGradient(0, 0, W, 0);
    rg.addColorStop(0, `rgba(120,215,255,${a * 2.2})`); rg.addColorStop(0.7, `rgba(120,215,255,${a})`); rg.addColorStop(1, 'rgba(120,215,255,0)');
    ctx.fillStyle = rg; ctx.beginPath();
    ctx.moveTo(0, H * y0); ctx.lineTo(W, H * (y0 + 0.42)); ctx.lineTo(W, H * (y1 + 0.52)); ctx.lineTo(0, H * y1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // 左上角光暈
  const cx = W * 0.05; const cy = H * 0.085;
  const r = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.3);
  r.addColorStop(0, 'rgba(190,248,255,0.98)'); r.addColorStop(0.1, 'rgba(96,222,255,0.9)'); r.addColorStop(0.28, 'rgba(40,180,245,0.5)'); r.addColorStop(0.6, 'rgba(24,152,224,0.16)'); r.addColorStop(1, 'rgba(24,152,224,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  // 光點：沿左下→右上的帶狀分布，加上少量散點
  const rnd = mulberry32(seed);
  const dots = [];
  for (let i = 0; i < 150; i += 1) {
    const band = rnd() < 0.72;
    let x; let y;
    if (band) { const t = rnd(); const spread = (rnd() + rnd() + rnd() - 1.5) * 0.36; x = 0.02 + t * 0.86 + spread * 0.25; y = 0.93 - t * 0.9 + spread; } else { x = rnd(); y = rnd(); }
    const big = rnd() < 0.12;
    const rad = (big ? 9 + rnd() * 6 : 2.5 + rnd() * 6) * k;
    const white = rnd() < 0.34;
    const alpha = white ? 0.4 + rnd() * 0.5 : 0.25 + rnd() * 0.4;
    dots.push({ x: x * W, y: y * H, rad, white, alpha });
  }
  for (const d of dots) {
    if (d.x < -20 || d.x > W + 20 || d.y < -20 || d.y > H + 20) continue;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.rad, 0, Math.PI * 2);
    ctx.fillStyle = d.white ? `rgba(226,244,255,${d.alpha})` : `rgba(46,168,240,${d.alpha})`;
    ctx.fill();
  }
}

export function paintLight(canvas) {
  const W = canvas.width; const H = canvas.height; const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  const L = ctx.createLinearGradient(0, 0, W * 0.075, 0);
  L.addColorStop(0, 'rgba(176,183,194,0.95)'); L.addColorStop(0.55, 'rgba(214,219,226,0.5)'); L.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = L; ctx.fillRect(0, 0, W * 0.075, H);
  const R = ctx.createLinearGradient(W * 0.925, 0, W, 0);
  R.addColorStop(0, 'rgba(255,255,255,0)'); R.addColorStop(0.45, 'rgba(214,219,226,0.5)'); R.addColorStop(1, 'rgba(176,183,194,0.95)');
  ctx.fillStyle = R; ctx.fillRect(W * 0.925, 0, W * 0.075, H);
  // 左上角雙層三角
  ctx.fillStyle = C.blue600; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.062, 0); ctx.lineTo(0, H * 0.11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.navy; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.03, 0); ctx.lineTo(0, H * 0.053); ctx.closePath(); ctx.fill();
}

/** 內容頁的「左側面板」版型：左 26% 深藍面板貫穿上下，右側淺色底（右緣有淡灰漸層），左上角不畫三角 */
export const SIDE_PANEL_W = 336;
export function paintSide(canvas, seed = 1213) {
  const W = canvas.width; const H = canvas.height; const k = W / 1280; const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  const R = ctx.createLinearGradient(W * 0.925, 0, W, 0);
  R.addColorStop(0, 'rgba(255,255,255,0)'); R.addColorStop(0.45, 'rgba(214,219,226,0.5)'); R.addColorStop(1, 'rgba(176,183,194,0.95)');
  ctx.fillStyle = R; ctx.fillRect(W * 0.925, 0, W * 0.075, H);
  const pw = SIDE_PANEL_W * k;
  const g = ctx.createLinearGradient(0, 0, pw * 0.8, H);
  g.addColorStop(0, '#1272BE'); g.addColorStop(0.45, '#0B4F94'); g.addColorStop(1, '#062F5E');
  ctx.fillStyle = g; ctx.fillRect(0, 0, pw, H);
  // 斜向光帶與光點，沿用深色頁的語彙但很淡，讓白字維持清楚
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, pw, H); ctx.clip();
  const band = ctx.createLinearGradient(0, 0, pw, 0);
  band.addColorStop(0, 'rgba(120,215,255,0.16)'); band.addColorStop(1, 'rgba(120,215,255,0)');
  ctx.fillStyle = band; ctx.beginPath();
  ctx.moveTo(0, H * 0.62); ctx.lineTo(pw, H * 0.32); ctx.lineTo(pw, H * 0.5); ctx.lineTo(0, H * 0.86); ctx.closePath(); ctx.fill();
  const rnd = mulberry32(seed);
  for (let i = 0; i < 26; i += 1) {
    const x = rnd() * pw; const y = rnd() * H; const rad = (2 + rnd() * 5) * k;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = rnd() < 0.4 ? `rgba(226,244,255,${0.12 + rnd() * 0.16})` : `rgba(46,168,240,${0.12 + rnd() * 0.18})`; ctx.fill();
  }
  ctx.restore();
  // 面板右緣的淡陰影
  const sh = ctx.createLinearGradient(pw, 0, pw + 16 * k, 0);
  sh.addColorStop(0, 'rgba(20,40,70,0.22)'); sh.addColorStop(1, 'rgba(20,40,70,0)');
  ctx.fillStyle = sh; ctx.fillRect(pw, 0, 16 * k, H);
}

const cache = {};
/** 背景圖 dataURL（JPEG，1920×1080）；kind＝'dark' | 'light' | 'side'，每種只畫一次 */
export function backgroundUrl(kind) {
  if (cache[kind]) return cache[kind];
  const c = document.createElement('canvas');
  c.width = 1920; c.height = 1080;
  (kind === 'dark' ? paintDark : kind === 'side' ? paintSide : paintLight)(c);
  cache[kind] = c.toDataURL('image/jpeg', 0.9);
  return cache[kind];
}
