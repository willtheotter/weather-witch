import { useMemo } from 'react';
import { buildReading } from '../lib/reading.js';

/**
 * The witch's reading: a plain-language summary built from the forecast,
 * how closely the models agree, and how today compares with local records.
 */
export default function WitchReading({ place, weather, units }) {
  const { forecast, signals, confidence, context, ensembleDays } = weather;

  const reading = useMemo(
    () => buildReading({ place, forecast: forecast.data, signals, confidence, context, ensembleDays, units }),
    [place, forecast.data, signals, confidence, context, ensembleDays, units]
  );

  return (
    <section className="reading-card" aria-label="The witch’s reading">
      <h2>The witch’s reading</h2>
      <p className="reading-headline">{reading.headline}</p>
      {reading.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="reading-source">Read from the forecast, model agreement and local records.</p>
    </section>
  );
}
