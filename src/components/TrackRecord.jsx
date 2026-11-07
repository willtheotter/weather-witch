import { hasBackend } from '../api/backend.js';
import { UNIT_SYSTEMS } from '../config.js';
import { longDate, round } from '../utils/format.js';

const MIN_SAMPLES = 20;
const toUserDelta = (c, units) => (units === 'imperial' ? c * 1.8 : c);

/** Bias by lead day (forecast minus observed, user units) when there's enough history. */
export function biasByLead(record, units) {
  const out = {};
  for (const row of record?.leads ?? []) {
    if (row.n >= MIN_SAMPLES) out[row.lead] = toUserDelta(row.biasC, units);
  }
  return out;
}

export default function TrackRecord({ track, units, adjust, onAdjust }) {
  const u = UNIT_SYSTEMS[units];
  if (!hasBackend) return null;

  let body;
  if (track.loading) body = <p className="status">Checking our past forecasts here…</p>;
  else if (track.error) body = <p className="aside">The track record is unavailable right now.</p>;
  else if (!track.data?.leads?.length) {
    body = (
      <p className="aside">
        Weather Witch has started tracking forecasts for this place. Each forecast is checked against what actually
        happened about a week later, so the record fills in over the coming weeks.
      </p>
    );
  } else {
    const leads = track.data.leads;
    const best = leads.find((l) => l.lead === 3) ?? leads[0];
    const bias = biasByLead(track.data, units);
    const hasBias = Object.values(bias).some((b) => Math.abs(b) >= 1);
    body = (
      <>
        <p className="history-lead">
          Over the last 90 days, our {best.lead}-day forecast highs here were within 3°F of what happened{' '}
          {round(best.within3f * 100)}% of the time.
        </p>
        <div className="table-scroll">
          <table className="data-table">
            <caption className="visually-hidden">Forecast accuracy by days ahead</caption>
            <thead>
              <tr>
                <th scope="col">Days ahead</th>
                <th scope="col">Forecasts checked</th>
                <th scope="col">High within 3°F</th>
                <th scope="col">Average miss</th>
                <th scope="col">Tends to run</th>
                <th scope="col">Rain call right</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.lead}>
                  <th scope="row">{l.lead}</th>
                  <td>{l.n}</td>
                  <td>{round(l.within3f * 100)}%</td>
                  <td>
                    {round(toUserDelta(l.maeC, units), 1)}
                    {u.temp}
                  </td>
                  <td>
                    {Math.abs(toUserDelta(l.biasC, units)) < 0.5
                      ? 'About right'
                      : `${round(Math.abs(toUserDelta(l.biasC, units)), 1)}° ${l.biasC > 0 ? 'warm' : 'cool'}`}
                  </td>
                  <td>{round(l.rainAccuracy * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hasBias && (
          <label className="toggle">
            <input type="checkbox" checked={adjust} onChange={(e) => onAdjust(e.target.checked)} />
            Adjust the 7-day highs for this local bias
          </label>
        )}
        <p className="aside">
          Tracking since {longDate(track.data.since)}. “What happened” comes from the same reanalysis used on the Past
          tab, so the comparison is consistent but smooths very local extremes.
        </p>
      </>
    );
  }

  return (
    <section className="track-record" aria-label="Forecast track record">
      <h2>How good are these forecasts?</h2>
      {body}
    </section>
  );
}
