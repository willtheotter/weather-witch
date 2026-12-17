import { useMemo } from 'react';
import { useAsync } from './useAsync.js';
import { useTick } from './useTick.js';
import {
  getAirQuality,
  getForecast,
  getModelComparison,
  getRecentPrecip,
} from '../api/openMeteo.js';
import { getAlerts } from '../api/nws.js';
import { airQualityNow, getAirNow } from '../data/providers/air';
import { getClimateRecord } from '../data/providers/records';
import { getEnsembleDaily } from '../api/ensemble.js';
import { dailyEnsemble } from '../lib/ensemble.js';
import { modelConfidence } from '../lib/confidence.js';
import { parseRecord, recordInUnits, todayInContext } from '../lib/climate.js';
import { detectSignals } from '../lib/signals.js';

/**
 * Everything the app knows about one place, fetched in parallel.
 * `refresh` changes every few minutes so data stays current while open.
 */
export function useWeatherData(place, units, refresh) {
  const where = [place.latitude, place.longitude];
  // Places from geolocation have no country code; ask the NWS anyway.
  const maybeUS = place.countryCode === 'US' || place.countryCode === undefined;

  // The periodic refresh keeps what's on screen until the new answer arrives.
  const here = where.join(',');
  const forecast = useAsync(() => getForecast(place, units), [...where, units, refresh], `${here},${units}`);
  const models = useAsync(() => getModelComparison(place, units), [...where, units]);
  // Alerts change by the minute: check every 60 s while the page is visible
  // (the adapter and the Worker both cache for 60 s, so this never polls faster).
  const alertTick = useTick(60 * 1000);
  const alerts = useAsync(() => (maybeUS ? getAlerts(place) : Promise.resolve(null)), [...where, maybeUS, refresh, alertTick], `${here},${maybeUS}`);
  const air = useAsync(() => getAirQuality(place), [...where, refresh], here);
  // A measured AirNow reading beats the model where there's a monitor nearby (US).
  const airnow = useAsync(() => (maybeUS ? getAirNow(place).catch(() => null) : Promise.resolve(null)), [...where, maybeUS, refresh], `${here},${maybeUS}`);
  const airNow = useMemo(
    () => ({
      data: airQualityNow(airnow.data, air.data),
      loading: airnow.loading || (air.loading && !air.data),
      error: !airnow.data?.aqi && air.error ? air.error : null,
    }),
    [airnow.data, airnow.loading, air.data, air.loading, air.error]
  );
  const climate = useAsync(() => getClimateRecord(place).then(parseRecord), where);
  const recent = useAsync(() => getRecentPrecip(place), where);
  const ensemble = useAsync(() => getEnsembleDaily(place, units), [...where, units]);
  const ensembleDays = useMemo(() => dailyEnsemble(ensemble.data), [ensemble.data]);

  const confidence = useMemo(() => (models.data ? modelConfidence(models.data, units) : []), [models.data, units]);
  const climateInUnits = useMemo(() => recordInUnits(climate.data, units), [climate.data, units]);

  const signals = useMemo(
    () => (forecast.data ? detectSignals(place, forecast.data, units, alerts.data) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [forecast.data, alerts.data, units, place.latitude, place.longitude]
  );

  const context = useMemo(() => {
    if (!forecast.data || !climateInUnits) return null;
    const today = forecast.data.daily.time[0];
    return todayInContext(climateInUnits, today.slice(5, 10), forecast.data.daily.temperature_2m_max[0]);
  }, [forecast.data, climateInUnits]);

  return {
    forecast,
    models,
    alerts,
    air,
    airNow,
    climate,
    climateInUnits,
    recent,
    ensemble,
    ensembleDays,
    confidence,
    signals,
    context,
    maybeUS,
  };
}

/**
 * Starts loading the forecast in other units so switching °F/°C is quick.
 * The shared request cache keeps the answer for the next few minutes.
 */
export function prefetchForecast(place, units) {
  getForecast(place, units).catch(() => {});
}
