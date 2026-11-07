import { useState } from 'react';
import { placeKey } from '../places/useSavedPlaces.js';
import { placeLabel } from '../utils/format.js';

const SYNC_TEXT = {
  device: 'Saved on this device',
  syncing: 'Syncing…',
  synced: 'Synced to your account',
  error: 'Couldn’t sync; saved on this device',
};

export default function PlaceBar({ place, saved, onPlace }) {
  const [shareNote, setShareNote] = useState(null);
  const isSaved = saved.isSaved(place);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Weather Witch: ${place.name}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied');
    } catch {
      setShareNote('Copy the address bar to share');
    }
    setTimeout(() => setShareNote(null), 2500);
  };

  return (
    <div className="place-bar">
      <div className="place-current">
        <span className="place-name">{placeLabel(place)}</span>
        <button type="button" className="link-button" aria-pressed={isSaved} onClick={() => saved.toggle(place)}>
          {isSaved ? '★ Saved' : '☆ Save place'}
        </button>
        <button type="button" className="link-button" onClick={share}>
          Share
        </button>
        {shareNote && <span className="place-note" role="status">{shareNote}</span>}
      </div>
      {saved.places.length > 0 && (
        <div className="saved-places">
          <ul aria-label="Saved places">
            {saved.places.map((p) => (
              <li key={placeKey(p)}>
                <button
                  type="button"
                  className="chip"
                  aria-current={placeKey(p) === placeKey(place) ? 'true' : undefined}
                  onClick={() => onPlace(p)}
                >
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
          <span className="place-note">{SYNC_TEXT[saved.syncState]}</span>
        </div>
      )}
    </div>
  );
}
