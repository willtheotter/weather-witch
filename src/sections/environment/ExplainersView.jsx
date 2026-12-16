import { explainersFor } from '../../data/explainers.js';
import { localeOf } from '../../lib/locale.js';

function Explainer({ e }) {
  return (
    <details className="explainer">
      <summary>{e.title}</summary>
      {e.body.map((p) => (
        <p key={p.slice(0, 24)}>{p}</p>
      ))}
    </details>
  );
}

/** Explainers for this region first, then the ones that apply everywhere. */
export default function ExplainersView({ place, region }) {
  const { local, general } = explainersFor(localeOf(place, region));
  return (
    <div className="explainers">
      <h2>How the weather works</h2>
      {local.length > 0 && (
        <>
          <h3>Around {region?.label ?? place.name}</h3>
          {local.map((e) => (
            <Explainer key={e.id} e={e} />
          ))}
          <h3>Everywhere</h3>
        </>
      )}
      {general.map((e) => (
        <Explainer key={e.id} e={e} />
      ))}
    </div>
  );
}
