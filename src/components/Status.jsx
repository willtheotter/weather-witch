export function Loading({ children = 'Loading…' }) {
  return (
    <p className="status" role="status">
      {children}
    </p>
  );
}

export function ErrorNote({ error, what }) {
  return (
    <p className="status status-error" role="alert">
      Couldn’t load {what}: {error?.message ?? 'unknown error'}. Check your connection, then switch tabs or
      search again to retry.
    </p>
  );
}
