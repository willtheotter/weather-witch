// Automatic extremes for any place, from the daily record since 1940
// (fixed units: °C, mm, km/h). No curation needed.

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

/** Top n days for a field, at least `separation` days apart so one heat wave can't fill the list. */
export function topDays(record, field, { n = 10, highest = true, separation = 7 } = {}) {
  const values = record[field];
  const order = values.map((_, i) => i).filter((i) => isNum(values[i]));
  order.sort((a, b) => (highest ? values[b] - values[a] : values[a] - values[b]));
  const picked = [];
  for (const i of order) {
    if (picked.every((j) => Math.abs(j - i) >= separation)) picked.push(i);
    if (picked.length === n) break;
  }
  return picked.map((i, k) => ({ rank: k + 1, date: record.dates[i], value: values[i], index: i }));
}

/** Runs of consecutive days passing `test`, longest first. */
export function streaks(record, test, { n = 5, minLength = 2 } = {}) {
  const out = [];
  let start = -1;
  for (let i = 0; i <= record.dates.length; i++) {
    const ok = i < record.dates.length && test(i);
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) {
      if (i - start >= minLength) out.push({ startIndex: start, endIndex: i - 1, length: i - start });
      start = -1;
    }
  }
  return out
    .sort((a, b) => b.length - a.length || b.startIndex - a.startIndex)
    .slice(0, n)
    .map((s, k) => ({ ...s, rank: k + 1, start: record.dates[s.startIndex], end: record.dates[s.endIndex] }));
}

/** Multi-day storms: runs of wet days ranked by total rain. */
export function wettestStorms(record, { n = 10, wetMm = 1 } = {}) {
  const runs = streaks(record, (i) => isNum(record.precip[i]) && record.precip[i] >= wetMm, { n: Infinity, minLength: 1 });
  return runs
    .map((r) => {
      let total = 0;
      for (let i = r.startIndex; i <= r.endIndex; i++) total += record.precip[i];
      return { ...r, total };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, n)
    .map((r, k) => ({ ...r, rank: k + 1 }));
}

export function percentileValue(values, q) {
  const sorted = values.filter(isNum).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) * q)] : null;
}

export function findExtremes(record) {
  if (!record?.dates?.length) return null;
  const heatLine = percentileValue(record.tmax, 0.975);
  return {
    firstYear: Number(record.dates[0].slice(0, 4)),
    hottestDays: topDays(record, 'tmax'),
    coldestNights: topDays(record, 'tmin', { highest: false }),
    wettestDays: topDays(record, 'precip'),
    windiestDays: record.gust?.some(isNum) ? topDays(record, 'gust') : [],
    wettestStorms: wettestStorms(record),
    heatWaves: {
      threshold: heatLine,
      list: streaks(record, (i) => isNum(record.tmax[i]) && record.tmax[i] >= heatLine, { n: 8, minLength: 3 }),
    },
    drySpells: streaks(record, (i) => isNum(record.precip[i]) && record.precip[i] < 1, { n: 6, minLength: 30 }),
  };
}
