import { useCallback, useEffect, useState } from 'react';

/** Play/scrub state for a list of frames. */
export function useTimeline(length, { startAtEnd = false, speed = 700 } = {}) {
  const [step, setStep] = useState(null);
  const [playing, setPlaying] = useState(false);
  const start = startAtEnd ? Math.max(length - 1, 0) : 0;
  const index = length ? Math.min(step ?? start, length - 1) : 0;

  useEffect(() => {
    if (!playing || length < 2) return undefined;
    const id = setInterval(() => setStep((s) => ((s ?? start) + 1) % length), speed);
    return () => clearInterval(id);
  }, [playing, length, start, speed]);

  const reset = useCallback(() => {
    setStep(null);
    setPlaying(false);
  }, []);

  return { index, setStep, playing, setPlaying, reset };
}

export const hourLabel = (unix) =>
  new Date(unix * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** Play button, slider and time readout. Times are unix seconds. */
export default function TimelineBar({ times, timeline, label = hourLabel, suffix = '' }) {
  if (!times || times.length < 2) return null;
  const text = `${label(times[timeline.index])}${suffix}`;
  return (
    <div className="radar-timeline">
      <button type="button" className="play" onClick={() => timeline.setPlaying((p) => !p)}>
        {timeline.playing ? 'Pause' : 'Play'}
      </button>
      <input
        type="range"
        min={0}
        max={times.length - 1}
        value={timeline.index}
        aria-label="Map time"
        aria-valuetext={text}
        onChange={(e) => {
          timeline.setPlaying(false);
          timeline.setStep(Number(e.target.value));
        }}
      />
      <output>{text}</output>
    </div>
  );
}
