// Conversions between the user's display units and the fixed units used for
// thresholds (°F, mph) and stored climate data (°C, mm).

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

export const toF = (t, units) => (isNum(t) ? (units === 'metric' ? (t * 9) / 5 + 32 : t) : t);
export const toMph = (w, units) => (isNum(w) ? (units === 'metric' ? w / 1.609344 : w) : w);
export const fromMph = (w, units) => (isNum(w) ? (units === 'metric' ? w * 1.609344 : w) : w);
export const tempDeltaToF = (d, units) => (units === 'metric' ? d * 1.8 : d);
export const cToUser = (c, units) => (isNum(c) ? (units === 'imperial' ? (c * 9) / 5 + 32 : c) : c);
export const mmToUser = (mm, units) => (isNum(mm) ? (units === 'imperial' ? mm / 25.4 : mm) : mm);
export const msToUser = (ms, units) => (isNum(ms) ? ms * (units === 'imperial' ? 2.23694 : 3.6) : ms);
export const metersToUserSnow = (m, units) => (isNum(m) ? (units === 'imperial' ? m * 39.3701 : m * 100) : m);
export const precipDigits = (units) => (units === 'imperial' ? 2 : 1);
export const kmhToUser = (kmh, units) => (isNum(kmh) ? (units === 'imperial' ? kmh / 1.609344 : kmh) : kmh);
export const userWindToKmh = (w, units) => (isNum(w) ? (units === 'imperial' ? w * 1.609344 : w) : w);
export const userTempToC = (t, units) => (isNum(t) ? (units === 'imperial' ? ((t - 32) * 5) / 9 : t) : t);
export const userPrecipToMm = (p, units) => (isNum(p) ? (units === 'imperial' ? p * 25.4 : p) : p);
