// Notable weather and disaster events, worldwide library. Each one loads its
// daily record from the Open-Meteo archive (1940 onward) and can be replayed.
// A place shows events within about 250 km. The Los Angeles list lives in
// laEvents.js; add regions here the same way (verify dates and wording first).

import { LA_EVENTS } from './laEvents.js';
import { haversineKm } from '../lib/geo.js';

const OTHER_EVENTS = [
  {
    id: 'aug-2005-katrina',
    title: 'Hurricane Katrina',
    kind: 'Hurricane',
    start: '2005-08-27',
    end: '2005-08-31',
    place: { latitude: 29.9511, longitude: -90.0715, name: 'New Orleans' },
    summary: 'Katrina’s storm surge broke the levees protecting New Orleans and flooded most of the city, one of the deadliest and costliest disasters in US history.',
  },
  {
    id: 'oct-2012-sandy',
    title: 'Hurricane Sandy',
    kind: 'Hurricane',
    start: '2012-10-27',
    end: '2012-10-31',
    place: { latitude: 40.7128, longitude: -74.006, name: 'New York City' },
    summary: 'Sandy’s record storm surge flooded lower Manhattan, the subway system and coastal New Jersey and New York.',
  },
  {
    id: 'aug-2017-harvey',
    title: 'Hurricane Harvey',
    kind: 'Hurricane and flood',
    start: '2017-08-25',
    end: '2017-09-01',
    place: { latitude: 29.7604, longitude: -95.3698, name: 'Houston' },
    summary: 'Harvey stalled over southeast Texas for days, dropping more rain than any US tropical system on record and flooding much of Houston.',
  },
  {
    id: 'sep-2017-maria',
    title: 'Hurricane Maria',
    kind: 'Hurricane',
    start: '2017-09-19',
    end: '2017-09-22',
    place: { latitude: 18.4655, longitude: -66.1057, name: 'San Juan' },
    summary: 'Maria crossed Puerto Rico as a powerful hurricane, destroying the electric grid and leaving the island without power for months.',
  },
  {
    id: 'sep-2022-ian',
    title: 'Hurricane Ian',
    kind: 'Hurricane',
    start: '2022-09-27',
    end: '2022-09-30',
    place: { latitude: 26.6406, longitude: -81.8723, name: 'Fort Myers' },
    summary: 'Ian came ashore in southwest Florida with a catastrophic storm surge around Fort Myers and Sanibel Island.',
  },
  {
    id: 'sep-2024-helene',
    title: 'Hurricane Helene',
    kind: 'Hurricane and flood',
    start: '2024-09-25',
    end: '2024-09-29',
    place: { latitude: 35.5951, longitude: -82.5515, name: 'Asheville' },
    summary: 'Helene’s remnants brought historic flooding to the southern Appalachians, devastating western North Carolina far from the coast.',
  },
  {
    id: 'nov-2018-camp-fire',
    title: 'Camp Fire',
    kind: 'Wind and fire',
    start: '2018-11-07',
    end: '2018-11-12',
    place: { latitude: 39.7596, longitude: -121.6219, name: 'Paradise' },
    summary: 'Driven by strong, dry northeast winds, the Camp Fire destroyed the town of Paradise, the deadliest wildfire in California history.',
  },
  {
    id: 'jun-2021-heat-dome',
    title: 'Pacific Northwest heat dome',
    kind: 'Heat',
    start: '2021-06-25',
    end: '2021-07-02',
    place: { latitude: 45.5152, longitude: -122.6784, name: 'Portland' },
    summary: 'A record heat dome sent temperatures far above anything on record in Portland, Seattle and British Columbia.',
  },
  {
    id: 'feb-2021-texas-freeze',
    title: 'February 2021 Texas freeze',
    kind: 'Snow and cold',
    start: '2021-02-12',
    end: '2021-02-20',
    place: { latitude: 30.2672, longitude: -97.7431, name: 'Austin' },
    summary: 'An Arctic outbreak brought days of extreme cold to Texas and caused a collapse of the state’s power grid.',
  },
  {
    id: 'dec-2021-marshall-fire',
    title: 'Marshall Fire',
    kind: 'Wind and fire',
    start: '2021-12-29',
    end: '2021-12-31',
    place: { latitude: 39.9536, longitude: -105.1694, name: 'Louisville, Colorado' },
    summary: 'Hurricane-force downslope winds drove a grass fire through suburbs between Boulder and Denver in late December, destroying about a thousand homes.',
  },
  {
    id: 'sep-2013-colorado-floods',
    title: 'September 2013 Colorado floods',
    kind: 'Rain and flood',
    start: '2013-09-09',
    end: '2013-09-16',
    place: { latitude: 40.015, longitude: -105.2705, name: 'Boulder' },
    summary: 'A week of extraordinary rain along the Front Range sent floods down the canyons around Boulder and Lyons.',
  },
  {
    id: 'may-2011-joplin',
    title: 'Joplin tornado',
    kind: 'Tornado',
    start: '2011-05-21',
    end: '2011-05-23',
    place: { latitude: 37.0842, longitude: -94.5133, name: 'Joplin' },
    summary: 'A violent EF5 tornado tore through Joplin, Missouri, one of the deadliest single tornadoes in US history.',
  },
  {
    id: 'may-2013-moore',
    title: 'Moore tornado',
    kind: 'Tornado',
    start: '2013-05-19',
    end: '2013-05-21',
    place: { latitude: 35.3395, longitude: -97.4867, name: 'Moore, Oklahoma' },
    summary: 'An EF5 tornado crossed Moore, Oklahoma, destroying neighborhoods and two elementary schools.',
  },
  {
    id: 'aug-2023-lahaina',
    title: 'Lahaina fire',
    kind: 'Wind and fire',
    start: '2023-08-07',
    end: '2023-08-10',
    place: { latitude: 20.8783, longitude: -156.6825, name: 'Lahaina' },
    summary: 'Strong winds from a passing hurricane far to the south fanned a fire that destroyed the historic town of Lahaina on Maui.',
  },
];

export const NOTABLE_EVENTS = [...LA_EVENTS, ...OTHER_EVENTS];

/** Notable events near a place, nearest first. */
export function notableEventsNear(place, radiusKm = 250) {
  return NOTABLE_EVENTS.map((e) => ({ ...e, distanceKm: haversineKm(place.latitude, place.longitude, e.place.latitude, e.place.longitude) }))
    .filter((e) => e.distanceKm <= radiusKm)
    .sort((a, b) => (a.start < b.start ? 1 : -1));
}
