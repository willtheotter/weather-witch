// Quiet hours for alert notifications on this device. During them only the
// most dangerous alerts (tornado and other Extreme warnings) come through;
// the rest wait until morning and arrive then if they're still in effect.
import { useEffect, useState } from 'react';
import { pushActive, setQuietHours } from '../api/push.js';
import { usePersistentState } from '../hooks/usePersistentState.js';

export const QUIET_CHOICES = [
  { id: 'off', label: 'Off', quiet: null },
  { id: '22-7', label: '10 PM to 7 AM', quiet: { start: 22, end: 7 } },
  { id: '23-6', label: '11 PM to 6 AM', quiet: { start: 23, end: 6 } },
  { id: '21-8', label: '9 PM to 8 AM', quiet: { start: 21, end: 8 } },
];

export default function QuietHours({ enabled }) {
  const [choice, setChoice] = usePersistentState('quietHours', 'off');
  const [push, setPush] = useState(false);
  const [note, setNote] = useState(null);

  useEffect(() => {
    pushActive().then(setPush).catch(() => setPush(false));
  }, [enabled]);

  const pick = async (id) => {
    setChoice(id);
    setNote(null);
    if (!push) return;
    try {
      await setQuietHours(QUIET_CHOICES.find((c) => c.id === id)?.quiet ?? null);
      setNote('Saved.');
    } catch {
      setNote('Couldn’t save quiet hours just now. Try again in a moment.');
    }
  };

  return (
    <div className="quiet-hours">
      <label>
        Quiet hours{' '}
        <select value={choice} onChange={(e) => pick(e.target.value)} disabled={!enabled}>
          {QUIET_CHOICES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <p className="aside">
        During quiet hours only the most dangerous alerts, such as tornado warnings, come through. Others arrive when quiet hours end, if they’re still in effect.
        {!enabled && ' Turn on alert notifications first.'}
      </p>
      {note && (
        <p className="aside" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
