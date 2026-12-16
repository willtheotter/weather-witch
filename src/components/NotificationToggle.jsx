import { useEffect, useRef, useState } from 'react';
import { disablePush, enablePush, pushActive, pushSupported } from '../api/push.js';

const placeIds = (list) => list.map((p) => `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`).join('|');

/**
 * Turns notifications on and off. With the backend and a supporting browser,
 * alerts and unhealthy air at your place and saved places arrive even when the
 * app is closed; otherwise they work while it's open in a tab.
 */
export default function NotificationToggle({ enabled, onChange, place, savedPlaces = [] }) {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [message, setMessage] = useState(null);
  const [push, setPush] = useState(false);
  const places = place ? [place, ...savedPlaces] : savedPlaces;
  const ids = placeIds(places);
  const sentFor = useRef(null);

  useEffect(() => {
    pushActive().then(setPush).catch(() => setPush(false));
  }, []);

  // Keep the subscription's places in step with the current and saved places.
  useEffect(() => {
    if (!enabled || !push || sentFor.current === ids) return;
    sentFor.current = ids;
    enablePush(places).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, push, ids]);

  if (!supported) return null;

  const turnOn = async () => {
    const result = await Notification.requestPermission();
    if (result !== 'granted') {
      setMessage('Notifications are blocked in your browser settings for this site.');
      return;
    }
    onChange(true);
    setMessage(null);
    if (pushSupported()) {
      try {
        const ok = await enablePush(places);
        setPush(ok);
        sentFor.current = ids;
      } catch {
        setMessage('Background alerts couldn’t be set up, so alerts will arrive while Weather Witch is open.');
      }
    }
  };

  const turnOff = async () => {
    onChange(false);
    await disablePush().catch(() => {});
    setPush(false);
  };

  return (
    <div className="notify">
      {enabled ? (
        <button type="button" className="link-button" onClick={turnOff}>
          Turn off alert notifications
        </button>
      ) : (
        <button type="button" className="link-button" onClick={turnOn}>
          Notify me about alerts, unhealthy air and incoming rain
        </button>
      )}
      <span className="aside">
        {' '}
        {enabled && push
          ? `Alerts for ${places.length === 1 ? place?.name ?? 'your place' : `${places.length} places`} arrive even when Weather Witch is closed.`
          : pushSupported()
            ? 'Alerts reach you even when Weather Witch is closed.'
            : 'Works while Weather Witch is open in a tab or installed.'}
      </span>
      {message && <p className="status status-error">{message}</p>}
    </div>
  );
}
