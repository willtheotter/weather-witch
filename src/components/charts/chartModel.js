// The pure half of <Chart>: turns rows and a declarative spec into what uPlot
// and the table fallback need. No DOM, so it's unit-tested on its own.

/** A number, or null for gaps (uPlot draws gaps for null). */
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The value of a series in a row: `key` names a field, or `value(row, i)` computes it. */
export const valueOf = (s, row, i) => num(s.value ? s.value(row, i) : row?.[s.key]);

/** x positions: row indexes for category charts, a numeric field, or epoch ms ('time', in seconds for uPlot). */
export function xValues(rows, x = {}) {
  if (x.type === 'number' || x.type === 'time') {
    const k = x.type === 'time' ? 1000 : 1;
    return rows.map((r, i) => {
      const v = num(x.value ? x.value(r, i) : r[x.key]);
      return v === null ? null : v / k;
    });
  }
  return rows.map((_, i) => i);
}

/** A reference x (row index, number, or epoch ms) in the chart's x units. */
export const xUnit = (x = {}, v) => (x.type === 'time' ? v / 1000 : v);

/** uPlot's data: [x, ...one array per series]. Bands' lower edges come after, as hidden series. */
export function toAligned(rows, x, series) {
  const xs = xValues(rows, x);
  const ys = series.map((s) => rows.map((r, i) => valueOf(s, r, i)));
  const lows = series.filter((s) => s.type === 'band').map((s) => rows.map((r, i) => num(s.low ? s.low(r, i) : r[s.lowKey])));
  return [xs, ...ys, ...lows];
}

/**
 * Resolve one end of an axis range. `end` may be a number, 'auto' (or
 * undefined: leave it to the nice-number default), or a function of the data
 * extreme, like Recharts' domain functions.
 */
export function resolveEnd(end, dataValue, fallback) {
  if (typeof end === 'number') return end;
  if (typeof end === 'function') return dataValue === null || dataValue === undefined ? fallback : end(dataValue);
  return fallback;
}

/** Round a span out to "nice" numbers (1, 2, 2.5, 5 × 10^n steps), for axes with no explicit range. */
export function niceRange(min, max) {
  if (min === null || max === null || !Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    return [min - d, max + d];
  }
  const raw = (max - min) / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
}

/** Data extremes of the given series columns (skipping nulls). */
export function extent(columns) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const col of columns) {
    for (const v of col) {
      if (v === null) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  return lo === Infinity ? [null, null] : [lo, hi];
}

/** The range for one y axis, given its spec and the data on it. */
export function axisRange(spec = {}, columns) {
  const [lo, hi] = extent(columns);
  const [nlo, nhi] = niceRange(lo, hi);
  const min = resolveEnd(spec.min, lo, nlo);
  const max = resolveEnd(spec.max, hi, nhi);
  return max > min ? [min, max] : [min, min + 1];
}

/**
 * Which category indexes get a tick label: about one per `minGap` pixels, or
 * every `every` rows. With `at(row, i, rows)`, only rows it accepts (say,
 * each midnight), thinned to fit.
 */
export function categoryTicks(count, width, { every, minGap = 56, at } = {}, rows = []) {
  if (count <= 0) return [];
  if (at) {
    const marks = [];
    for (let i = 0; i < count; i++) if (at(rows[i], i, rows)) marks.push(i);
    const room = Math.max(1, Math.floor(width / minGap));
    const step = Math.max(1, Math.ceil(marks.length / room));
    return marks.filter((_, k) => k % step === 0);
  }
  const step = every ?? Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / minGap))));
  const out = [];
  for (let i = 0; i < count; i += step) out.push(i);
  return out;
}

/** Text for one value: the series' format, else rounded with its unit. */
export function formatValue(s, v, row, i) {
  if (v === null || v === undefined) return '–';
  if (s.format) return s.format(v, row, i);
  const r = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${r.toLocaleString()}${s.unit ?? ''}`;
}

/** Table fallback: a header row and one row per data point (bands show "low–high"). */
export function tableOf(rows, x, series) {
  const shown = series.filter((s) => !s.hideInTable);
  const head = [x.label ?? '', ...shown.map((s) => s.label ?? s.key)];
  const body = rows.map((row, i) => [
    x.format ? x.format(row, i) : String(x.value ? x.value(row, i) : row[x.key] ?? i),
    ...shown.map((s) => {
      const v = valueOf(s, row, i);
      if (s.type !== 'band') return formatValue(s, v, row, i);
      const low = num(s.low ? s.low(row, i) : row[s.lowKey]);
      return low === null || v === null ? '–' : `${formatValue(s, low, row, i)} to ${formatValue(s, v, row, i)}`;
    }),
  ]);
  return { head, body };
}

/** Per-row totals of each stack of bars on an axis (so the axis reaches the top of every stack). */
export function stackTotals(series, data, rowCount, axis = 'y') {
  const ids = [...new Set(series.filter((s) => s.stack && (s.axis ?? 'y') === axis).map((s) => s.stack))];
  return ids.map((id) =>
    Array.from({ length: rowCount }, (_, i) => series.reduce((sum, s, k) => (s.stack === id ? sum + (data[k + 1][i] ?? 0) : sum), 0))
  );
}
