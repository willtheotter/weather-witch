// Storm replays for the Past page: notable Los Angeles–area events played
// back hour by hour from archives. Radar: NOAA NEXRAD via the Iowa
// Environmental Mesonet (IEM). Fronts: WPC coded surface analyses from IEM's
// text archive. Fire detections: NASA FIRMS (VIIRS). Charts: the Open-Meteo
// historical archive (ERA5 reanalysis) at the event's place.
//
// Stories are kept to what was widely reported; numbers that matter come from
// the charts, which read the archive directly.

export const REPLAY_EVENTS = [
  {
    id: 'jan-2025-fires',
    title: 'Palisades and Eaton fires, January 2025',
    short: 'Palisades & Eaton fires',
    kind: 'Wind and fire',
    start: '2025-01-07T08:00:00Z', // midnight in Los Angeles
    hours: 72,
    center: [34.1, -118.35],
    zoom: 8.2,
    place: { name: 'Pacific Palisades', latitude: 34.05, longitude: -118.53 },
    layers: ['fires', 'radar'],
    fires: { west: -118.9, south: 33.9, east: -117.8, north: 34.4, date: '2025-01-07', days: 3 },
    charts: ['wind_gusts_10m', 'relative_humidity_2m'],
    story: [
      'A strong Santa Ana wind event swept down from the mountains on January 7. The National Weather Service had warned of a “particularly dangerous situation” for fire, with damaging gusts and very dry air.',
      'The Palisades Fire started that morning near Pacific Palisades, and the Eaton Fire that evening in Eaton Canyon above Altadena. Driven by the wind, both spread into neighborhoods within hours.',
      'Together they destroyed thousands of homes and other buildings and took many lives, among the most destructive wildfires in California’s history.',
    ],
    watch: 'Watch the satellite fire detections appear and grow as the gusts peak and the humidity falls below 10%.',
  },
  {
    id: 'feb-2024-atmospheric-river',
    title: 'Atmospheric river, February 2024',
    short: 'February 2024 atmospheric river',
    kind: 'Rain',
    start: '2024-02-04T00:00:00Z',
    hours: 72,
    center: [34.3, -119.2],
    zoom: 5.6,
    place: { name: 'Downtown Los Angeles', latitude: 34.05, longitude: -118.24 },
    layers: ['radar', 'fronts'],
    charts: ['precipitation', 'wind_gusts_10m'],
    story: [
      'A long, narrow band of Pacific moisture, an atmospheric river, reached Southern California on February 4, behind a storm that had already soaked the north of the state.',
      'The storm slowed to a near standstill over Los Angeles. Heavy rain fell for two days, setting daily records, and the saturated hills gave way in hundreds of mudslides and debris flows.',
    ],
    watch: 'Watch the radar band stall over the Los Angeles basin while the rain chart climbs hour after hour.',
  },
  {
    id: 'aug-2023-hilary',
    title: 'Tropical Storm Hilary, August 2023',
    short: 'Tropical Storm Hilary',
    kind: 'Tropical storm',
    start: '2023-08-19T12:00:00Z',
    hours: 60,
    center: [32.5, -116.5],
    zoom: 5,
    place: { name: 'Downtown Los Angeles', latitude: 34.05, longitude: -118.24 },
    layers: ['radar', 'fronts'],
    charts: ['precipitation', 'wind_gusts_10m'],
    story: [
      'Hurricane Hilary weakened as it moved up the Baja California coast. Forecasters issued the first tropical storm warning ever for Southern California.',
      'Hilary crossed into California as a tropical storm on August 20, the first to reach Southern California in decades, bringing record August rain, flooding in the deserts and mountains, and mudslides.',
    ],
    watch: 'Watch the storm’s spiral of rain bands move north out of Mexico and across Southern California.',
  },
];

export const REPLAY_CREDITS = [
  { label: 'Radar', text: 'NOAA NEXRAD composite, archived by the Iowa Environmental Mesonet (Iowa State University)', url: 'https://mesonet.agron.iastate.edu/' },
  { label: 'Fronts', text: 'NOAA Weather Prediction Center coded surface analyses, from the Iowa Environmental Mesonet text archive', url: 'https://www.wpc.ncep.noaa.gov/' },
  { label: 'Fire detections', text: 'NASA FIRMS, VIIRS (Suomi NPP) standard processing', url: 'https://firms.modaps.eosdis.nasa.gov/' },
  { label: 'Charts', text: 'Open-Meteo historical weather (ERA5 reanalysis, CC BY 4.0)', url: 'https://open-meteo.com/' },
];

/** Hourly frame times (epoch ms) for an event. */
export const replayFrames = (event) => Array.from({ length: event.hours }, (_, i) => Date.parse(event.start) + i * 3600_000);

/** IEM's archived NEXRAD composite for one moment, as a WMS-T tile URL for MapLibre. */
export const radarTiles = (ms) =>
  `https://mesonet.agron.iastate.edu/cgi-bin/wms/nexrad/n0q-t.cgi?service=WMS&request=GetMap&version=1.1.1&layers=nexrad-n0q-wmst&styles=&format=image/png&transparent=true&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&time=${new Date(ms).toISOString().slice(0, 19)}Z`;

/** The 3-hourly analysis time at or before `ms`. */
export const analysisTime = (ms) => {
  const d = new Date(ms);
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() - (d.getUTCHours() % 3));
  return d.getTime();
};

/** Fire detections seen by `ms` (FIRMS gives date and UTC time of each pass). */
export const firesBy = (detections, ms) =>
  (detections ?? []).filter((d) => Date.parse(`${d.date}T${d.time || '00:00'}:00Z`) <= ms);
