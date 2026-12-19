import { useState } from 'react';
import { placeKey } from '../places/useSavedPlaces.js';
import { placeLabel } from '../utils/format.js';
import Icon from './icons/Icon.jsx';
import { t } from '../i18n/i18n.js';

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
      setShareNote(t('Link copied'));
    } catch {
      setShareNote(t('Copy the address bar to share'));
    }
    setTimeout(() => setShareNote(null), 2500);
  };

  return (
    <div className="place-bar">
      <div className="place-current">
        <span className="place-name">{placeLabel(place)}</span>
        <button type="button" className="link-button" aria-pressed={isSaved} onClick={() => saved.toggle(place)}>
          <Icon name="star" filled={isSaved} /> {isSaved ? t('Saved') : t('Save place')}
        </button>
        <button type="button" className="link-button" onClick={share}>
          {t('Share')}
        </button>
        {shareNote && <span className="place-note" role="status">{shareNote}</span>}
      </div>
      {saved.places.length > 0 && (
        <div className="saved-places">
          <ul aria-label={t('Saved places')}>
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
          <span className="place-note">{t('Saved on this device')}</span>
        </div>
      )}
    </div>
  );
}
