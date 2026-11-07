// "3rd wettest day since 1940": ranks for an event's peaks within the record
// at the event's own location (fixed units: °C, mm, km/h).

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function ordinal(n) {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

const rankAmong = (values, peak, higherIsMore = true) =>
  1 + values.filter((v) => isNum(v) && (higherIsMore ? v > peak : v < peak)).length;

/** Rank of a multi-day total, counting only non-overlapping windows. */
export function windowRank(record, total, length) {
  const sums = [];
  let running = 0;
  for (let i = 0; i < record.precip.length; i++) {
    running += isNum(record.precip[i]) ? record.precip[i] : 0;
    if (i >= length) running -= isNum(record.precip[i - length]) ? record.precip[i - length] : 0;
    if (i >= length - 1) sums.push({ end: i, sum: running });
  }
  sums.sort((a, b) => b.sum - a.sum);
  const picked = [];
  for (const s of sums) {
    if (s.sum <= total + 1e-9) break;
    if (picked.every((p) => Math.abs(p - s.end) >= length)) picked.push(s.end);
  }
  return picked.length + 1;
}

/**
 * Returns facts like { kind: 'wettest-day', rank, value, date, scope }.
 * Only notable ranks are kept, so ordinary days don't get a badge.
 */
export function eventRanks(record, start, end) {
  if (!record) return [];
  const idx = record.dates.map((d, i) => (d >= start && d <= end ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return [];
  const firstYear = Number(record.dates[0].slice(0, 4));
  const facts = [];
  const peakIndex = (field, highest = true) =>
    idx.filter((i) => isNum(record[field][i])).reduce((best, i) => (best === null || (highest ? record[field][i] > record[field][best] : record[field][i] < record[field][best]) ? i : best), null);

  const hot = peakIndex('tmax');
  if (hot !== null) {
    const month = Number(record.dates[hot].slice(5, 7));
    const sameMonth = record.tmax.filter((_, i) => Number(record.dates[i].slice(5, 7)) === month);
    const rank = rankAmong(sameMonth, record.tmax[hot]);
    if (rank <= 25) facts.push({ kind: 'hottest', rank, value: record.tmax[hot], date: record.dates[hot], scope: `${MONTHS[month - 1]} day` });
  }

  const cold = peakIndex('tmin', false);
  if (cold !== null) {
    const month = Number(record.dates[cold].slice(5, 7));
    const sameMonth = record.tmin.filter((_, i) => Number(record.dates[i].slice(5, 7)) === month);
    const rank = rankAmong(sameMonth, record.tmin[cold], false);
    if (rank <= 25) facts.push({ kind: 'coldest', rank, value: record.tmin[cold], date: record.dates[cold], scope: `${MONTHS[month - 1]} night` });
  }

  const wet = peakIndex('precip');
  if (wet !== null && record.precip[wet] >= 1) {
    const rank = rankAmong(record.precip, record.precip[wet]);
    if (rank <= 100) facts.push({ kind: 'wettest', rank, value: record.precip[wet], date: record.dates[wet], scope: 'day' });
  }

  const total = idx.reduce((s, i) => s + (isNum(record.precip[i]) ? record.precip[i] : 0), 0);
  if (idx.length > 1 && total >= 5) {
    const rank = windowRank(record, total, idx.length);
    if (rank <= 50) facts.push({ kind: 'wettest-span', rank, value: total, scope: `${idx.length}-day stretch` });
  }

  if (record.gust?.some(isNum)) {
    const windy = peakIndex('gust');
    if (windy !== null) {
      const rank = rankAmong(record.gust, record.gust[windy]);
      if (rank <= 50) facts.push({ kind: 'windiest', rank, value: record.gust[windy], date: record.dates[windy], scope: 'day' });
    }
  }
  return facts.map((f) => ({ ...f, firstYear }));
}
