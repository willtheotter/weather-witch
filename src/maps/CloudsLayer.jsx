import { TileLayer } from 'react-leaflet';
import StyledPane from './StyledPane.jsx';
import { cloudTileUrl } from '../data/providers/radar';

// Current GOES infrared imagery, served as map tiles by the Iowa Environmental
// Mesonet (updated about every 5 minutes). Cold, high cloud tops show bright;
// warm ground is dark, so a "screen" blend lets only the clouds lighten the map.

export { cloudTileUrl };
export const satelliteFor = (longitude) => (longitude < -105 ? 'west' : 'east');

export default function CloudsLayer({ satellite = 'west', pane = 'clouds', opacity = 1 }) {
  return (
    <StyledPane name={pane} style={{ zIndex: 392, opacity, mixBlendMode: 'screen', pointerEvents: 'none' }}>
      <TileLayer
        key={satellite}
        url={cloudTileUrl(satellite)}
        maxNativeZoom={9}
        maxZoom={19}
        attribution="Satellite: NOAA GOES via Iowa Environmental Mesonet"
      />
    </StyledPane>
  );
}
