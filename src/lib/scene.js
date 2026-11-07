// Turns current weather into a "scene": what the sky should show, how warm
// it should feel, and whether the page needs light or dark text.

import { toF, toMph } from './units.js';

const CONDITIONS = [
  { codes: [0], id: 'clear', label: 'Clear' },
  { codes: [1], id: 'mostly-clear', label: 'Mostly clear' },
  { codes: [2], id: 'partly-cloudy', label: 'Partly cloudy' },
  { codes: [3], id: 'overcast', label: 'Overcast' },
  { codes: [45, 48], id: 'fog', label: 'Foggy' },
  { codes: [51, 53, 55, 56, 57], id: 'drizzle', label: 'Drizzly' },
  { codes: [61, 63, 66, 80, 81], id: 'rain', label: 'Rainy' },
  { codes: [65, 67, 82], id: 'heavy-rain', label: 'Pouring' },
  { codes: [71, 73, 75, 77, 85, 86], id: 'snow', label: 'Snowy' },
  { codes: [95, 96, 99], id: 'storm', label: 'Stormy' },
];
export const SCENE_CONDITIONS = CONDITIONS.map((c) => c.id);

export const TEMP_BANDS = [
  { id: 'freezing', max: 36, word: 'freezing' },
  { id: 'cold', max: 52, word: 'cold' },
  { id: 'cool', max: 64, word: 'cool' },
  { id: 'mild', max: 76, word: 'mild' },
  { id: 'warm', max: 88, word: 'warm' },
  { id: 'hot', max: Infinity, word: 'hot' },
];

const minutesOf = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

/** 'dawn' | 'day' | 'dusk' | 'night' from local ISO times. */
export function periodOf(nowIso, sunriseIso, sunsetIso) {
  if (!nowIso || !sunriseIso || !sunsetIso) return 'day';
  const now = minutesOf(nowIso);
  const rise = minutesOf(sunriseIso);
  const set = minutesOf(sunsetIso);
  if (Math.abs(now - rise) <= 40) return 'dawn';
  if (Math.abs(now - set) <= 40) return 'dusk';
  return now > rise && now < set ? 'day' : 'night';
}

/** Light text-on-dark or dark text-on-light for this sky. */
export function toneOf(condition, period) {
  if (period === 'night') return 'dark';
  if (['rain', 'heavy-rain', 'storm'].includes(condition)) return 'dark';
  if (period === 'dawn' || period === 'dusk') return 'dark';
  return 'light';
}

export function sceneFrom(forecast, units) {
  const c = forecast.current;
  const d = forecast.daily;
  const condition = CONDITIONS.find((x) => x.codes.includes(c.weather_code)) ?? CONDITIONS[2];
  const tempF = toF(c.temperature_2m, units);
  const band = TEMP_BANDS.find((b) => tempF < b.max);
  const period = periodOf(c.time, d.sunrise?.[0], d.sunset?.[0]);
  const gustMph = toMph(c.wind_gusts_10m ?? 0, units);
  return buildScene({
    condition: condition.id,
    temp: band.id,
    period: c.is_day === 0 && period === 'day' ? 'night' : period,
    windy: gustMph >= 30,
    cloudCover: c.cloud_cover ?? 0,
    windDir: c.wind_direction_10m ?? 270,
  });
}

export function buildScene({ condition, temp, period, windy = false, cloudCover = 50, windDir = 270 }) {
  const cond = CONDITIONS.find((x) => x.id === condition) ?? CONDITIONS[0];
  const band = TEMP_BANDS.find((b) => b.id === temp) ?? TEMP_BANDS[3];
  const isNight = period === 'night';
  const tone = toneOf(cond.id, period);
  return {
    key: `${cond.id}-${period}-${band.id}${windy ? '-windy' : ''}`,
    condition: cond.id,
    period,
    isNight,
    temp: band.id,
    tempWord: band.word,
    windy,
    cloudCover,
    // Wind from the west pushes clouds and rain to the right on screen.
    drift: windDir >= 180 ? 1 : -1,
    tone,
    phrase: `${cond.label} and ${band.word}${isNight ? ' tonight' : ''}`,
  };
}

/** Lets you preview any sky: ?sky=storm&time=night&temp=cold */
export function sceneOverride(search, base) {
  const p = new URLSearchParams(search);
  const sky = p.get('sky');
  if (!sky || !SCENE_CONDITIONS.includes(sky)) return null;
  const time = ['dawn', 'day', 'dusk', 'night'].includes(p.get('time')) ? p.get('time') : base?.period ?? 'day';
  const temp = TEMP_BANDS.some((b) => b.id === p.get('temp')) ? p.get('temp') : base?.temp ?? 'mild';
  return buildScene({ condition: sky, period: time, temp, windy: p.get('windy') === '1', cloudCover: 70 });
}

// Sky gradients, top to bottom.
const SKIES = {
  day: {
    clear: ['#2f7fcf', '#69aee6', '#bfe0f5'],
    'mostly-clear': ['#3482cc', '#73b2e4', '#c6e1f2'],
    'partly-cloudy': ['#4a86c2', '#86b5dc', '#cfe0ec'],
    overcast: ['#7b8693', '#a6afb9', '#cdd3d9'],
    fog: ['#a9b0b6', '#c8ccd0', '#e2e4e6'],
    drizzle: ['#5f6f80', '#8494a4', '#a9b6c1'],
    rain: ['#3e4b5a', '#5d6b7a', '#7f8c98'],
    'heavy-rain': ['#2f3946', '#47525f', '#626e7b'],
    snow: ['#9fb0c2', '#c9d5e1', '#eef2f6'],
    storm: ['#1d2230', '#343b4d', '#4e5468'],
  },
  night: {
    clear: ['#070b22', '#141b44', '#27295c'],
    'mostly-clear': ['#090d24', '#171d45', '#29295a'],
    'partly-cloudy': ['#0c1026', '#1b2042', '#2c2c52'],
    overcast: ['#12151e', '#1d212c', '#2b303c'],
    fog: ['#1a1d24', '#262a32', '#363a42'],
    drizzle: ['#0f131b', '#1a1f29', '#272d38'],
    rain: ['#0b0e15', '#161b25', '#222833'],
    'heavy-rain': ['#08090e', '#12151d', '#1d212a'],
    snow: ['#1b2333', '#2c3648', '#414c60'],
    storm: ['#07080d', '#111421', '#1c1f30'],
  },
  dawn: ['#283766', '#b36a7a', '#f2b27a'],
  dusk: ['#1f2a5c', '#a2557a', '#f0925e'],
};

// Temperature tints the horizon: warm haze when hot, icy pallor when cold.
const HORIZON_TINT = {
  hot: 'rgba(255, 170, 90, 0.45)',
  warm: 'rgba(255, 205, 140, 0.25)',
  mild: 'rgba(255, 255, 255, 0)',
  cool: 'rgba(200, 225, 255, 0.15)',
  cold: 'rgba(205, 230, 255, 0.3)',
  freezing: 'rgba(225, 242, 255, 0.45)',
};

// Accent color follows temperature, tuned for light or dark text.
const ACCENTS = {
  light: { freezing: '#2c6aa8', cold: '#2f6fae', cool: '#2f7a86', mild: '#3d7a4a', warm: '#a35c06', hot: '#b8461c' },
  dark: { freezing: '#b8dcff', cold: '#9cc8f2', cool: '#8fd0d6', mild: '#9ed9a5', warm: '#f0b356', hot: '#ff9a62' },
};

export function skyFor(scene) {
  const muted = ['overcast', 'fog', 'drizzle', 'rain', 'heavy-rain', 'storm', 'snow'].includes(scene.condition);
  const stops =
    (scene.period === 'dawn' || scene.period === 'dusk') && !muted
      ? SKIES[scene.period]
      : SKIES[scene.isNight ? 'night' : 'day'][scene.condition];
  return {
    stops,
    horizon: scene.isNight ? 'rgba(0,0,0,0)' : HORIZON_TINT[scene.temp],
    accent: ACCENTS[scene.tone][scene.temp],
  };
}

/** Which layers to draw. */
export function layersFor(scene) {
  const c = scene.condition;
  const cloudy = { clear: 0, 'mostly-clear': 2, 'partly-cloudy': 5, overcast: 9, fog: 4, drizzle: 8, rain: 9, 'heavy-rain': 10, snow: 8, storm: 10 }[c];
  return {
    sun: !scene.isNight && ['clear', 'mostly-clear', 'partly-cloudy'].includes(c),
    moon: scene.isNight && ['clear', 'mostly-clear', 'partly-cloudy'].includes(c),
    stars: scene.isNight && ['clear', 'mostly-clear', 'partly-cloudy'].includes(c),
    clouds: cloudy,
    darkClouds: ['rain', 'heavy-rain', 'storm', 'drizzle'].includes(c),
    fog: c === 'fog',
    rain: c === 'drizzle' ? 'light' : c === 'rain' ? 'medium' : c === 'heavy-rain' || c === 'storm' ? 'heavy' : null,
    snow: c === 'snow',
    lightning: c === 'storm',
    heat: scene.temp === 'hot' && !scene.isNight && ['clear', 'mostly-clear', 'partly-cloudy'].includes(c),
    frost: scene.temp === 'freezing',
  };
}
