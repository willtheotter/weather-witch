// Plain-language environmental science helpers.

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

// WHO 2021 air quality guidelines (24-hour means, ozone as a peak 8-hour mean).
export const POLLUTANTS = [
  {
    id: 'pm2_5',
    name: 'Fine particles (PM2.5)',
    guideline: 15,
    averaging: '24-hour',
    about: 'Smoke, exhaust and industrial haze. Small enough to reach deep into the lungs and bloodstream.',
  },
  {
    id: 'pm10',
    name: 'Coarse particles (PM10)',
    guideline: 45,
    averaging: '24-hour',
    about: 'Dust, sea salt, road wear and construction. Mostly irritates the nose, throat and upper airways.',
  },
  {
    id: 'ozone',
    name: 'Ozone (smog)',
    guideline: 100,
    averaging: 'peak 8-hour',
    about: 'Not emitted directly: sunlight cooks traffic and industrial fumes into ozone, so it peaks on hot, still afternoons.',
  },
  {
    id: 'nitrogen_dioxide',
    name: 'Nitrogen dioxide',
    guideline: 25,
    averaging: '24-hour',
    about: 'Mostly from engines. Highest near freeways and at rush hour, and a key ingredient of ozone.',
  },
  {
    id: 'sulphur_dioxide',
    name: 'Sulfur dioxide',
    guideline: 40,
    averaging: '24-hour',
    about: 'From ships, refineries, power plants and volcanoes. Turns into fine particles and acid rain.',
  },
  {
    id: 'carbon_monoxide',
    name: 'Carbon monoxide',
    guideline: 4000,
    averaging: '24-hour',
    about: 'From incomplete burning: traffic and wildfires. Reduces how much oxygen blood can carry.',
  },
];

export const AQI_BANDS = [
  { max: 50, label: 'Good', color: '#58b368' },
  { max: 100, label: 'Moderate', color: '#e9c74b' },
  { max: 150, label: 'Unhealthy for sensitive groups', color: '#ef9a3c' },
  { max: 200, label: 'Unhealthy', color: '#e0533d' },
  { max: 300, label: 'Very unhealthy', color: '#9b4ca5' },
  { max: Infinity, label: 'Hazardous', color: '#7e2337' },
];
export const aqiBand = (aqi) => AQI_BANDS.find((b) => aqi <= b.max);

/** Index range of a given local date in an hourly series. */
function hoursOn(times, date) {
  const out = [];
  times.forEach((t, i) => {
    if (t.startsWith(date)) out.push(i);
  });
  return out;
}

/** Today's level of each pollutant against its WHO guideline. */
export function pollutantToday(hourly, date) {
  const idx = hoursOn(hourly.time, date);
  return POLLUTANTS.map((p) => {
    const series = idx.map((i) => hourly[p.id]?.[i]).filter(isNum);
    if (!series.length) return { ...p, value: null, ratio: null };
    let value;
    if (p.id === 'ozone') {
      value = 0;
      for (let k = 0; k + 8 <= series.length; k++) value = Math.max(value, series.slice(k, k + 8).reduce((s, v) => s + v, 0) / 8);
    } else {
      value = series.reduce((s, v) => s + v, 0) / series.length;
    }
    return { ...p, value, ratio: value / p.guideline };
  });
}

/** Pollen types present in the data (Europe only). Returns [] elsewhere. */
export function pollenToday(hourly, date, variables) {
  const idx = hoursOn(hourly.time, date);
  return variables
    .map((v) => {
      const values = idx.map((i) => hourly[v]?.[i]).filter(isNum);
      return { id: v, name: v.replace('_pollen', ''), peak: values.length ? Math.max(...values) : null };
    })
    .filter((p) => p.peak !== null && p.peak > 0);
}

export function pollenLevel(grains) {
  if (grains >= 200) return 'Very high';
  if (grains >= 50) return 'High';
  if (grains >= 10) return 'Moderate';
  return 'Low';
}

/** Hours today with UV 6 or higher (when skin protection matters most). */
export function uvWindow(hourly, date) {
  const idx = hoursOn(hourly.time, date).filter((i) => hourly.uv_index?.[i] >= 6);
  if (!idx.length) return null;
  return { start: hourly.time[idx[0]], end: hourly.time[idx[idx.length - 1]], peak: Math.max(...idx.map((i) => hourly.uv_index[i])) };
}

/** Rain versus evaporation demand over the past 30 days (same units as the input). */
export function waterBalance(daily, today) {
  let rain = 0;
  let demand = 0;
  daily.time.forEach((d, i) => {
    if (d >= today) return;
    rain += daily.precipitation_sum[i] ?? 0;
    demand += daily.et0_fao_evapotranspiration[i] ?? 0;
  });
  return { rain, demand, balance: rain - demand };
}

/** Describes topsoil moisture (m³/m³) now against the past 30 days. */
export function soilStatus(hourly, nowIso) {
  const series = hourly.time
    .map((t, i) => ({ t, v: hourly.soil_moisture_0_to_1cm?.[i], deep: hourly.soil_moisture_9_to_27cm?.[i] }))
    .filter((p) => isNum(p.v));
  const past = series.filter((p) => p.t <= nowIso);
  if (!past.length) return null;
  const now = past[past.length - 1];
  const values = past.map((p) => p.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const position = max > min ? (now.v - min) / (max - min) : 0.5;
  const label = now.v < 0.1 ? 'very dry' : now.v < 0.2 ? 'dry' : now.v < 0.3 ? 'moist' : 'wet';
  return { now: now.v, deep: now.deep, min, max, position, label };
}

/** River flow now, against its own last 30 days, and the forecast peak. */
export function riverStatus(daily, today) {
  if (!daily?.river_discharge?.some((v) => isNum(v) && v > 0)) return null;
  const i = Math.max(0, daily.time.findIndex((d) => d >= today));
  const past = daily.river_discharge.slice(0, i).filter(isNum);
  const average30 = past.length ? past.reduce((s, v) => s + v, 0) / past.length : null;
  const now = daily.river_discharge[i];
  let peak = { value: -Infinity, date: null };
  for (let k = i; k < daily.time.length; k++) {
    const v = daily.river_discharge_max?.[k] ?? daily.river_discharge[k];
    if (isNum(v) && v > peak.value) peak = { value: v, date: daily.time[k] };
  }
  return { now, average30, ratio: average30 ? now / average30 : null, peak };
}

/** Coastal conditions, or null when the point is effectively inland. */
export function marineStatus(hourly, nowIso) {
  if (!hourly) return null;
  const waves = hourly.wave_height?.filter(isNum) ?? [];
  const sst = hourly.sea_surface_temperature?.filter(isNum) ?? [];
  if ((!waves.length || Math.max(...waves) < 0.05) && !sst.length) return null;
  const i = Math.max(0, hourly.time.findIndex((t) => t >= nowIso));
  let peak = { value: -Infinity, time: null };
  hourly.wave_height?.forEach((v, k) => {
    if (isNum(v) && v > peak.value) peak = { value: v, time: hourly.time[k] };
  });
  return {
    waveNow: hourly.wave_height?.[i],
    periodNow: hourly.wave_period?.[i],
    swellNow: hourly.swell_wave_height?.[i],
    seaTemp: hourly.sea_surface_temperature?.[i],
    peak,
  };
}

/** Yearly mean temperature anomalies against 1961–1990, for warming stripes. */
export function warmingStripes(record) {
  const byYear = new Map();
  record.dates.forEach((d, i) => {
    const a = record.tmax[i];
    const b = record.tmin[i];
    if (!isNum(a) || !isNum(b)) return;
    const y = Number(d.slice(0, 4));
    const e = byYear.get(y) ?? { sum: 0, n: 0 };
    e.sum += (a + b) / 2;
    e.n += 1;
    byYear.set(y, e);
  });
  const years = [...byYear.entries()]
    .filter(([, e]) => e.n >= 360)
    .map(([year, e]) => ({ year, mean: e.sum / e.n }))
    .sort((a, b) => a.year - b.year);
  const base = years.filter((y) => y.year >= 1961 && y.year <= 1990);
  if (base.length < 20) return null;
  const baseline = base.reduce((s, y) => s + y.mean, 0) / base.length;
  const sd = Math.sqrt(years.reduce((s, y) => s + (y.mean - baseline) ** 2, 0) / years.length) || 1;
  return { baseline, years: years.map((y) => ({ ...y, anomaly: y.mean - baseline, z: (y.mean - baseline) / sd })) };
}

/** Blue-to-red stripe color for a standardized anomaly. */
export function stripeColor(z) {
  const t = Math.max(-2.5, Math.min(2.5, z)) / 2.5;
  if (t < 0) {
    const k = -t;
    return `rgb(${Math.round(247 - 200 * k)}, ${Math.round(247 - 140 * k)}, ${Math.round(247 - 60 * k)})`;
  }
  return `rgb(${Math.round(247 - 50 * t)}, ${Math.round(247 - 200 * t)}, ${Math.round(247 - 210 * t)})`;
}

/** Daily worst AQI from an hourly series: [{ date, aqi }] (dates before `today` only). */
export function dailyMaxAqi(hourly, today) {
  const byDay = new Map();
  hourly?.time?.forEach((t, i) => {
    const day = t.slice(0, 10);
    const v = hourly.us_aqi?.[i];
    if (day >= today || !isNum(v)) return;
    byDay.set(day, Math.max(byDay.get(day) ?? 0, v));
  });
  return [...byDay.entries()].map(([date, aqi]) => ({ date, aqi }));
}

/** Counts of good, moderate and unhealthy days, and the worst day. */
export function aqiSummary(days) {
  if (!days.length) return null;
  const worst = days.reduce((a, d) => (d.aqi > a.aqi ? d : a));
  return {
    days: days.length,
    good: days.filter((d) => d.aqi <= 50).length,
    moderate: days.filter((d) => d.aqi > 50 && d.aqi <= 100).length,
    unhealthy: days.filter((d) => d.aqi > 100).length,
    worst,
  };
}

/** Sea temperature now against about 30 days ago (same units as the input). */
export function seaTrend(hourly, nowIso) {
  const sst = hourly?.sea_surface_temperature;
  if (!sst) return null;
  const i = hourly.time.findIndex((t) => t >= nowIso);
  const now = sst[i >= 0 ? i : sst.length - 1];
  const first = sst.findIndex(isNum);
  if (!isNum(now) || first < 0) return null;
  const days = Math.round((Date.parse(hourly.time[i >= 0 ? i : sst.length - 1]) - Date.parse(hourly.time[first])) / 86400000);
  return days >= 7 ? { now, then: sst[first], change: now - sst[first], days } : null;
}

/** This year so far against the same dates in 1991–2020 (°C, from the stored record). */
export function yearToDateAnomaly(record) {
  if (!record?.dates?.length) return null;
  const last = record.dates[record.dates.length - 1];
  const year = Number(last.slice(0, 4));
  const endMd = last.slice(5, 10);
  const mean = (i) => (isNum(record.tmax[i]) && isNum(record.tmin[i]) ? (record.tmax[i] + record.tmin[i]) / 2 : null);
  let now = 0;
  let nowN = 0;
  let base = 0;
  let baseN = 0;
  record.dates.forEach((date, i) => {
    const y = Number(date.slice(0, 4));
    if (date.slice(5, 10) > endMd) return;
    const m = mean(i);
    if (m === null) return;
    if (y === year) {
      now += m;
      nowN += 1;
    } else if (y >= 1991 && y <= 2020) {
      base += m;
      baseN += 1;
    }
  });
  if (nowN < 30 || baseN < 30 * 20) return null;
  return { year, through: last, anomaly: now / nowN - base / baseN, days: nowN };
}
