import { TileLayer } from 'react-leaflet';

// Every frame is mounted once and shown by opacity, so playback doesn't
// re-request tiles.
export default function RadarLayer({ frames, index }) {
  return frames.map((frame, i) => (
    <TileLayer
      key={frame.time}
      url={frame.url}
      opacity={i === index ? 0.8 : 0}
      maxNativeZoom={7}
      maxZoom={10}
      zIndex={10}
      attribution='Radar &copy; <a href="https://www.rainviewer.com/">RainViewer</a>'
    />
  ));
}
