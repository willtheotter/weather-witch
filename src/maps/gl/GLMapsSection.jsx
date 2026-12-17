// The MapLibre Maps page, built alongside the Leaflet one until it replaces it.
// Try it with localStorage["ww.gl"] = "1" while it is in progress.
import { useState } from 'react';
import GLMap from './GLMap.jsx';
import PlaceDot from './PlaceDot.jsx';
import RadarLayer, { useRadarFrames } from './RadarLayer.jsx';
import TimeSlider, { usePlayback } from './TimeSlider.jsx';

export default function GLMapsSection({ place, theme }) {
  const tone = theme === 'light' ? 'light' : 'dark';
  const [view, setView] = useState(null);
  const radar = useRadarFrames(view);
  const frames = radar.frames ?? [];
  const nowIndex = Math.max(
    frames.findIndex((f) => f.kind === 'now'),
    0
  );
  const play = usePlayback(frames.length, { startAt: nowIndex });

  return (
    <section className="card maps-gl">
      <GLMap
        center={[place.latitude, place.longitude]}
        zoom={6}
        tone={tone}
        basemap="standard"
        onView={setView}
        label={`Map around ${place.name}`}
      >
        <RadarLayer frames={radar.frames} index={play.index} />
        <PlaceDot place={place} tone={tone} />
        <div className="map-panel map-panel-bottom">
          <TimeSlider
            frames={frames}
            index={play.index}
            onIndex={play.setIndex}
            playing={play.playing}
            onPlaying={play.setPlaying}
            what="Radar"
          />
        </div>
      </GLMap>
    </section>
  );
}
