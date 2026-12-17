import { weatherWitchApi } from '../data/providers/backend';
import { BACKEND } from '../config.js';

/** Active Atlantic and eastern/central Pacific storms, through the Worker. */
export async function getTropicalStorms() {
  if (!BACKEND) return null;
  return weatherWitchApi.get(`${BACKEND}/tropical`, {}, { ttl: 10 * 60 * 1000, retries: 1 });
}

const CLASSES = {
  HU: 'Hurricane',
  MH: 'Major hurricane',
  TS: 'Tropical storm',
  TD: 'Tropical depression',
  STS: 'Subtropical storm',
  SS: 'Subtropical storm',
  STD: 'Subtropical depression',
  SD: 'Subtropical depression',
  PTC: 'Potential tropical cyclone',
  PC: 'Post-tropical cyclone',
  TY: 'Typhoon',
};

const KT_TO_MPH = 1.15078;

/** Saffir-Simpson category from sustained wind in knots (0 below hurricane strength). */
export function categoryOf(kt) {
  const mph = (kt ?? 0) * KT_TO_MPH;
  if (mph >= 157) return 5;
  if (mph >= 130) return 4;
  if (mph >= 111) return 3;
  if (mph >= 96) return 2;
  if (mph >= 74) return 1;
  return 0;
}

export function stormLabel(s) {
  const cat = categoryOf(s.intensityKt);
  if (cat > 0) return `Category ${cat} hurricane${cat >= 3 ? ' (major)' : ''}`;
  return CLASSES[s.classification] ?? 'Tropical system';
}

export const windText = (kt, imperial) =>
  kt === null || kt === undefined ? 'unknown' : imperial ? `${Math.round(kt * KT_TO_MPH)} mph` : `${Math.round(kt * 1.852)} km/h`;
