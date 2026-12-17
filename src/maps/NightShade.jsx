import { useEffect, useState } from 'react';
import { Polygon } from 'react-leaflet';
import StyledPane from './StyledPane.jsx';
import { nightPolygon } from '../lib/sun.js';

export { nightPolygon };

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
