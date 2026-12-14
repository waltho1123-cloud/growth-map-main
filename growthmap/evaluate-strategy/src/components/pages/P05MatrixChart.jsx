import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { quadrantOf, QUADRANTS } from '../../domain/matrix';
import {
  FULL_DOMAIN, SCALE_MAX, SCALE_MIN, axisTicks, dodgeBubbles, estimateTextWidth, fitDomain, placeLabels, wrapLabel,
} from '../../domain/matrixLayout';
import { checkGr3 } from '../../domain/guards';

// P-05 矩陣畫布。版面演算法（範圍聚焦／泡泡錯開／名稱避讓）在 domain/matrixLayout.js。
//
// 2026-12-13 重寫的兩個理由：
// 1. 舊版用固定 viewBox（560×440）縮放到容器寬度，手機上 11px 的字被縮到約 6px；
//    現在量容器實際寬度、以真實像素排版，字級在任何寬度都是 11px。
// 2. 舊版名稱一律畫在泡泡正上方、不管重疊；現在名稱會避讓，放不下的改看泡泡內的名次編號。
//
// 樣式一律寫成 SVG 屬性（不用 Tailwind class）：匯出 PNG 時 html2canvas 會把 SVG 序列化成圖片，
// 外部樣式表的 class 不保證帶得進去。

const QUAD_STYLE = {
  must: { fill: '#059669', tint: '#ecfdf5', text: '#047857', ink: '#064e3b' },
  quickwin: { fill: '#4f46e5', tint: '#eef2ff', text: '#4338ca', ink: '#312e81' },
  bigbet: { fill: '#d97706', tint: '#fffbeb', text: '#b45309', ink: '#78350f' },
  skip: { fill: '#94a3b8', tint: '#f8fafc', text: '#475569', ink: '#334155' },
};
const FONT = 11;
const LINE = 13;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fmtTick = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const nameOf = (o) => String(o?.opportunityName || '').trim() || '（未命名）';

export default function MatrixChart({
  scored, rankOf, sizeBy, dividers, baseDividers, range, hoverId, onHover, editable,
  onToggle, onDragDividers, onDragEnd, boxRef,
}) {
  const clipId = useId();
  const svgRef = useRef(null);
  const [box, setBox] = useState(null);
  const [width, setWidth] = useState(null);
  const [dragAxis, setDragAxis] = useState(null);

  const attachBox = useCallback((el) => {
    setBox(el);
    if (boxRef) boxRef.current = el;
  }, [boxRef]);

  // 以容器實際寬度排版（首次量到寬度前不畫，避免先用錯的尺寸閃一下）
  useEffect(() => {
    if (!box) return undefined;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);

  const geo = useMemo(() => {
    if (!width) return null;
    const W = clamp(width, 260, 980);
    const narrow = W < 520;
    // 窄螢幕改成直向比例：寬度有限時，靠高度換取名稱的擺放空間
    const H = Math.round(narrow ? clamp(W * 1.28, 340, 560) : clamp(W * 0.72, 380, 600));
    const m = narrow ? { l: 40, r: 8, t: 10, b: 42 } : { l: 50, r: 14, t: 12, b: 46 };
    const rMin = narrow ? 9 : 10;
    const rMax = narrow ? 17 : 24;
    return {
      W, H, narrow, rMin, rMax,
      inset: rMax + 4, // 量表端點距離外框的留白：端點上的泡泡不被裁切
      labelMax: narrow ? 92 : 120,
      plot: { x0: m.l, y0: m.t, x1: W - m.r, y1: H - m.b },
    };
  }, [width]);

  // 聚焦範圍以「已存檔的分隔線」計算：拖曳途中範圍不變，畫面不會跟著手指縮放
  const domain = useMemo(() => {
    if (range === 'full') return FULL_DOMAIN;
    return fitDomain(scored.map((o) => o.lastAggregate.axes), baseDividers);
  }, [range, scored, baseDividers]);

  const scale = useMemo(() => {
    if (!geo) return null;
    const { plot, inset } = geo;
    const spanX = plot.x1 - plot.x0 - inset * 2;
    const spanY = plot.y1 - plot.y0 - inset * 2;
    const [x0, x1] = domain.x;
    const [y0, y1] = domain.y;
    return {
      x: (v) => plot.x0 + inset + ((clamp(v, x0, x1) - x0) / (x1 - x0)) * spanX,
      y: (v) => plot.y1 - inset - ((clamp(v, y0, y1) - y0) / (y1 - y0)) * spanY,
      invX: (px) => x0 + ((px - plot.x0 - inset) / spanX) * (x1 - x0),
      invY: (py) => y0 + ((plot.y1 - inset - py) / spanY) * (y1 - y0),
    };
  }, [geo, domain]);

  // 象限標題固定在外框四角（不跟著分隔線跑），同時是名稱擺放的禁區
  const captions = useMemo(() => {
    if (!geo) return [];
    const { plot } = geo;
    const mk = (key, right, bottom) => {
      const w = Math.ceil(estimateTextWidth(QUADRANTS[key].label, FONT)) + 4;
      return {
        key, w, h: 16, right, bottom,
        x: right ? plot.x1 - 7 - w : plot.x0 + 7,
        y: bottom ? plot.y1 - 6 - 16 : plot.y0 + 6,
      };
    };
    return [mk('bigbet', false, false), mk('must', true, false), mk('skip', false, true), mk('quickwin', true, true)];
  }, [geo]);

  const layout = useMemo(() => {
    if (!geo || !scale) return null;
    const { plot, rMin, rMax, labelMax } = geo;
    const valueOf = (o) => (sizeBy === 'tam' ? o.tam : o.estRevenue) || 0;
    const max = Math.max(1, ...scored.map(valueOf));
    const nodes = scored.map((o) => ({
      id: o.id,
      x: scale.x(o.lastAggregate.axes.x),
      y: scale.y(o.lastAggregate.axes.y),
      r: rMin + Math.sqrt(valueOf(o) / max) * (rMax - rMin),
    }));
    const bubbles = dodgeBubbles(nodes, plot);
    const labels = placeLabels(
      bubbles.map((b, i) => ({ ...b, text: nameOf(scored[i]) })),
      { x0: plot.x0 + 3, y0: plot.y0 + 3, x1: plot.x1 - 3, y1: plot.y1 - 3 },
      { obstacles: captions, fontSize: FONT, lineHeight: LINE, maxWidth: labelMax },
    );
    return scored.map((o, i) => ({ o, b: bubbles[i], label: labels[i] }));
  }, [geo, scale, scored, sizeBy, captions]);

  if (!geo || !scale || !layout) {
    return <div ref={attachBox} className="min-h-[300px] w-full" />;
  }

  const { W, H, plot, narrow } = geo;
  const divX = scale.x(dividers.x);
  const divY = scale.y(dividers.y);
  const hiddenCount = layout.filter((it) => it.label.hidden).length;
  const shortenedCount = layout.filter((it) => !it.label.hidden && it.label.truncated).length;
  const moved = layout.some((it) => Math.hypot(it.b.x - it.b.ax, it.b.y - it.b.ay) > 2);

  const toSvg = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const onPointerMove = (e) => {
    if (!dragAxis) return;
    const p = toSvg(e);
    const next = { ...dividers };
    // 拖曳限制在目前可視範圍內（要拉到範圍外：切「完整量表」或直接輸入數值）
    if (dragAxis === 'x') next.x = clamp(scale.invX(p.x), Math.max(SCALE_MIN, domain.x[0]), Math.min(SCALE_MAX, domain.x[1]));
    if (dragAxis === 'y') next.y = clamp(scale.invY(p.y), Math.max(SCALE_MIN, domain.y[0]), Math.min(SCALE_MAX, domain.y[1]));
    onDragDividers(next);
  };
  const endDrag = () => {
    if (!dragAxis) return;
    setDragAxis(null);
    onDragEnd();
  };
  const startDrag = (axis) => (e) => {
    if (!editable) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragAxis(axis);
  };

  // 象限底色（依目前分隔線切四塊）與標題是否放得下
  const quads = [
    { key: 'bigbet', x: plot.x0, y: plot.y0, w: divX - plot.x0, h: divY - plot.y0 },
    { key: 'must', x: divX, y: plot.y0, w: plot.x1 - divX, h: divY - plot.y0 },
    { key: 'skip', x: plot.x0, y: divY, w: divX - plot.x0, h: plot.y1 - divY },
    { key: 'quickwin', x: divX, y: divY, w: plot.x1 - divX, h: plot.y1 - divY },
  ];
  const quadSize = Object.fromEntries(quads.map((q) => [q.key, q]));

  // 大泡泡先畫、小泡泡後畫：小的永遠點得到
  const drawOrder = [...layout].sort((a, b) => b.b.r - a.b.r);
  const hovered = layout.find((it) => it.o.id === hoverId) || null;

  const labelText = (it, strong) => (
    <text
      x={it.label.tx} y={it.label.y + FONT - 1} textAnchor={it.label.anchor}
      fontSize={FONT} fontWeight={strong ? 700 : 500} fill={strong ? '#0f172a' : '#334155'}
      stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke"
      pointerEvents="none"
    >
      {it.label.lines.map((line, i) => (
        <tspan key={i} x={it.label.tx} dy={i === 0 ? 0 : LINE}>{line}</tspan>
      ))}
    </text>
  );

  // 滑鼠指到（手機：點到）名稱被收起或縮短的泡泡時，臨時浮出完整名稱
  const hoverTag = (() => {
    if (!hovered || !(hovered.label.hidden || hovered.label.truncated)) return null;
    const lines = wrapLabel(nameOf(hovered.o), narrow ? 150 : 200, FONT, 2);
    const w = Math.ceil(Math.max(...lines.map((l) => estimateTextWidth(l, FONT)))) + 14;
    const h = lines.length * LINE + 8;
    const x = clamp(hovered.b.x - w / 2, plot.x0 + 2, plot.x1 - w - 2);
    const above = hovered.b.y - hovered.b.r - 6 - h;
    const y = above >= plot.y0 + 2 ? above : hovered.b.y + hovered.b.r + 6;
    return (
      <g pointerEvents="none">
        <rect x={x} y={y} width={w} height={h} rx="5" fill="#ffffff" stroke="#94a3b8" />
        <text x={x + w / 2} y={y + 4 + FONT - 1} textAnchor="middle" fontSize={FONT} fontWeight="700" fill="#0f172a">
          {lines.map((line, i) => <tspan key={i} x={x + w / 2} dy={i === 0 ? 0 : LINE}>{line}</tspan>)}
        </text>
      </g>
    );
  })();

  return (
    <>
      <div ref={attachBox} className="w-full">
        <svg
          ref={svgRef}
          width={W} height={H} viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block h-auto max-w-full select-none"
          role="img"
          aria-label={`優先排序矩陣，共 ${layout.length} 個機會；名次與分數請見排序表`}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={endDrag}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={plot.x0} y={plot.y0} width={plot.x1 - plot.x0} height={plot.y1 - plot.y0} rx="8" />
            </clipPath>
          </defs>

          {/* 象限底色＋格線 */}
          <g clipPath={`url(#${clipId})`}>
            {quads.map((q) => (q.w > 0 && q.h > 0 ? (
              <rect key={q.key} x={q.x} y={q.y} width={q.w} height={q.h} fill={QUAD_STYLE[q.key].tint} />
            ) : null))}
            {axisTicks(domain.x).map((t) => (
              <line key={`gx${t}`} x1={scale.x(t)} y1={plot.y0} x2={scale.x(t)} y2={plot.y1} stroke="#0f172a" strokeOpacity="0.06" />
            ))}
            {axisTicks(domain.y).map((t) => (
              <line key={`gy${t}`} x1={plot.x0} y1={scale.y(t)} x2={plot.x1} y2={scale.y(t)} stroke="#0f172a" strokeOpacity="0.06" />
            ))}
          </g>
          <rect x={plot.x0} y={plot.y0} width={plot.x1 - plot.x0} height={plot.y1 - plot.y0} rx="8" fill="none" stroke="#cbd5e1" />

          {/* 象限標題：該象限放得下才顯示 */}
          {captions.map((c) => {
            const q = quadSize[c.key];
            if (q.w < c.w + 14 || q.h < c.h + 12) return null;
            return (
              <text key={c.key} x={c.right ? c.x + c.w : c.x} y={c.y + FONT + 1} textAnchor={c.right ? 'end' : 'start'}
                fontSize={FONT} fontWeight="700" fill={QUAD_STYLE[c.key].text} pointerEvents="none">
                {QUADRANTS[c.key].label}
              </text>
            );
          })}

          {/* 刻度與軸名 */}
          {axisTicks(domain.x).map((t) => (
            <text key={`tx${t}`} x={scale.x(t)} y={plot.y1 + 14} textAnchor="middle" fontSize="10" fill="#64748b">{fmtTick(t)}</text>
          ))}
          {axisTicks(domain.y).map((t) => (
            <text key={`ty${t}`} x={plot.x0 - 6} y={scale.y(t) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{fmtTick(t)}</text>
          ))}
          <text x={plot.x1} y={H - 8} textAnchor="end" fontSize={FONT} fill="#475569">
            執行難易度（③達成路徑 · ④取勝之道）→ 易
          </text>
          <text x={12} y={plot.y0} textAnchor="end" fontSize={FONT} fill="#475569" transform={`rotate(-90 12 ${plot.y0})`}>
            機會吸引力（①市場規模&競爭 · ②操作潛力）→ 高
          </text>

          {/* 分隔線（十字）：看得到的細虛線＋看不到的寬觸控區 */}
          <line x1={divX} y1={plot.y0} x2={divX} y2={plot.y1} stroke="#6366f1" strokeWidth="1.75" strokeDasharray="6 4" pointerEvents="none" />
          <line x1={plot.x0} y1={divY} x2={plot.x1} y2={divY} stroke="#6366f1" strokeWidth="1.75" strokeDasharray="6 4" pointerEvents="none" />

          {/* 引線（畫在泡泡下面） */}
          {layout.map((it) => (it.label.leader && !it.label.hidden ? (
            <line key={`ld${it.o.id}`} x1={it.label.leader.x1} y1={it.label.leader.y1} x2={it.label.leader.x2} y2={it.label.leader.y2}
              stroke="#64748b" strokeOpacity={hoverId === it.o.id ? 0.9 : 0.55} strokeWidth="1" pointerEvents="none" />
          ) : null))}

          {editable && (
            <>
              <line x1={divX} y1={plot.y0} x2={divX} y2={plot.y1} stroke="transparent" strokeWidth="36"
                style={{ cursor: 'ew-resize', touchAction: 'none' }} onPointerDown={startDrag('x')} />
              <line x1={plot.x0} y1={divY} x2={plot.x1} y2={divY} stroke="transparent" strokeWidth="36"
                style={{ cursor: 'ns-resize', touchAction: 'none' }} onPointerDown={startDrag('y')} />
              {/* 握把：提示這兩條線可以拖 */}
              <circle cx={divX} cy={plot.y0} r="5" fill="#6366f1" stroke="#ffffff" strokeWidth="2" pointerEvents="none" />
              <circle cx={plot.x1} cy={divY} r="5" fill="#6366f1" stroke="#ffffff" strokeWidth="2" pointerEvents="none" />
            </>
          )}

          {/* 泡泡：內含排序表名次 */}
          {drawOrder.map((it) => {
            const { o, b } = it;
            const axes = o.lastAggregate.axes;
            const q = quadrantOf(axes, dividers);
            const st = QUAD_STYLE[q.key];
            const inShort = !!o.shortlist?.included;
            const isHover = hoverId === o.id;
            const rank = rankOf[o.id];
            return (
              <g key={o.id} style={{ cursor: editable ? 'pointer' : 'default' }}
                onMouseEnter={() => onHover(o.id)} onMouseLeave={() => onHover(null)}
                onClick={() => onToggle(o)}>
                <title>{`#${rank} ${nameOf(o)}｜吸引力 ${axes.y}・難易度 ${axes.x}｜總分 ${o.lastAggregate.total}｜${q.short}${inShort ? '｜已入短名單' : ''}`}</title>
                {/* 觸控熱區：泡泡直徑不足 36px 時補一個透明圓（不改外觀），手指才點得到 */}
                {b.r < 18 && <circle cx={b.x} cy={b.y} r={18} fill="transparent" />}
                <circle cx={b.x} cy={b.y} r={b.r} fill="#ffffff" />
                <circle cx={b.x} cy={b.y} r={b.r}
                  fill={st.fill} fillOpacity={isHover ? 0.5 : 0.26}
                  stroke={inShort ? '#4338ca' : st.fill} strokeWidth={inShort ? 3 : 1.5} />
                <text x={b.x} y={b.y} textAnchor="middle" dominantBaseline="central"
                  fontSize={b.r < 11 ? 9 : 10.5} fontWeight="700" fill={st.ink} pointerEvents="none">
                  {rank}
                </text>
                {checkGr3(o.opportunityName).flagged && (
                  <circle cx={b.x + b.r * 0.72} cy={b.y - b.r * 0.72} r={5} fill="#dc2626" stroke="#ffffff" strokeWidth="1.5" />
                )}
              </g>
            );
          })}

          {/* 名稱（最上層，白色描邊讓字壓在線上仍可讀） */}
          {layout.map((it) => (it.label.hidden ? null : (
            <g key={`lb${it.o.id}`}>{labelText(it, hoverId === it.o.id)}</g>
          )))}
          {hoverTag}
        </svg>
      </div>
      {(hiddenCount > 0 || shortenedCount > 0 || moved) && (
        <p className="mt-1 text-center text-[11px] leading-relaxed text-slate-500">
          {moved && '座標相同或太近的泡泡已略微錯開，精確分數以排序表為準。'}
          {(hiddenCount > 0 || shortenedCount > 0)
            && `空間不足：${[shortenedCount > 0 ? `${shortenedCount} 個名稱縮短` : '', hiddenCount > 0 ? `${hiddenCount} 個未標示` : ''].filter(Boolean).join('、')}，完整名稱請以泡泡內的名次對照排序表。`}
        </p>
      )}
    </>
  );
}
