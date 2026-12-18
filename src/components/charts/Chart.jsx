import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import './charts.css';
import { axisRange, categoryTicks, formatValue, stackTotals, tableOf, toAligned, valueOf, xUnit } from './chartModel.js';

/**
 * One chart, drawn on canvas by uPlot, with an accessible table of the same
 * numbers. The canvas is hidden from screen readers; they get the table,
 * which sighted readers can open with the Table button. The height is
 * reserved before anything draws, so the page never jumps.
 *
 *   rows     the data, one object per x position
 *   x        { key | value(row, i), type: 'index' (default) | 'number' | 'time' (epoch ms),
 *              tick(row|value, i) axis label, format(row, i) table and tooltip text,
 *              every, minGap, at(row, i, rows) to place ticks, label, min, max }
 *   y, y2    { min, max (number, or a function of the data extreme), unit,
 *              tick(v), hide, width }
 *   series   [{ key | value(row, i), label, type: 'line' | 'area' | 'bars' |
 *              'points' | 'band', color, axis: 'y' | 'y2', width, dash,
 *              opacity, smooth, step, base, stack (bars with the same name pile up),
 *              colorOf(row, i), sizeOf(row, i),
 *              lowKey | low(row, i) for bands, connect (bridge gaps), format(v, row, i), unit, hideInTable }]
 *   refs     { hLines: [{ y, axis, color, dash, label }], vLines: [{ x, color, dash, label }],
 *              hBands: [{ from, to, axis, color, opacity }], vBands: [{ from, to, color, opacity }] }
 *   tooltip  (row, i) => content; default lists every series
 *   onHover  (i | null) => void;  onSelect (i) => void;  highlight: index to mark, highlightColor
 *   colors   theme colors ({ mist, line, night, moonlight })
 */
export default function Chart({
  rows,
  x = {},
  y = {},
  y2,
  series,
  refs = {},
  height = 240,
  title,
  colors = {},
  tooltip,
  onHover,
  onSelect,
  highlight = null,
  highlightColor,
  className = '',
  table = true,
}) {
  const holder = useRef(null);
  const tipEl = useRef(null);
  const plot = useRef(null);
  const latest = useRef({});
  const [hover, setHover] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();

  latest.current = { rows, x, y, y2, series, refs, tooltip, onHover, onSelect, highlight, highlightColor, colors };

  // Everything that changes the drawing, as one string: rebuild only when it changes,
  // so a parent re-rendering with equal data (new arrays, same numbers) doesn't reset hover.
  const model = useMemo(() => {
    const data = toAligned(rows, x, series);
    const cols = (axis) => series.map((s, i) => ((s.axis ?? 'y') === axis ? [data[i + 1], ...(s.type === 'band' ? [data[1 + series.length + series.filter((b) => b.type === 'band').indexOf(s)]] : [])] : [])).flat();
    const refY = (axis) => [
      ...(refs.hLines ?? []).filter((l) => (l.axis ?? 'y') === axis).map((l) => [l.y]),
      ...(refs.hBands ?? []).filter((b) => (b.axis ?? 'y') === axis && b.includeInRange).map((b) => [b.from, b.to]),
    ];
    // Stacked bars reach their column totals.
    const stacks = (axis) => stackTotals(series, data, rows.length, axis);
    const ranges = {
      y: axisRange(y, [...cols('y'), ...stacks('y'), ...refY('y').filter((r) => r.every(Number.isFinite))]),
      y2: y2 ? axisRange(y2, [...cols('y2'), ...stacks('y2')]) : null,
    };
    const shape = {
      data,
      ranges,
      height,
      x: { type: x.type, min: x.min, max: x.max, every: x.every, g: x.minGap, at: Boolean(x.at) },
      series: series.map((s) => ({ t: s.type, k: s.stack, c: s.color, a: s.axis, w: s.width, d: s.dash, o: s.opacity, sm: s.smooth, st: s.step, b: s.base, pc: s.colorOf ? rows.map((r, i) => s.colorOf(r, i)) : null, ps: s.sizeOf ? rows.map((r, i) => s.sizeOf(r, i)) : null })),
      refs,
      colors,
      hideY: y.hide,
      y2: y2 ? { hide: y2.hide } : null,
    };
    return { data, ranges, key: JSON.stringify(shape) };
     
  }, [rows, series, x, y, y2, refs, height, colors]);

  useLayoutEffect(() => {
    const el = holder.current;
    if (!el) return undefined;
    const u = new uPlot(options(latest, model, el.clientWidth || 300, height, setHover), model.data, el);
    plot.current = u;
    const click = () => {
      const i = u.cursor.idx;
      if (i !== null && i !== undefined) latest.current.onSelect?.(i);
    };
    u.over.addEventListener('click', click);
    if (latest.current.onSelect) u.over.style.cursor = 'pointer';
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w && w !== u.width) u.setSize({ width: w, height });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      u.over.removeEventListener('click', click);
      u.destroy();
      plot.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.key]);

  // An outside marker (say, the map's time) only needs a redraw.
  useEffect(() => {
    plot.current?.redraw(false, false);
  }, [highlight, highlightColor]);

  const { head, body } = useMemo(() => tableOf(rows, x, series), [rows, x, series]);
  const u = plot.current;
  const tipRow = hover !== null ? rows[hover] : null;
  const anchor = u && tipRow ? u.valToPos(model.data[0][hover], 'x') + u.over.offsetLeft : null;
  // Beside the cursor (right of it in the left half, left of it in the right half), kept inside the chart.
  useLayoutEffect(() => {
    const el = tipEl.current;
    if (!el || anchor === null) return;
    const box = el.parentElement.clientWidth;
    const w = el.offsetWidth;
    const want = anchor > box / 2 ? anchor - w - 12 : anchor + 12;
    el.style.left = `${Math.max(0, Math.min(box - w, want))}px`;
  });
  const tip =
    anchor === null ? null : (
      <div ref={tipEl} className="chart-tip" aria-hidden="true">
        {tooltip ? tooltip(tipRow, hover) : <DefaultTip row={tipRow} i={hover} x={x} series={series} />}
      </div>
    );

  return (
    <figure className={`chart wwchart ${className}`} aria-label={title}>
      <div className="wwchart-plot" style={{ height }} aria-hidden="true" onMouseLeave={() => setHover(null)}>
        <div ref={holder} />
        {tip}
      </div>
      {table && (
        <>
          <button type="button" className="link-button wwchart-table-toggle" aria-expanded={showTable} aria-controls={tableId} onClick={() => setShowTable((v) => !v)}>
            {showTable ? 'Hide table' : 'Table'}
          </button>
          <div id={tableId} className={showTable ? 'wwchart-table' : 'wwchart-table visually-hidden'}>
            <table>
              {title && <caption>{title}</caption>}
              <thead>
                <tr>
                  {head.map((h, i) => (
                    <th key={i} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </figure>
  );
}

function DefaultTip({ row, i, x, series }) {
  return (
    <>
      <strong>{x.format ? x.format(row, i) : String(x.value ? x.value(row, i) : row[x.key] ?? '')}</strong>
      {series
        .filter((s) => !s.hideInTooltip)
        .map((s) => {
          const v = valueOf(s, row, i);
          if (v === null) return null;
          const color = s.colorOf ? s.colorOf(row, i) : s.color;
          const low = s.type === 'band' ? (s.low ? s.low(row, i) : row[s.lowKey]) : null;
          return (
            <span key={s.key ?? s.label} className="chart-tip-row">
              <span className="key-swatch" style={{ background: color }} />
              {s.label ? `${s.label}: ` : ''}
              {low !== null && low !== undefined ? `${formatValue(s, low, row, i)} to ` : ''}
              {formatValue(s, v, row, i)}
            </span>
          );
        })}
    </>
  );
}

/** A CSS color with alpha, for canvas fills (hex and rgb() forms; others pass through). */
export function withAlpha(color, alpha) {
  if (!color) return `rgba(128,128,128,${alpha})`;
  const c = color.trim();
  let m = /^#([0-9a-f]{3,4})$/i.exec(c);
  if (m) {
    const [r, g, b] = m[1].split('').map((h) => parseInt(h + h, 16));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
  if (m) {
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(c);
  if (m) {
    const [r, g, b] = m[1].split(/[\s,/]+/).filter(Boolean);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return c;
}

function options(latest, model, width, height, setHover) {
  const { rows, x, y, y2, series, colors } = latest.current;
  const px = uPlot.pxRatio;
  const n = rows.length;
  const hasBars = series.some((s) => s.type === 'bars');
  const font = '12px Inter, system-ui, sans-serif';
  const scaleOf = (s) => s.axis ?? 'y';

  const uSeries = [{}];
  const bands = [];
  const lowSeries = [];
  series.forEach((s, k) => {
    const scale = scaleOf(s);
    const base = { label: s.label ?? s.key, scale, stroke: s.color, width: s.width ?? 2, dash: s.dash, points: { show: false }, spanGaps: Boolean(s.connect) };
    if (s.type === 'bars' || s.type === 'points') {
      uSeries.push({ ...base, paths: () => null, width: 0 });
    } else if (s.type === 'band') {
      const lowIdx = 1 + series.length + lowSeries.length;
      lowSeries.push({ ...base, width: s.edgeWidth ?? 0, label: `${base.label} low` });
      uSeries.push({ ...base, width: s.edgeWidth ?? 0 });
      bands.push({ series: [k + 1, lowIdx], fill: withAlpha(s.color, s.opacity ?? 0.25) });
    } else {
      const paths = s.smooth ? uPlot.paths.spline() : s.step ? uPlot.paths.stepped({ align: 1 }) : undefined;
      // A line through a single row draws nothing, so one row shows as a dot.
      const line = { ...base, ...(paths ? { paths } : {}), points: n === 1 ? { show: true, size: 9, fill: s.color, stroke: s.color } : { show: false } };
      if (s.type === 'area') {
        line.fill = withAlpha(s.color, s.opacity ?? 0.25);
        line.fillTo = (u) => (typeof s.base === 'number' ? s.base : u.scales[scale].min);
      }
      uSeries.push(line);
    }
  });
  uSeries.push(...lowSeries);

  const continuous = x.type === 'number' || x.type === 'time';
  const xRange = continuous
      ? (u, lo, hi) => {
          // Dots sit on the data's first and last x: leave room so they aren't cut in half.
          const pad = series.some((s) => s.type === 'points') ? Math.max((hi - lo) * 0.03, 0.5) : 0;
          return [x.min !== undefined ? xUnit(x, x.min) : lo - pad, x.max !== undefined ? xUnit(x, x.max) : hi + pad];
        }
      : () => (hasBars ? [-0.5, Math.max(0.5, n - 0.5)] : [0, Math.max(1, n - 1)]);

  const yAxis = (spec, side) => ({
    scale: side ? 'y2' : 'y',
    side: side ? 1 : 3,
    show: !spec.hide,
    stroke: colors.mist,
    font,
    size: spec.width ?? (side ? 40 : 44),
    gap: 4,
    ticks: { show: false },
    grid: side ? { show: false } : { stroke: colors.line, width: 1 },
    values: (u, splits) => splits.map((v) => (spec.tick ? spec.tick(v) : `${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : +v.toFixed(2)}${spec.unit ?? ''}`)),
  });

  return {
    width,
    height,
    legend: { show: false },
    padding: [8, y2 && !y2.hide ? 4 : 12, 0, 0],
    cursor: {
      y: false,
      drag: { x: false, y: false, setScale: false },
      points: { size: 7, width: 2, fill: colors.night, stroke: (u, i) => series[i - 1]?.color ?? colors.mist },
    },
    scales: {
      x: { time: x.type === 'time', range: xRange },
      y: { range: () => model.ranges.y },
      ...(model.ranges.y2 ? { y2: { range: () => model.ranges.y2 } } : {}),
    },
    bands,
    series: uSeries,
    axes: [
      {
        stroke: colors.mist,
        font,
        size: 28,
        gap: 4,
        ticks: { show: false },
        grid: { show: false },
        ...(x.type === 'time'
          ? {
              space: x.minGap ?? 56,
              // A day-level label on 12-hour ticks would repeat: show each label once.
              // and never closer than minGap to the last one shown.
              values: (u, splits) => {
                let last = null;
                let lastAt = -Infinity;
                return splits.map((v) => {
                  const label = x.tick ? x.tick(v * 1000) : new Date(v * 1000).toLocaleDateString();
                  const at = u.valToPos(v, 'x');
                  if (label === last || at - lastAt < (x.minGap ?? 56)) return '';
                  last = label;
                  lastAt = at;
                  return label;
                });
              },
            }
          : x.type === 'number'
          ? { values: (u, splits) => splits.map((v) => (x.tick ? x.tick(v) : v)) }
          : {
              splits: (u) => categoryTicks(n, u.bbox.width / px, x, rows),
              values: (u, splits) => splits.map((i) => (x.tick ? x.tick(rows[i], i) : x.format ? x.format(rows[i], i) : i)),
            }),
      },
      yAxis(y, false),
      ...(y2 ? [yAxis(y2, true)] : []),
    ],
    hooks: {
      setCursor: [
        (u) => {
          const i = u.cursor.idx ?? null;
          setHover(i);
          latest.current.onHover?.(i);
        },
      ],
      drawAxes: [(u) => drawUnder(u, latest.current, px)],
      draw: [(u) => drawOver(u, latest.current, px)],
    },
  };
}

/** Reference bands and lines, then bars: under the lines and areas. */
function drawUnder(u, { rows, x, series, refs }, px) {
  const xr = (v) => xUnit(x, v);
  const ctx = u.ctx;
  const { left, top, width, height } = u.bbox;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  const yPos = (v, axis = 'y') => u.valToPos(v, axis, true);
  const xPos = (v) => u.valToPos(v, 'x', true);

  for (const b of refs.hBands ?? []) {
    const a = yPos(b.from, b.axis);
    const z = yPos(b.to, b.axis);
    ctx.fillStyle = withAlpha(b.color, b.opacity ?? 0.1);
    ctx.fillRect(left, Math.min(a, z), width, Math.abs(z - a));
  }
  for (const b of refs.vBands ?? []) {
    const a = xPos(xr(b.from));
    const z = xPos(xr(b.to));
    ctx.fillStyle = withAlpha(b.color, b.opacity ?? 0.1);
    ctx.fillRect(Math.min(a, z), top, Math.abs(z - a), height);
  }
  for (const l of refs.hLines ?? []) {
    const py = Math.round(yPos(l.y, l.axis)) + 0.5;
    line(ctx, left, py, left + width, py, l, px);
  }
  for (const l of refs.vLines ?? []) {
    const p = Math.round(xPos(xr(l.x))) + 0.5;
    line(ctx, p, top, p, top + height, l, px);
  }

  // Bars: side by side when there are several bar series; series sharing a `stack` name pile up in one slot.
  const bars = series.map((s, k) => ({ s, k })).filter(({ s }) => s.type === 'bars');
  if (bars.length) {
    const slots = [];
    for (const b of bars) {
      const slot = b.s.stack ? slots.find((g) => g.stack === b.s.stack) : null;
      if (slot) slot.members.push(b);
      else slots.push({ stack: b.s.stack ?? null, members: [b] });
    }
    const slotWidth = x.type === 'number' || x.type === 'time' ? width / Math.max(1, rows.length) : Math.abs(xPos(1) - xPos(0));
    const group = Math.min(slotWidth * 0.78, 48 * px);
    const each = group / slots.length;
    const gap = each > 3 * px ? px : 0;
    slots.forEach(({ members }, g) => {
      const below = new Map(); // running stack height per index
      for (const { s, k } of members) {
        const scale = s.axis ?? 'y';
        const min = u.scales[scale].min;
        const max = u.scales[scale].max;
        const base = typeof s.base === 'number' ? s.base : min <= 0 && max >= 0 ? 0 : min;
        const ys = u.data[k + 1];
        ctx.globalAlpha = s.opacity ?? 1;
        for (let i = 0; i < ys.length; i++) {
          const v = ys[i];
          if (v === null) continue;
          const from = s.stack ? (below.get(i) ?? base) : base;
          const to = s.stack ? from + v : v;
          if (s.stack) below.set(i, to);
          const a = yPos(from, scale);
          const z = yPos(to, scale);
          ctx.fillStyle = s.colorOf ? s.colorOf(rows[i], i) : s.color;
          const bx = xPos(u.data[0][i]) - group / 2 + g * each + gap / 2;
          ctx.fillRect(bx, Math.min(a, z), Math.max(px, each - gap), Math.max(s.stack && v === 0 ? 0 : px, Math.abs(z - a)));
        }
        ctx.globalAlpha = 1;
      }
    });
  }
  ctx.restore();
}

/** Points, reference-line labels (on a backing so dots can't hide them), then the outside marker. */
function drawOver(u, { rows, x, series, highlight, highlightColor, colors, refs }, px) {
  const ctx = u.ctx;
  const { left, top, width, height } = u.bbox;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  series.forEach((s, k) => {
    if (s.type !== 'points') return;
    const scale = s.axis ?? 'y';
    const ys = u.data[k + 1];
    ctx.globalAlpha = s.opacity ?? 0.85;
    for (let i = 0; i < ys.length; i++) {
      const v = ys[i];
      const xv = u.data[0][i];
      if (v === null || xv === null) continue;
      const r = (s.sizeOf ? s.sizeOf(rows[i], i) : 3) * px;
      ctx.beginPath();
      ctx.arc(u.valToPos(xv, 'x', true), u.valToPos(v, scale, true), r, 0, Math.PI * 2);
      ctx.fillStyle = s.colorOf ? s.colorOf(rows[i], i) : s.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  ctx.font = `${11 * px}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  const label = (text, x, y, color, align) => {
    const w = ctx.measureText(text).width;
    const h = 15 * px;
    const bx = align === 'right' ? x - w - 6 * px : x;
    ctx.fillStyle = withAlpha(colors.night ?? '#000', 0.8);
    ctx.fillRect(bx, y - h / 2, w + 6 * px, h);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(text, bx + 3 * px, y);
  };
  for (const l of refs.hLines ?? []) {
    if (l.label) label(l.label, left + width - 2 * px, Math.round(u.valToPos(l.y, l.axis ?? 'y', true)) - 9 * px, l.color, 'right');
  }
  for (const l of refs.vLines ?? []) {
    if (l.label) label(l.label, Math.round(u.valToPos(xUnit(x, l.x), 'x', true)) + 3 * px, top + 9 * px, l.color, 'left');
  }
  if (highlight !== null && highlight !== undefined && u.data[0][highlight] !== undefined) {
    const p = Math.round(u.valToPos(u.data[0][highlight], 'x', true)) + 0.5;
    line(ctx, p, top, p, top + height, { color: highlightColor ?? colors.moonlight ?? colors.mist, width: highlightColor ? 2 : 1.5 }, px);
  }
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2, spec, px) {
  ctx.beginPath();
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = (spec.width ?? 1) * px;
  ctx.setLineDash(spec.dash ? spec.dash.map((d) => d * px) : []);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
}
