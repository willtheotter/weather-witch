// One entry point for every map route, called from index.js:

import { handleAir } from './air.js';
import { handleWater } from './water.js';

export async function handleMaps(request, env, ctx) {
  return (await handleWater(request, env, ctx)) ?? (await handleAir(request, env, ctx));
}
