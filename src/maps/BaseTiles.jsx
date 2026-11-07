import { TileLayer } from 'react-leaflet';

// Esri's gray canvas base maps: no API key needed, with matching light and
// dark styles. Place labels sit on a separate layer drawn on top.
// Check Esri's terms before a commercial launch; to switch providers, change
// the URLs here and every map in the app follows.
const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas';
const BASEMAPS = {
  dark: { base: `${ESRI}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, labels: `${ESRI}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}` },
  light: { base: `${ESRI}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, labels: `${ESRI}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}` },
};
const ATTRIBUTION = 'Base map &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors';

/** The shared background map for every map in the app. */
export default function BaseTiles({ theme = 'dark' }) {
  const style = BASEMAPS[theme] ?? BASEMAPS.dark;
  return (
    <>
      <TileLayer key={`${theme}-base`} url={style.base} attribution={ATTRIBUTION} maxNativeZoom={16} maxZoom={19} />
      <TileLayer key={`${theme}-labels`} url={style.labels} maxNativeZoom={16} maxZoom={19} zIndex={650} pane="overlayPane" />
    </>
  );
}
