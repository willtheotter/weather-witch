// Picks the details card for whatever marker was clicked.
import WaterDetails from './WaterDetails.jsx';
import { AirDetails, FireDetails, QuakeDetails, SnowDetails } from './HazardDetails.jsx';

const CARDS = { fire: FireDetails, quake: QuakeDetails, air: AirDetails, snow: SnowDetails };
const WATER = new Set(['reservoir', 'gauge', 'flood']);

export default function MapDetails({ selection, units, imperial, colors, place, onClose }) {
  if (WATER.has(selection.kind)) return <WaterDetails selection={selection} imperial={imperial} colors={colors} onClose={onClose} />;
  const Card = CARDS[selection.kind];
  if (!Card) return null;
  return (
    <Card key={selection.item.id} item={selection.item} units={units} imperial={imperial} colors={colors} place={place} onClose={onClose} />
  );
}
