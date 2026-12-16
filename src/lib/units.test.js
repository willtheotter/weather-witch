import { describe, expect, it } from 'vitest';
import {
  cToUser,
  fromMph,
  kmhToUser,
  metersToUserSnow,
  mmToUser,
  msToUser,
  precipDigits,
  tempDeltaToF,
  toF,
  toMph,
  userPrecipToMm,
  userTempToC,
  userWindToKmh,
} from './units.js';

describe('temperature', () => {
  it('converts the user’s units to °F for thresholds', () => {
    expect(toF(0, 'metric')).toBe(32);
    expect(toF(100, 'metric')).toBe(212);
    expect(toF(-40, 'metric')).toBe(-40);
    expect(toF(72, 'imperial')).toBe(72);
  });

  it('converts stored °C to the user’s units and back', () => {
    expect(cToUser(20, 'imperial')).toBe(68);
    expect(cToUser(20, 'metric')).toBe(20);
    expect(userTempToC(68, 'imperial')).toBe(20);
    expect(userTempToC(cToUser(-12.5, 'imperial'), 'imperial')).toBeCloseTo(-12.5, 10);
  });

  it('scales differences, not absolute temperatures', () => {
    expect(tempDeltaToF(10, 'metric')).toBe(18);
    expect(tempDeltaToF(10, 'imperial')).toBe(10);
  });
});

describe('wind', () => {
  it('round-trips mph and km/h', () => {
    expect(toMph(1.609344, 'metric')).toBeCloseTo(1, 10);
    expect(fromMph(1, 'metric')).toBeCloseTo(1.609344, 10);
    expect(toMph(30, 'imperial')).toBe(30);
    expect(kmhToUser(userWindToKmh(25, 'imperial'), 'imperial')).toBeCloseTo(25, 10);
    expect(kmhToUser(100, 'metric')).toBe(100);
  });

  it('converts m/s to mph or km/h', () => {
    expect(msToUser(10, 'imperial')).toBeCloseTo(22.3694, 4);
    expect(msToUser(10, 'metric')).toBeCloseTo(36, 10);
  });
});

describe('precipitation and snow', () => {
  it('converts mm to inches and back', () => {
    expect(mmToUser(25.4, 'imperial')).toBe(1);
    expect(mmToUser(12, 'metric')).toBe(12);
    expect(userPrecipToMm(0.5, 'imperial')).toBe(12.7);
  });

  it('shows snow depth in inches or centimetres', () => {
    expect(metersToUserSnow(0.0254, 'imperial')).toBeCloseTo(1, 3);
    expect(metersToUserSnow(0.3, 'metric')).toBeCloseTo(30, 10);
  });

  it('uses more digits for inches than millimetres', () => {
    expect(precipDigits('imperial')).toBe(2);
    expect(precipDigits('metric')).toBe(1);
  });
});

describe('missing values', () => {
  it('passes null, undefined and NaN through unchanged', () => {
    for (const fn of [toF, toMph, fromMph, cToUser, mmToUser, msToUser, metersToUserSnow, kmhToUser, userWindToKmh, userTempToC, userPrecipToMm]) {
      expect(fn(null, 'metric')).toBeNull();
      expect(fn(undefined, 'imperial')).toBeUndefined();
      expect(fn(Number.NaN, 'imperial')).toBeNaN();
    }
  });
});
