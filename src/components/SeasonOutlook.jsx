import { useMemo } from 'react';
import { ensoImpactFor, getEnso, getSeasonalOutlook } from '../api/outlooks.js';
import { hasBackend } from '../api/backend.js';
import { useAsync } from '../hooks/useAsync.js';
import { ensoComposites } from '../lib/climate.js';
import { round } from '../utils/format.js';

const OUTLOOK_WORDS = { above: 'above normal', below: 'below normal', normal: 'near normal' };

function describeOutlook(o, what) {
  if (!o) return null;
  if (o.category === 'equal' || !o.probability) return `Equal chances of above, near or below normal ${what}.`;
  return `${o.probability}% chance of ${OUTLOOK_WORDS[o.category]} ${what}.`;
}

export default function SeasonOutlook({ place, weather }) {
  const isUS = place.countryCode === 'US' || place.countryCode === undefined;
  const enso = useAsync(() => getEnso(), []);
  const outlook = useAsync(
    () => (isUS ? getSeasonalOutlook(place) : Promise.resolve(null)),
    [isUS, place.latitude, place.longitude]
  );
  const composites = useMemo(
    () => (weather.climate.data && enso.data?.seasons ? ensoComposites(weather.climate.data, enso.data.seasons) : null),
    [weather.climate.data, enso.data]
  );

  const current = enso.data?.current;
  const phase = current?.phase;
  const impact = ensoImpactFor(place, phase);
  const match = phase && composites?.phases?.[phase];
  const precipText = describeOutlook(outlook.data?.precipitation, 'precipitation');
  const tempText = describeOutlook(outlook.data?.temperature, 'temperatures');

  return (
    <section className="season-outlook" aria-label="Season ahead">
      <h2>The season ahead</h2>
      {current && (
        <p className="history-lead">
          The Pacific is in {phase === 'Neutral' ? 'neutral conditions' : `${phase} conditions`} (Oceanic Niño Index{' '}
          {current.anomaly > 0 ? '+' : ''}
          {current.anomaly.toFixed(1)} for {current.season} {current.year}).
          {match &&
            ` In the ${match.count} ${phase === 'Neutral' ? 'neutral' : phase} winters since ${composites.firstYear}, ${place.name} averaged ${round(
              match.percentOfMean
            )}% of its usual season rain, and ${match.belowMedian} of ${match.count} were drier than a typical year.`}
        </p>
      )}
      {impact && (
        <p>
          <strong>What it usually means here:</strong> in {impact.region}, {phase} {impact.text}.
        </p>
      )}
      {composites && (
        <ul className="enso-list">
          {['El Niño', 'Neutral', 'La Niña'].map((p) =>
            composites.phases[p] ? (
              <li key={p} aria-current={p === phase ? 'true' : undefined}>
                <span className="enso-phase">{p} winters</span>
                <span className="enso-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(composites.phases[p].percentOfMean, 200) / 2}%` }} />
                </span>
                <span>{round(composites.phases[p].percentOfMean)}% of usual rain</span>
                <small>
                  {composites.phases[p].count} seasons; wettest {composites.phases[p].wettest.startYear}–
                  {String(composites.phases[p].wettest.startYear + 1).slice(2)}, driest{' '}
                  {composites.phases[p].driest.startYear}–{String(composites.phases[p].driest.startYear + 1).slice(2)}
                </small>
              </li>
            ) : null
          )}
        </ul>
      )}
      {isUS && (precipText || tempText) && (
        <p>
          NOAA’s outlook for {outlook.data?.precipitation?.season ?? 'the next three months'}: {precipText} {tempText}
        </p>
      )}
      {!hasBackend && <p className="aside">Connecting the backend adds El Niño and La Niña history to this outlook.</p>}
      {(enso.loading || weather.climate.loading) && hasBackend && <p className="status">Comparing past winters…</p>}
      <p className="aside">
        El Niño and La Niña tilt the odds; they don’t decide a season. Phases here use December–February index values,
        a simplification of NOAA’s official definition{place.latitude < 0 ? ', and December–February is summer in the Southern Hemisphere' : ''}.
      </p>
    </section>
  );
}
