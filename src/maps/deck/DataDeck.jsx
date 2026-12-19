// The Data Deck under the map: one chart card per data type for the layers
// that are on, in the panel's order, all for the same point (the place, or
// wherever the map was tapped) and in step with the time slider. On phones
// the cards sit in a row you swipe through.
import { CardId, Empty, Frame } from './Card.jsx';
import ViewBoundary from '../../components/ViewBoundary.jsx';
import { cardLayers, deckCards } from './deckCards.js';
import { COVERAGE, uncovered } from '../coverage.js';
import { CloudsCard, FireDangerCard, HumidityCard, PrecipCard, PressureCard, SnowCard, TemperatureCard, UvCard, WindCard } from './weatherCards.jsx';
import { AqiCard, MarineCard, PollenCard, RiverCard } from './envCards.jsx';
import { DroughtChart, MarkerChart, ProfileChart, QuakeChart, ReportsChart } from './viewCards.jsx';

const CARDS = {
  temperature: TemperatureCard,
  humidity: HumidityCard,
  precip: PrecipCard,
  wind: WindCard,
  pressure: PressureCard,
  clouds: CloudsCard,
  uv: UvCard,
  snow: SnowCard,
  fireDanger: FireDangerCard,
  aqi: AqiCard,
  pollen: PollenCard,
  marine: MarineCard,
  river: RiverCard,
  drought: DroughtChart,
  profile: ProfileChart,
  quakes: QuakeChart,
  reports: ReportsChart,
  fires: (p) => <MarkerChart {...p} layer="fires" />,
  airMonitors: (p) => <MarkerChart {...p} layer="air" />,
  reservoirs: (p) => <MarkerChart {...p} layer="water" />,
  snowpack: (p) => <MarkerChart {...p} layer="snowpack" />,
  alerts: (p) => <MarkerChart {...p} layer="alerts" />,
};

// Cards whose own data is regional (the rest chart global forecasts, whatever layer brought them).
const TITLES = { alerts: 'Alerts', reports: 'Storm reports', fires: 'Fires', reservoirs: 'Reservoirs', snowpack: 'Snowpack', drought: 'Drought' };

export default function DataDeck({ layers, label, ...props }) {
  const ids = deckCards(layers).filter((id) => CARDS[id]);
  // A card whose every layer has nothing at the map's center says so, rather than "nothing in view".
  const b = props.bounds;
  const away = new Set(b ? uncovered(layers, { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 }).map((u) => u.id) : []);
  const offMap = (id) => {
    if (!TITLES[id]) return null;
    const from = cardLayers(id, layers);
    return from.length > 0 && from.every((l) => away.has(l)) ? COVERAGE[from[0]].where : null;
  };
  return (
    <section className="data-deck" aria-labelledby="data-deck-title">
      <div className="data-deck-head">
        <h2 id="data-deck-title">Data Deck</h2>
        <p className="aside">
          {label}, next 48 hours. Hover or tap a chart to move the map to that hour; tap the map to chart another spot.
        </p>
      </div>
      <div className="deck-cards" role="list" tabIndex={0} aria-label={`${ids.length} charts; scroll sideways on small screens`}>
        {ids.map((id) => {
          const Card = CARDS[id];
          const where = offMap(id);
          return (
            <div key={id} role="listitem" className="deck-slot">
              <CardId.Provider value={id}>
                {where ? (
                  <Frame title={TITLES[id] ?? id}>
                    <Empty>This covers {where} only, so there’s nothing to chart here.</Empty>
                  </Frame>
                ) : (
                  <ViewBoundary name={`${TITLES[id] ?? id} card`} resetKey={`${props.focus?.lat},${props.focus?.lon}`}>
                    <Card label={label} {...props} />
                  </ViewBoundary>
                )}
              </CardId.Provider>
            </div>
          );
        })}
      </div>
    </section>
  );
}
