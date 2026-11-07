// Starter set of notable Los Angeles–area weather events. Each one loads the
// daily record for its dates from the Open-Meteo archive (1940 onward).
// Verify wording and add sources before launch; extend with nationwide events
// from NOAA's Storm Events Database.

const DOWNTOWN = { latitude: 34.0522, longitude: -118.2437, name: 'Downtown Los Angeles' };

export const LA_EVENTS = [
  {
    id: 'jan-2025-santa-ana',
    title: 'January 2025 windstorm and fires',
    kind: 'Wind and fire',
    start: '2025-01-05',
    end: '2025-01-12',
    place: { latitude: 34.0459, longitude: -118.5265, name: 'Pacific Palisades' },
    summary:
      'An extreme Santa Ana wind event drove the Palisades and Eaton fires, among the most destructive wildfires in California history.',
  },
  {
    id: 'feb-2024-atmospheric-river',
    title: 'February 2024 atmospheric river',
    kind: 'Rain',
    start: '2024-02-02',
    end: '2024-02-08',
    place: DOWNTOWN,
    summary:
      'A slow-moving storm stalled over Los Angeles, bringing days of heavy rain and hundreds of mudslides across the hills.',
  },
  {
    id: 'aug-2023-hilary',
    title: 'Tropical Storm Hilary',
    kind: 'Tropical storm',
    start: '2023-08-17',
    end: '2023-08-23',
    place: DOWNTOWN,
    summary:
      'The remnants of Hurricane Hilary brought Southern California its first-ever tropical storm warning and record August rain.',
  },
  {
    id: 'feb-2023-blizzard',
    title: 'February 2023 mountain blizzard',
    kind: 'Snow and cold',
    start: '2023-02-21',
    end: '2023-02-28',
    place: { latitude: 34.2439, longitude: -116.9114, name: 'Big Bear Lake' },
    summary:
      'A cold storm brought rare blizzard warnings to the mountains around Los Angeles and buried mountain communities in snow.',
  },
  {
    id: 'sep-2022-heat',
    title: 'September 2022 heat wave',
    kind: 'Heat',
    start: '2022-08-30',
    end: '2022-09-10',
    place: DOWNTOWN,
    summary:
      'A long-lasting heat dome set records across California and pushed the state power grid to its limit.',
  },
  {
    id: 'sep-2020-heat',
    title: 'Labor Day 2020 heat',
    kind: 'Heat',
    start: '2020-09-03',
    end: '2020-09-09',
    place: { latitude: 34.1683, longitude: -118.6059, name: 'Woodland Hills' },
    summary: "Woodland Hills set Los Angeles County's all-time record high temperature.",
  },
  {
    id: 'nov-2018-woolsey',
    title: 'Woolsey Fire',
    kind: 'Wind and fire',
    start: '2018-11-06',
    end: '2018-11-14',
    place: { latitude: 34.0259, longitude: -118.7798, name: 'Malibu' },
    summary: 'Santa Ana winds pushed the Woolsey Fire from the Simi Hills to the coast at Malibu.',
  },
  {
    id: 'jan-2005-storms',
    title: 'January 2005 storms',
    kind: 'Rain',
    start: '2005-01-06',
    end: '2005-01-12',
    place: DOWNTOWN,
    summary:
      'Nearly a week of rain soaked Southern California, ending with the deadly La Conchita landslide in Ventura County.',
  },
];
