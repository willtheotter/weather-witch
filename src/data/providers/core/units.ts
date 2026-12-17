// The one place units are defined. Open-Meteo converts at the source (we ask
// for the user's units in the request); everything else converts here.
// src/config.js re-exports UNIT_SYSTEMS so existing imports keep working.
import type { UnitSystem } from './types';

export const UNIT_SYSTEMS = {
  imperial: {
    params: { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' },
    temp: '°F',
    wind: 'mph',
    precip: 'in',
    snow: 'in',
  },
  metric: {
    params: { temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm' },
    temp: '°C',
    wind: 'km/h',
    precip: 'mm',
    snow: 'cm',
  },
} as const;

/** Open-Meteo query parameters for a unit system. */
export const unitParams = (units: UnitSystem) => UNIT_SYSTEMS[units].params;

/** Fixed units the adapters normalize non-Open-Meteo data to before display conversion. */
export const CANONICAL = { temp: '°C', wind: 'km/h', precip: 'mm', distance: 'km', area: 'acres' } as const;

const num = (n: unknown): n is number => typeof n === 'number' && !Number.isNaN(n);

export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const kmhToMph = (k: number) => k / 1.609344;
export const msToKmh = (ms: number) => ms * 3.6;
export const mmToIn = (mm: number) => mm / 25.4;
export const hectaresToAcres = (ha: number) => ha * 2.4710538;

/** Canonical °C → user units. Passes through null/NaN unchanged. */
export const tempFromC = <T>(c: T, units: UnitSystem) => (num(c) ? (units === 'imperial' ? cToF(c) : c) : c);
/** Canonical km/h → user units. */
export const windFromKmh = <T>(k: T, units: UnitSystem) => (num(k) ? (units === 'imperial' ? kmhToMph(k) : k) : k);
/** Canonical mm → user units. */
export const precipFromMm = <T>(mm: T, units: UnitSystem) => (num(mm) ? (units === 'imperial' ? mmToIn(mm) : mm) : mm);
