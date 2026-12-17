import { useState } from 'react';
import MiniMap, { Dots, SpreadArrows } from '../../maps/gl/MiniMap.jsx';
import { FirePerimeters, Hotspots } from '../../maps/gl/FireLayer.jsx';
import { INCIDENT_CREDIT } from '../../maps/gl/PointLayers.jsx';
import { hasBackend } from '../../api/backend.js';

const fireStyle = (f) => ({
  color: '#ff6a3d',
  stroke: '#ff6a3d',
  r: Math.min(22, 5 + Math.sqrt(f.acres ?? 0) / 12),
  tip: `${f.name}${f.acres ? `: ${Math.round(f.acres).toLocaleString()} acres` : ''}${f.contained !== null && f.contained !== undefined ? `, ${f.contained}% contained` : ''}`,
});

/** Nearby wildfires, satellite hot spots and where the wind will push each fire. */
export default function FireMap({ place, theme, units, incidents, spreads, perimeters }) {
  const [view, setView] = useState(null);
  return (
    <MiniMap place={place} zoom={6} theme={theme} units={units} label={`Wildfires near ${place.name}`} onView={setView}>
      {perimeters && <FirePerimeters data={perimeters} />}
      {hasBackend && <Hotspots view={view} />}
      <Dots id="fires" items={incidents} style={fireStyle} credit={INCIDENT_CREDIT} />
      <SpreadArrows fires={incidents} spreads={spreads} />
    </MiniMap>
  );
}
