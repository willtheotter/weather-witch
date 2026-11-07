import { TileLayer } from 'react-leaflet';
import BaseTiles from './BaseTiles.jsx';
import StyledPane from './StyledPane.jsx';
import { RELIEF_TILES, basemapById } from './basemaps.js';

const tileProps = (layer) => ({
  url: layer.url,
  attribution: layer.attribution,
  subdomains: layer.subdomains ?? 'abc',
  maxNativeZoom: layer.maxNativeZoom,
  maxZoom: 19,
});

/** Base map plus optional hillshade, with place labels lifted above the weather layers. */
export default function Basemap({ id, theme, relief }) {
  const style = basemapById(id);
  const layers = style.layers ?? [];
  const base = layers.filter((l) => !l.labels);
  const labels = layers.filter((l) => l.labels);
  const dark = style.tone ? style.tone === 'dark' : theme === 'dark';
  const showRelief = relief && style.relief !== false;

  return (
    <>
      {style.id === 'standard' ? (
        <BaseTiles theme={theme} />
      ) : (
        base.map((l, i) => <TileLayer key={`${style.id}-${i}`} {...tileProps(l)} />)
      )}

      {showRelief && (
        <StyledPane
          name="relief"
          style={{ zIndex: 250, pointerEvents: 'none', mixBlendMode: dark ? 'screen' : 'multiply', opacity: dark ? 0.4 : 0.55 }}
        >
          <TileLayer
            key={dark ? 'relief-dark' : 'relief-light'}
            url={dark ? RELIEF_TILES.dark : RELIEF_TILES.light}
            maxNativeZoom={16}
            maxZoom={19}
            attribution="Hillshade &copy; Esri"
          />
        </StyledPane>
      )}

      {labels.length > 0 && (
        <StyledPane name="labels" style={{ zIndex: 450, pointerEvents: 'none' }}>
          {labels.map((l, i) => (
            <TileLayer key={`${style.id}-labels-${i}`} {...tileProps(l)} />
          ))}
        </StyledPane>
      )}
    </>
  );
}
