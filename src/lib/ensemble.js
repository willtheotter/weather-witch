// Turning ensemble members into ranges and probabilities.

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

/** Member arrays for a variable: the control run first, then member01, 02… */
export function membersOf(block, variable) {
  if (!block) return [];
  const pattern = new RegExp(`^${variable}(?:_member(\\d+))?$`);
  return Object.keys(block)
    .map((key) => ({ key, match: pattern.exec(key) }))
    .filter((x) => x.match)
    .sort((a, b) => Number(a.match[1] ?? 0) - Number(b.match[1] ?? 0))
    .map((x) => block[x.key]);
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function spread(values) {
  const sorted = values.filter(isNum).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return {
    min: sorted[0],
    p10: quantile(sorted, 0.1),
    p25: quantile(sorted, 0.25),
    p50: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p90: quantile(sorted, 0.9),
    max: sorted[sorted.length - 1],
    values: sorted,
  };
}

export function chanceAtLeast(values, threshold) {
  const valid = (values ?? []).filter(isNum);
  return valid.length ? valid.filter((v) => v >= threshold).length / valid.length : null;
}

export function chanceAtMost(values, threshold) {
  const valid = (values ?? []).filter(isNum);
  return valid.length ? valid.filter((v) => v <= threshold).length / valid.length : null;
}

/** Fallback when the API has no daily ensemble: aggregate hourly members by local date. */
export function hourlyMembersToDaily(hourly) {
  const dates = [...new Set(hourly.time.map((t) => t.slice(0, 10)))];
  const index = new Map(dates.map((d, i) => [d, i]));
  const out = { time: dates };
  const temps = membersOf(hourly, 'temperature_2m');
  const rains = membersOf(hourly, 'precipitation');
  temps.forEach((series, m) => {
    const max = dates.map(() => -Infinity);
    const min = dates.map(() => Infinity);
    series.forEach((v, h) => {
      if (!isNum(v)) return;
      const i = index.get(hourly.time[h].slice(0, 10));
      max[i] = Math.max(max[i], v);
      min[i] = Math.min(min[i], v);
    });
    const suffix = m === 0 ? '' : `_member${String(m).padStart(2, '0')}`;
    out[`temperature_2m_max${suffix}`] = max.map((v) => (Number.isFinite(v) ? v : null));
    out[`temperature_2m_min${suffix}`] = min.map((v) => (Number.isFinite(v) ? v : null));
  });
  rains.forEach((series, m) => {
    const sum = dates.map(() => 0);
    series.forEach((v, h) => {
      if (isNum(v)) sum[index.get(hourly.time[h].slice(0, 10))] += v;
    });
    const suffix = m === 0 ? '' : `_member${String(m).padStart(2, '0')}`;
    out[`precipitation_sum${suffix}`] = sum;
  });
  return out;
}

/** Per-day distributions of high, low and rain across members. */
export function dailyEnsemble(data) {
  const d = data?.daily;
  if (!d) return [];
  const highs = membersOf(d, 'temperature_2m_max');
  const lows = membersOf(d, 'temperature_2m_min');
  const rains = membersOf(d, 'precipitation_sum');
  return d.time.map((date, i) => ({
    date,
    members: highs.filter((m) => isNum(m[i])).length,
    high: spread(highs.map((m) => m[i])),
    low: spread(lows.map((m) => m[i])),
    rain: spread(rains.map((m) => m[i])),
  }));
}

/**
 * Chance of a Santa Ana day for each of the next days: the share of members
 * with 3+ hours of offshore (N–E) wind, gusts 25+ mph (or sustained 15+ mph
 * if gusts are missing) and humidity at or below 30%.
 */
export function santaAnaOdds(data) {
  const h = data?.hourly;
  if (!h) return [];
  const dirs = membersOf(h, 'wind_direction_10m');
  const gusts = membersOf(h, 'wind_gusts_10m');
  const speeds = membersOf(h, 'wind_speed_10m');
  const rh = membersOf(h, 'relative_humidity_2m');
  const useGusts = gusts.length === dirs.length && gusts.length > 0;
  const memberCount = Math.min(dirs.length, rh.length, useGusts ? gusts.length : speeds.length);
  if (!memberCount) return [];

  const dates = [...new Set(h.time.map((t) => t.slice(0, 10)))];
  const counts = dates.map(() => new Array(memberCount).fill(0));
  const dateIndex = new Map(dates.map((d, i) => [d, i]));
  h.time.forEach((t, k) => {
    const i = dateIndex.get(t.slice(0, 10));
    for (let m = 0; m < memberCount; m++) {
      const dir = dirs[m][k];
      const wind = useGusts ? gusts[m][k] : speeds[m][k];
      const strong = useGusts ? wind >= 25 : wind >= 15;
      if (isNum(dir) && dir >= 0 && dir <= 100 && strong && rh[m][k] <= 30) counts[i][m] += 1;
    }
  });
  return dates.map((date, i) => ({
    date,
    probability: counts[i].filter((c) => c >= 3).length / memberCount,
    members: memberCount,
  }));
}
