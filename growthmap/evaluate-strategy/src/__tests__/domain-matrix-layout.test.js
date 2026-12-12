import { describe, it, expect } from 'vitest';
import {
  fitDomain, axisTicks, estimateTextWidth, wrapLabel, dodgeBubbles, placeLabels, SCALE_MIN, SCALE_MAX,
} from '../domain/matrixLayout';

const overlap = (a, b, m = 0) =>
  a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

describe('fitDomain 座標軸範圍', () => {
  it('聚焦在資料落點並對齊 0.5 格線', () => {
    const pts = [{ x: 2.5, y: 2.5 }, { x: 3, y: 3 }, { x: 4, y: 3.5 }];
    expect(fitDomain(pts, { x: 3, y: 3 })).toEqual({ x: [2, 4.5], y: [2, 4] });
  });

  it('分隔線一定落在範圍內（十字線不會消失）', () => {
    const pts = [{ x: 3, y: 3 }, { x: 3.5, y: 3.5 }];
    const d = fitDomain(pts, { x: 1.2, y: 4.8 });
    expect(d.x[0]).toBeLessThanOrEqual(1.2);
    expect(d.y[1]).toBeGreaterThanOrEqual(4.8);
  });

  it('資料全擠在同一點時仍有最小跨度，不超出量表值域', () => {
    const d = fitDomain([{ x: 5, y: 0.5 }, { x: 5, y: 0.5 }], { x: 5, y: 0.5 });
    expect(d.x[1] - d.x[0]).toBeGreaterThanOrEqual(1.5);
    expect(d.y[1] - d.y[0]).toBeGreaterThanOrEqual(1.5);
    expect(d.x[1]).toBeLessThanOrEqual(SCALE_MAX);
    expect(d.y[0]).toBeGreaterThanOrEqual(SCALE_MIN);
  });

  it('沒有資料時退回完整量表', () => {
    expect(fitDomain([], null)).toEqual({ x: [0.5, 5], y: [0.5, 5] });
  });
});

describe('axisTicks 刻度', () => {
  it('窄範圍每 0.5 一格、寬範圍只標整數', () => {
    expect(axisTicks([2, 4.5])).toEqual([2, 2.5, 3, 3.5, 4, 4.5]);
    expect(axisTicks([0.5, 5])).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('文字量測與折行', () => {
  it('全形字算一個字寬、半形較窄', () => {
    expect(estimateTextWidth('團購', 10)).toBe(20);
    expect(estimateTextWidth('5XL', 10)).toBeLessThan(20);
  });

  it('短名稱一行、長名稱最多兩行並以「…」收尾', () => {
    expect(wrapLabel('快閃店', 110, 11)).toEqual(['快閃店']);
    const lines = wrapLabel('社區與企業合作開團——團購主導權移轉與分潤制度重新設計', 110, 11, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    for (const l of lines) expect(estimateTextWidth(l, 11)).toBeLessThanOrEqual(110);
  });

  it('兩行放得下時斷點平衡：不讓第二行只掛一個字，優先斷在標點後', () => {
    expect(wrapLabel('會員訂閱制：每月穿搭盒', 120, 11)).toEqual(['會員訂閱制：', '每月穿搭盒']);
    const [a, b] = wrapLabel('銀髮族舒適機能服飾專賣', 110, 11);
    expect(Array.from(b).length).toBeGreaterThanOrEqual(4);
    expect(a + b).toBe('銀髮族舒適機能服飾專賣');
  });

  it('不從英文字中間斷，破折號與收尾標點不落在行首', () => {
    const ads = wrapLabel('付費廣告加碼（FB / Google）＋再行銷', 120, 11);
    expect(ads).toHaveLength(2);
    expect(ads.some((l) => l.includes('Google）'))).toBe(true);
    const dash = wrapLabel('社區與企業合作開團——團購主導權移轉', 120, 11);
    expect(dash).toHaveLength(2);
    expect(dash.join('')).toBe('社區與企業合作開團——團購主導權移轉');
    expect(dash.some((l) => l.includes('——'))).toBe(true); // 兩個破折號沒被拆到兩行
    for (const l of [...ads, ...dash]) expect(/^[）」、，。：；—]/.test(l)).toBe(false);
  });

  it('超長英文字仍會斷行，不會撐破寬度', () => {
    const lines = wrapLabel('Supercalifragilisticexpialidocious', 60, 11, 2);
    for (const l of lines) expect(estimateTextWidth(l, 11)).toBeLessThanOrEqual(60);
  });

  it('空名稱不會炸', () => {
    expect(wrapLabel('', 100, 11)).toEqual(['']);
    expect(wrapLabel(null, 100, 11)).toEqual(['']);
  });
});

describe('dodgeBubbles 泡泡錯開', () => {
  const bounds = { x0: 0, y0: 0, x1: 400, y1: 400 };

  it('座標完全相同的泡泡會被分開到不重疊', () => {
    const nodes = [
      { id: 'a', x: 200, y: 200, r: 16 },
      { id: 'b', x: 200, y: 200, r: 12 },
      { id: 'c', x: 200, y: 200, r: 20 },
    ];
    const out = dodgeBubbles(nodes, bounds);
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const d = Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y);
        expect(d).toBeGreaterThanOrEqual(out[i].r + out[j].r - 0.5);
      }
    }
  });

  it('本來就不重疊的泡泡不移動；位移不會離真實座標太遠', () => {
    const far = dodgeBubbles([{ id: 'a', x: 50, y: 50, r: 10 }, { id: 'b', x: 300, y: 300, r: 10 }], bounds);
    expect(far[0]).toMatchObject({ x: 50, y: 50 });
    expect(far[1]).toMatchObject({ x: 300, y: 300 });

    const crowd = Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, x: 200, y: 200, r: 14 }));
    for (const p of dodgeBubbles(crowd, bounds)) {
      expect(Math.hypot(p.x - p.ax, p.y - p.ay)).toBeLessThanOrEqual(14 * 2.2 + 10 + 0.5);
    }
  });

  it('座標不是有限數值的點不參與推擠，也不會污染其他泡泡', () => {
    const out = dodgeBubbles([
      { id: 'bad', x: NaN, y: 100, r: 12 },
      { id: 'a', x: 200, y: 200, r: 12 },
      { id: 'b', x: 200, y: 200, r: 12 },
    ], bounds);
    expect(Number.isNaN(out[0].x)).toBe(true);
    for (const p of out.slice(1)) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    expect(Math.hypot(out[1].x - out[2].x, out[1].y - out[2].y)).toBeGreaterThanOrEqual(23.5);
    // 只有一個點且座標無效：原樣回傳，不丟例外
    expect(() => dodgeBubbles([{ id: 'x', x: NaN, y: NaN, r: 10 }], bounds)).not.toThrow();
  });

  it('結果是決定性的，且不會跑出邊界', () => {
    const nodes = Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, x: 8, y: 392, r: 12 }));
    const a = dodgeBubbles(nodes, bounds);
    const b = dodgeBubbles(nodes, bounds);
    expect(a).toEqual(b);
    for (const p of a) {
      expect(p.x).toBeGreaterThanOrEqual(12);
      expect(p.y).toBeLessThanOrEqual(388);
    }
  });
});

describe('placeLabels 名稱擺放', () => {
  const bounds = { x0: 0, y0: 0, x1: 520, y1: 420 };
  const names = [
    '社區與企業合作開團——團購主導權移轉', '涼感機能服飾全季節產品線擴展', '跨境新通路：香港新通路＋單一爆品切入',
    '企業禮贈與員工福利採購平台', '付費廣告加碼（FB / Google）＋再行銷', '大尺碼 5XL 擴款與專屬行銷',
    '會員訂閱制', '快閃店', '直播帶貨常態化', '舊客回購喚醒', '門市體驗升級',
  ];
  // 重現實際情況：落點集中、多個座標相同
  const anchors = [[260, 200], [260, 200], [260, 200], [200, 200], [200, 260], [320, 200], [320, 140], [260, 140], [380, 200], [320, 260], [260, 260]];
  const bubbles = dodgeBubbles(anchors.map(([x, y], i) => ({ id: `o${i}`, x, y, r: 10 + (i % 4) * 4 })), bounds)
    .map((b, i) => ({ ...b, text: names[i] }));

  it('顯示出來的名稱彼此不重疊，也不壓到任何泡泡', () => {
    const labels = placeLabels(bubbles, bounds);
    const shown = labels.filter((l) => !l.hidden);
    expect(shown.length).toBeGreaterThanOrEqual(9); // 11 個裡至少 9 個找得到位置
    for (let i = 0; i < shown.length; i += 1) {
      for (let j = i + 1; j < shown.length; j += 1) expect(overlap(shown[i], shown[j])).toBe(false);
      for (const b of bubbles) {
        const nx = Math.min(Math.max(b.x, shown[i].x), shown[i].x + shown[i].w);
        const ny = Math.min(Math.max(b.y, shown[i].y), shown[i].y + shown[i].h);
        expect(Math.hypot(b.x - nx, b.y - ny)).toBeGreaterThanOrEqual(b.r);
      }
    }
  });

  it('名稱不超出範圍、不遮住固定區塊（象限標題）', () => {
    const obstacles = [{ x: 0, y: 0, w: 110, h: 18 }, { x: 410, y: 0, w: 110, h: 18 }];
    for (const l of placeLabels(bubbles, bounds, { obstacles }).filter((x) => !x.hidden)) {
      expect(l.x).toBeGreaterThanOrEqual(bounds.x0);
      expect(l.x + l.w).toBeLessThanOrEqual(bounds.x1);
      expect(l.y).toBeGreaterThanOrEqual(bounds.y0);
      expect(l.y + l.h).toBeLessThanOrEqual(bounds.y1);
      for (const o of obstacles) expect(overlap(l, o)).toBe(false);
    }
  });

  it('空間不足時標記 hidden 而不是硬擠（回傳順序與筆數不變）', () => {
    const tiny = { x0: 0, y0: 0, x1: 60, y1: 60 };
    const packed = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, x: 30, y: 30, r: 12, text: '很長很長的機會名稱放不下' }));
    const labels = placeLabels(packed, tiny);
    expect(labels).toHaveLength(5);
    expect(labels.map((l) => l.id)).toEqual(packed.map((p) => p.id));
    expect(labels.every((l) => l.hidden)).toBe(true);
  });

  it('引線不穿過別的泡泡，也不穿過別的名稱', () => {
    const labels = placeLabels(bubbles, bounds);
    const distToSeg = (c, s) => {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const t = Math.min(1, Math.max(0, ((c.x - s.x1) * dx + (c.y - s.y1) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(s.x1 + t * dx - c.x, s.y1 + t * dy - c.y);
    };
    const withLeader = labels.filter((l) => !l.hidden && l.leader);
    for (const l of withLeader) {
      for (const b of bubbles) {
        if (b.id !== l.id) expect(distToSeg(b, l.leader)).toBeGreaterThanOrEqual(b.r);
      }
      // 沿引線取樣：每一點都不落在別的名稱框內
      for (const other of labels.filter((o) => !o.hidden && o.id !== l.id)) {
        for (let k = 0; k <= 20; k += 1) {
          const x = l.leader.x1 + ((l.leader.x2 - l.leader.x1) * k) / 20;
          const y = l.leader.y1 + ((l.leader.y2 - l.leader.y1) * k) / 20;
          expect(x > other.x && x < other.x + other.w && y > other.y && y < other.y + other.h).toBe(false);
        }
      }
    }
  });

  it('truncated：畫出來的不是完整名稱就標記（含兩行版被截斷的情況），完整顯示則不標記', () => {
    const three = [
      { id: 'long', x: 260, y: 120, r: 14, text: '社區與企業合作開團——團購主導權移轉與分潤制度重新設計' },
      { id: 'mid', x: 260, y: 240, r: 14, text: '會員訂閱制：每月穿搭盒' },
      { id: 'short', x: 260, y: 340, r: 14, text: '快閃店' },
    ];
    const byId = Object.fromEntries(placeLabels(three, bounds, { maxWidth: 92 }).map((l) => [l.id, l]));
    expect(byId.long).toMatchObject({ hidden: false, compact: false, truncated: true }); // 兩行仍放不完
    expect(byId.long.lines).toHaveLength(2);
    expect(byId.mid).toMatchObject({ hidden: false, truncated: false });
    expect(byId.mid.lines.join('')).toBe('會員訂閱制：每月穿搭盒');
    expect(byId.short).toMatchObject({ hidden: false, truncated: false });
  });

  it('貼著泡泡的名稱不帶引線', () => {
    const solo = placeLabels([{ id: 's', x: 200, y: 200, r: 14, text: '快閃店' }], bounds);
    expect(solo[0].hidden).toBe(false);
    expect(solo[0].leader).toBeNull();
  });

  it('完整名稱擺不下時先退成單行精簡版（compact），再不行才隱藏', () => {
    // 兩個泡泡上下相鄰、左右被邊界夾住：兩行完整版放不進，單行精簡版放得下
    const narrow = { x0: 0, y0: 0, x1: 96, y1: 200 };
    const pair = [
      { id: 'a', x: 48, y: 60, r: 14, text: '跨境新通路：香港新通路＋單一爆品切入' },
      { id: 'b', x: 48, y: 140, r: 14, text: '快閃店' },
    ];
    const labels = placeLabels(pair, narrow, { maxWidth: 140 });
    const a = labels.find((l) => l.id === 'a');
    expect(a.hidden).toBe(false);
    expect(a.compact).toBe(true);
    expect(a.truncated).toBe(true);
    expect(a.lines).toHaveLength(1);
    expect(a.lines[0].endsWith('…')).toBe(true);
    expect(labels.find((l) => l.id === 'b')).toMatchObject({ hidden: false, compact: false });
  });
});
