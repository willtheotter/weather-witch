// The Data Deck under the map: one chart card per data type for the layers
// that are on, in the panel's order, all for the same point (the place, or
// wherever the map was tapped) and in step with the time slider. On phones
// the cards sit in a row you swipe through.
import { CardId } from './Card.jsx';
import { deckCards } from './deckCards.js';
import { CloudsCard, FireDangerCard, HumidityCard, PrecipCard, PressureCard, SnowCard, TemperatureCard, UvCard, WindCard } from './weatherCards.jsx';
import { OceanChart, SmokeChart } from './seaAirCards.jsx';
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
  aqi: SmokeChart,
  marine: OceanChart,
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

export default function DataDeck({ layers, label, ...props }) {
  const ids = deckCards(layers).filter((id) => CARDS[id]);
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
          return (
            <div key={id} role="listitem" className="deck-slot">
              <CardId.Provider value={id}>
                <Card label={label} {...props} />
              </CardId.Provider>
            </div>
          );
        })}
      </div>
    </section>
  );
}
