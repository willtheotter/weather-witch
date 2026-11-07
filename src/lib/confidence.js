// Forecast confidence from model agreement. When independent models agree
// on the high temperature and on whether it rains, the forecast is more
// trustworthy; when they disagree, the app says so.

import { COMPARE_MODELS } from '../config.js';
import { tempDeltaToF } from './units.js';

const isNum = (n) => typeof n === 'number' && !Number.isNaN(n);

export function dayConfidence(highs, rains, units) {
  if (highs.length < 2) return { level: 'limited', label: 'Limited data' };
  const spreadF = tempDeltaToF(Math.max(...highs) - Math.min(...highs), units);
  const wetThreshold = units === 'imperial' ? 0.02 : 0.5;
  const wet = rains.filter((r) => r >= wetThreshold).length;
  const rainAgreement = rains.length ? Math.max(wet, rains.length - wet) / rains.length : 1;

  const tempScore = spreadF <= 4 ? 1 : spreadF <= 8 ? 0.6 : 0.25;
  const rainScore = rainAgreement === 1 ? 1 : rainAgreement >= 0.75 ? 0.6 : 0.3;
  const score = Math.min(tempScore, rainScore);
  if (score >= 0.9) return { level: 'high', label: 'Models agree' };
  if (score >= 0.55) return { level: 'medium', label: 'Some disagreement' };
  return { level: 'low', label: 'Models disagree' };
}

export function modelConfidence(data, units) {
  const d = data?.daily;
  if (!d) return [];
  return d.time.map((date, i) => {
    const perModel = COMPARE_MODELS.map((m) => ({
      ...m,
      high: d[`temperature_2m_max_${m.id}`]?.[i],
      low: d[`temperature_2m_min_${m.id}`]?.[i],
      rain: d[`precipitation_sum_${m.id}`]?.[i],
    })).filter((m) => isNum(m.high));
    const highs = perModel.map((m) => m.high);
    const rains = perModel.map((m) => m.rain).filter(isNum);
    return {
      date,
      ...dayConfidence(highs, rains, units),
      models: perModel,
      highSpread: highs.length ? Math.max(...highs) - Math.min(...highs) : null,
    };
  });
}
