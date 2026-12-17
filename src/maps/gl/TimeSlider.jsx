import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './GLMap.jsx';

const clock = (sec) => new Date(sec * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = (sec) => new Date(sec * 1000).toLocaleDateString([], { weekday: 'short' });

/** "2:35 PM, 20 min ago" / "3:15 PM, in 40 min (forecast)". */
export function describeFrame(frame, now = Date.now() / 1000, nowText = 'latest radar') {
  if (!frame) return '';
  const mins = Math.round((frame.time - now) / 60);
  const sameDay = day(frame.time) === day(now);
  const when = `${sameDay ? '' : `${day(frame.time)} `}${clock(frame.time)}`;
  if (frame.kind === 'forecast') {
    const ahead = mins >= 90 ? `${Math.round(mins / 60)} h` : `${Math.max(mins, 0)} min`;
    return `${when}, in ${ahead} (forecast)`;
  }
  if (frame.kind === 'now' || mins >= -2) return `${when}, ${nowText}`;
  return `${when}, ${-mins} min ago`;
}

/**
 * Play/pause, a time slider and a readout for an animated layer.
 *   frames: [{ time (unix s), kind: 'past' | 'now' | 'forecast' }]
 *   index, onIndex(i), playing, onPlaying(bool)
 *   what:   the layer name, for screen readers ("Radar")
 *   nowText: how the current frame reads ("latest radar", "now")
 */
export default function TimeSlider({ frames, index, onIndex, playing, onPlaying, what, nowText }) {
  // Screen readers hear the time when it settles, not every frame of playback.
  const [said, setSaid] = useState('');
  const text = describeFrame(frames?.[index], undefined, nowText);
  useEffect(() => {
    if (!playing) setSaid(`${what}: ${text}`);
  }, [playing, text, what]);

  if (!frames || frames.length < 2) return null;
  const firstForecast = frames.findIndex((f) => f.kind === 'forecast');
  const split = firstForecast > 0 ? (firstForecast / (frames.length - 1)) * 100 : 100;

  return (
    <div className="time-slider" style={{ '--split': `${split}%` }}>
      <button
        type="button"
        className="time-play"
        aria-pressed={playing}
        aria-label={playing ? `Pause ${what.toLowerCase()} loop` : `Play ${what.toLowerCase()} loop`}
        onClick={() => onPlaying(!playing)}
      >
        <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
      </button>
      <div className="time-track">
        <input
          type="range"
          min={0}
          max={frames.length - 1}
          value={index}
          aria-label={`${what} time`}
          aria-valuetext={text}
          onChange={(e) => {
            onPlaying(false);
            onIndex(Number(e.target.value));
          }}
        />
        {firstForecast > 0 && (
          <div className="time-legend" aria-hidden="true">
            <span>Past hour</span>
            <span>Forecast</span>
          </div>
        )}
      </div>
      <output className={frames[index]?.kind === 'forecast' ? 'is-forecast' : ''}>{text}</output>
      <p className="visually-hidden" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

/** Steps through frames while playing (slower when the reader prefers less motion). */
export function usePlayback(length, { startAt = 0, speed = 600 } = {}) {
  const [index, setIndex] = useState(startAt);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setIndex(startAt), [length, startAt]);
  useEffect(() => {
    if (!playing || length < 2) return undefined;
    const ms = prefersReducedMotion() ? speed * 2.5 : speed;
    const id = setInterval(() => setIndex((i) => (i + 1) % length), ms);
    return () => clearInterval(id);
  }, [playing, length, speed]);
  return { index: Math.min(index, Math.max(length - 1, 0)), setIndex, playing, setPlaying };
}
