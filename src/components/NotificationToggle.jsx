import { useState } from 'react';

export default function NotificationToggle({ enabled, onChange }) {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [message, setMessage] = useState(null);
  if (!supported) return null;

  const turnOn = async () => {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      onChange(true);
      setMessage(null);
    } else {
      setMessage('Notifications are blocked in your browser settings for this site.');
    }
  };

  return (
    <div className="notify">
      {enabled ? (
        <button type="button" className="link-button" onClick={() => onChange(false)}>
          Turn off alert notifications
        </button>
      ) : (
        <button type="button" className="link-button" onClick={turnOn}>
          Notify me about alerts and incoming rain
        </button>
      )}
      <span className="aside"> Works while Weather Witch is open in a tab or installed.</span>
      {message && <p className="status status-error">{message}</p>}
    </div>
  );
}
