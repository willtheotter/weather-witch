import { getJSON } from './http.js';
import { SOURCES } from '../config.js';

// RainViewer global radar mosaic. Check their current free-tier terms and
// zoom limits before launch; tiles are requested at zoom 7 or lower here.
export async function getRadarFrames() {
  const data = await getJSON(SOURCES.rainviewer, {}, { ttl: 5 * 60 * 1000 });
  return (data.radar?.past ?? []).map((frame) => ({
    kind: 'radar',
    time: frame.time,
    url: `${data.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`,
  }));
}
