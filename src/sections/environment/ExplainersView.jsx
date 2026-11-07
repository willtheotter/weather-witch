import { EXPLAINERS } from '../../data/explainers.js';

export default function ExplainersView() {
  return (
    <div className="explainers">
      <h2>How the weather works</h2>
      {EXPLAINERS.map((e) => (
        <details key={e.id} className="explainer">
          <summary>{e.title}</summary>
          {e.body.map((p) => (
            <p key={p.slice(0, 24)}>{p}</p>
          ))}
        </details>
      ))}
    </div>
  );
}
