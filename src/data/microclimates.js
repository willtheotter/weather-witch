// Microclimate zones for metro areas where a few miles changes everything.
// A place inside a region's box shows that region's strip on the Now tab.

export const MICROCLIMATE_REGIONS = [
  {
    id: 'la',
    label: 'Los Angeles area',
    contains: (p) => p.latitude >= 33.4 && p.latitude <= 34.9 && p.longitude >= -119.2 && p.longitude <= -116.0,
    zones: [
      { name: 'Santa Monica', kind: 'Beach', latitude: 34.0195, longitude: -118.4912 },
      { name: 'Downtown LA', kind: 'Basin', latitude: 34.0522, longitude: -118.2437 },
      { name: 'Woodland Hills', kind: 'Valley', latitude: 34.1683, longitude: -118.6059 },
      { name: 'Riverside', kind: 'Inland Empire', latitude: 33.9806, longitude: -117.3755 },
      { name: 'Big Bear Lake', kind: 'Mountains', latitude: 34.2439, longitude: -116.9114 },
      { name: 'Palm Springs', kind: 'Desert', latitude: 33.8303, longitude: -116.5453 },
    ],
  },
  {
    id: 'bay',
    label: 'San Francisco Bay Area',
    contains: (p) => p.latitude >= 37.0 && p.latitude <= 38.4 && p.longitude >= -123.0 && p.longitude <= -121.5,
    zones: [
      { name: 'Ocean Beach', kind: 'Coast', latitude: 37.7594, longitude: -122.5107 },
      { name: 'Downtown SF', kind: 'City', latitude: 37.7749, longitude: -122.4194 },
      { name: 'Oakland', kind: 'East Bay', latitude: 37.8044, longitude: -122.2712 },
      { name: 'San Jose', kind: 'South Bay', latitude: 37.3382, longitude: -121.8863 },
      { name: 'Walnut Creek', kind: 'Inland', latitude: 37.9101, longitude: -122.0652 },
    ],
  },
];

export const microclimateRegionFor = (place) => MICROCLIMATE_REGIONS.find((r) => r.contains(place)) ?? null;
