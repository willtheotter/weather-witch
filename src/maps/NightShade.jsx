import { useEffect, useState } from 'react';
import { Polygon } from 'react-leaflet';
import StyledPane from './StyledPane.jsx';

const RAD = Math.PI / 180;

/**
 * The part of the Earth where it's night right now, from the sun's position.
 * Standard low-precision solar formulas, accurate to a fraction of a degree.
 */
export function nightPolygon(date = new Date()) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0; // days since J2000
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const alpha = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const delta = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmstHours = (((18.697374558 + 24.06570982441908 * n) % 24) + 24) % 24;

  const edge = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    const hourAngle = (gmstHours * 15 + lon) * RAD - alpha;
    const lat = Math.atan(-Math.cos(hourAngle) / Math.tan(delta)) / RAD;
    edge.push([Math.max(-85, Math.min(85, lat)), lon]);
  }
  // Close toward whichever pole is in darkness.
  const pole = delta > 0 ? -85 : 85;
  return [...edge, [pole, 180], [pole, -180]];
}

/** Soft shading over the night side, refreshed every 5 minutes. */
export default function NightShade() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <StyledPane name="night" style={{ zIndex: 385, pointerEvents: 'none', filter: 'blur(6px)' }}>
      <Polygon
        positions={nightPolygon(now)}
        interactive={false}
        pathOptions={{ stroke: false, fillColor: '#0b1030', fillOpacity: 0.28 }}
      />
    </StyledPane>
  );
}
