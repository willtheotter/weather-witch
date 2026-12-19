/** A breadcrumb trail: [{label, onClick}] with the last item the current page. */
export default function Breadcrumbs({ trail }) {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        {trail.map((c, i) => (
          <li key={`${i}-${c.label}`}>
            {i < trail.length - 1 ? (
              <button type="button" className="link-button" onClick={c.onClick}>
                {c.label}
              </button>
            ) : (
              <span aria-current="page">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
