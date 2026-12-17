// Radar frames for the current (Leaflet) map: RainViewer, zoom 7 at most.
// The adapter in src/data/providers/radar.ts also has IEM NEXRAD + HRRR
// frames for the US, which the MapLibre map uses.
import { getRainViewerFrames } from '../data/providers/radar';

export async function getRadarFrames() {
  return (await getRainViewerFrames()).map((f) => ({ kind: 'radar', time: f.time, url: f.url }));
}
