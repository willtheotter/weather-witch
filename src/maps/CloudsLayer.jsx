import { TileLayer } from 'react-leaflet';
import StyledPane from './StyledPane.jsx';

// Current GOES infrared imagery, served as map tiles by the Iowa Environmental
// Mesonet (updated about every 5 minutes). Cold, high cloud tops show bright;
// warm ground is dark, so a "screen" blend lets only the clouds lighten the map.
const IEM = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0';

export const satelliteFor = (longitude) => (longitude < -105 ? 'west' : 'east');
export const cloudTileUrl = (satellite) => `${IEM}/goes_${satellite === 'east' ? 'east' : 'west'}_conus_ch13/{z}/{x}/{y}.png`;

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
