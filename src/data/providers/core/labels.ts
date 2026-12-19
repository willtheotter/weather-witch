// What each provider gives the page, in plain words, for notices like
// "Couldn't load river forecasts". Typed against ProviderId so a new
// provider can't be added without one. (The APIs & Data page will build on
// this in src/data/apiSources.ts.)
import type { ProviderId } from './types';

export const PROVIDER_LABEL: Record<ProviderId, string> = {
  'open-meteo-forecast': 'the forecast',
  'open-meteo-geocoding': 'place search',
  'open-meteo-archive': 'past weather',
  'rcc-acis': 'station climate records',
  'open-meteo-air': 'air quality',
  'open-meteo-ensemble': 'forecast confidence',
  'open-meteo-marine': 'ocean conditions',
  'open-meteo-flood': 'river flow',
  'open-meteo-climate': 'climate projections',
  'nws-alerts': 'weather alerts',
  'nws-wwa': 'alert areas on the map',
  'wpc-codsus': 'the current surface analysis (fronts, highs and lows)',
  'wpc-fronts': 'forecast fronts',
  'spc-outlooks': 'the severe storm outlook',
  'spc-fire': 'the fire weather outlook',
  'wpc-ero': 'the flash flood outlook',
  'nws-obs': 'weather station observations',
  'nws-lsr': 'storm reports',
  'iem-radar': 'radar',
  'iem-hrrr': 'future radar',
  'iem-satellite': 'satellite clouds',
  'noaa-gfs': 'wind',
  rainviewer: 'radar',
  'nasa-firms': 'satellite fire detections',
  'nifc-wfigs': 'wildfire incidents',
  usdm: 'the drought map',
  pollen: 'pollen',
  'usgs-quakes': 'earthquakes',
  'nasa-eonet': 'natural events',
  'noaa-tides': 'tides',
  'noaa-nhc': 'tropical storms',
  'noaa-cpc': 'seasonal outlooks',
  'noaa-water': 'river forecasts',
  airnow: 'air monitors',
  'weather-witch-api': 'some extra data',
};
