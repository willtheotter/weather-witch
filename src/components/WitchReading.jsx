import { useMemo } from 'react';
import { buildFacts, buildReading } from '../lib/reading.js';
import { getAIReading, hasBackend } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';

export default function WitchReading({ place, weather, units }) {
  const { forecast, signals, confidence, context, alerts, models, climate, ensembleDays } = weather;

  const rules = useMemo(
    () => buildReading({ place, forecast: forecast.data, signals, confidence, context, ensembleDays, units }),
    [place, forecast.data, signals, confidence, context, ensembleDays, units]
  );

  // Ask for the AI-written version once the supporting data has settled.
  const settled = !models.loading && !climate.loading && !alerts.loading;
  const hour = forecast.data.current.time.slice(0, 13);
  const ai = useAsync(
    () =>
      hasBackend && settled
        ? getAIReading(buildFacts({ place, forecast: forecast.data, signals, confidence, context, alerts: alerts.data, units }))
        : Promise.resolve(null),
    [hasBackend, settled, place.latitude, place.longitude, hour, units]
  );

  const aiText = ai.data?.text;
  return (
    <section className="reading-card" aria-label="The witch’s reading">
      <h2>The witch’s reading</h2>
      {aiText ? (
        aiText.split(/\n+/).map((p) => <p key={p}>{p}</p>)
      ) : (
        <>
          <p className="reading-headline">{rules.headline}</p>
          {rules.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </>
      )}
      <p className="reading-source">
        {aiText
          ? 'Written by AI from the forecast data on this page. Check alerts for official guidance.'
          : 'Summarized from the forecast, model agreement and local records.'}
      </p>
    </section>
  );
}
