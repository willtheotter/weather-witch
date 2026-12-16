// What kind of place this is and which hazards matter here, so pages can lead
// with what's relevant (hurricanes in Miami, snow in Denver, quakes in Tokyo,
// fire and Santa Anas in LA) instead of assuming Los Angeles.

const box = (lat, lon, [s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e;

// Rough boxes. They decide what to show first, not anything safety-critical.
const AREAS = {
  usWest: [31, -125, 49.5, -102],
  usFireStates: [31, -125, 49.5, -103],
  tornadoAlley: [28, -105, 45, -82],
  usEastOfRockies: [24, -105, 50, -66],
  atlanticHurricane: [8, -100, 45, -55],
  eastPacificHurricane: [8, -120, 26, -85],
  westPacificTyphoon: [3, 100, 42, 165],
  northIndianCyclone: [5, 60, 25, 100],
  southernCyclone: [-32, 30, -5, 180],
  australiaFire: [-44, 112, -10, 155],
  mediterranean: [30, -10, 46, 40],
  chileFire: [-45, -75, -28, -68],
  cascades: [40, -123.5, 49.5, -120],
  alaska: [51, -180, 72, -129],
  hawaii: [18, -161, 23, -154],
  iceland: [63, -25, 67, -13],
  japan: [30, 128, 46, 146],
  indonesiaPhilippines: [-11, 94, 20, 142],
  italy: [36, 6, 47, 19],
  centralAmerica: [7, -93, 20, -77],
  andes: [-45, -80, 10, -64],
  pacificRim: [-60, 100, 65, -60], // wraps: handled below
};

const inPacificRim = (lat, lon) => lon >= 100 || lon <= -100;

const LEVEL = { high: 3, medium: 2, low: 1 };

export const HAZARDS = {
  wildfire: { label: 'Wildfire', layer: 'fires' },
  quakes: { label: 'Earthquakes', layer: 'quakes' },
  hurricane: { label: 'Hurricanes and tropical storms', layer: 'alerts' },
  tornado: { label: 'Severe storms and tornadoes', layer: 'alerts' },
  flood: { label: 'Floods', layer: 'water' },
  heat: { label: 'Extreme heat', layer: 'temperature' },
  winter: { label: 'Winter storms', layer: 'snow' },
  drought: { label: 'Drought', layer: 'drought' },
  tsunami: { label: 'Tsunamis', layer: 'quakes' },
  volcano: { label: 'Volcanoes', layer: 'quakes' },
};

/**
 * place: { latitude, longitude, countryCode, admin1, name }
 * ring:  result of sampleRing (optional)
 * quakes: { count, strongest } within 300 km this week (optional)
 */
export function regionProfile(place, { ring, quakes } = {}) {
  const lat = place.latitude;
  const lon = place.longitude;
  const us = place.countryCode ? place.countryCode === 'US' : box(lat, lon, [18, -180, 72, -64]);
  const elevation = ring?.center?.elevation ?? null;
  // Sea level shows up as 0 m in the elevation data.
  const coastal = Boolean(ring?.ring?.some((p) => p.km <= 45 && p.elevation !== null && p.elevation <= 0.5));
  const absLat = Math.abs(lat);

  let setting = 'inland';
  if (coastal) setting = 'coast';
  else if (elevation !== null && elevation >= 1500) setting = 'mountains';
  else if (elevation !== null && ring?.ring?.some((p) => p.elevation - elevation > 800)) setting = 'foothills';

  const hazards = [];
  const add = (id, level, why) => hazards.push({ id, level, why, ...HAZARDS[id] });

  // Earthquakes: what actually happened nearby this week, plus known zones.
  const qCount = quakes?.count ?? 0;
  if (qCount >= 15) add('quakes', 'high', `${qCount} earthquakes within 190 miles this week`);
  else if (qCount >= 3 || box(lat, lon, AREAS.japan) || box(lat, lon, AREAS.indonesiaPhilippines) || box(lat, lon, AREAS.alaska))
    add('quakes', qCount >= 3 ? 'medium' : 'medium', qCount ? `${qCount} earthquakes nearby this week` : 'An active earthquake zone');
  else if (qCount > 0) add('quakes', 'low', 'Occasional earthquakes nearby');

  // Wildfire.
  if (us && box(lat, lon, AREAS.usFireStates)) add('wildfire', 'high', 'Western US fire country');
  else if (box(lat, lon, AREAS.australiaFire) || box(lat, lon, AREAS.mediterranean) || box(lat, lon, AREAS.chileFire))
    add('wildfire', 'high', 'A dry-summer climate where fires spread fast');
  else if (absLat < 60) add('wildfire', 'low', 'Fires are possible in dry spells');

  // Tropical storms: coasts in the active basins.
  const basin =
    (box(lat, lon, AREAS.atlanticHurricane) && 'Atlantic hurricane') ||
    (box(lat, lon, AREAS.eastPacificHurricane) && 'eastern Pacific hurricane') ||
    (box(lat, lon, AREAS.westPacificTyphoon) && 'typhoon') ||
    (box(lat, lon, AREAS.northIndianCyclone) && 'cyclone') ||
    (box(lat, lon, AREAS.southernCyclone) && 'cyclone');
  if (basin) add('hurricane', coastal ? 'high' : 'medium', `In the ${basin} zone${coastal ? ', on the coast' : ''}`);

  // Tornadoes and severe storms.
  if (us && box(lat, lon, AREAS.tornadoAlley)) add('tornado', 'high', 'Tornado Alley and the central US');
  else if (us && box(lat, lon, AREAS.usEastOfRockies)) add('tornado', 'medium', 'Severe thunderstorms are common east of the Rockies');

  // Winter storms.
  const high = (elevation ?? 0) >= 1800 || ((elevation ?? 0) >= 1400 && absLat >= 35);
  if (absLat >= 42 || high) add('winter', 'high', high ? 'High elevation: snow is routine' : 'Cold winters at this latitude');
  else if (absLat >= 35 || (elevation ?? 0) >= 1000) add('winter', 'medium', 'Snow and ice some winters');

  // Heat.
  if (absLat < 38 && !coastal && (elevation ?? 0) < 1500) add('heat', 'high', 'Hot inland summers');
  else if (absLat < 45) add('heat', 'medium', 'Heat waves in summer');

  // Drought.
  if ((us && box(lat, lon, AREAS.usWest)) || box(lat, lon, AREAS.australiaFire) || box(lat, lon, AREAS.mediterranean))
    add('drought', 'high', 'A dry climate where drought is common');
  else add('drought', 'low', 'Dry spells now and then');

  // Floods: everywhere, worse on low coasts.
  add('flood', coastal && (elevation ?? 99) < 30 ? 'high' : 'medium', coastal ? 'Low ground near the coast' : 'Heavy rain can flood rivers and streets');

  // Tsunamis and volcanoes only where they apply.
  if (coastal && (inPacificRim(lat, lon) || qCount >= 3)) add('tsunami', 'medium', 'A coast exposed to tsunamis');
  const volcanic = ['cascades', 'alaska', 'hawaii', 'iceland', 'japan', 'indonesiaPhilippines', 'italy', 'centralAmerica', 'andes'].some((k) =>
    box(lat, lon, AREAS[k])
  );
  if (volcanic) add('volcano', 'medium', 'Near active volcanoes');

  hazards.sort((a, b) => LEVEL[b.level] - LEVEL[a.level]);

  const areaName = place.admin1 ?? place.country ?? place.name;
  const label = `${areaName} ${setting === 'coast' ? 'coast' : setting}`;

  return {
    label,
    us,
    coastal,
    elevation,
    setting,
    hazards,
    top: hazards.filter((h) => h.level === 'high').slice(0, 4),
    // Which data sources work here, so pages can say so instead of showing blanks.
    coverage: {
      nwsAlerts: us,
      riverGauges: us,
      reservoirs: us && lon < -100,
      snowpack: us && lon < -100,
      airMonitors: us,
      droughtMonitor: us,
      firePerimeters: us,
    },
  };
}
