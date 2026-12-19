// "You're offline — showing the forecast from 3:10 PM": shown when the
// forecast came from the copy saved on this device instead of the network.
export function savedAtText(time, now = Date.now()) {
  const at = new Date(time);
  const clock = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay = new Date(now).toDateString() === at.toDateString();
  return sameDay ? clock : `${at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${clock}`;
}

export default function OfflineNote({ data }) {
  if (!data?.__stale) return null;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <p className="status status-error offline-note" role="status">
      {offline ? 'You’re offline' : 'The forecast service didn’t answer'} — showing the forecast from {savedAtText(data.__staleTime)}.
    </p>
  );
}
