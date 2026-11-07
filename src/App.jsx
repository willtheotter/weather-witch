import { useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import PlaceBar from './components/PlaceBar.jsx';
import NowSection from './sections/NowSection.jsx';
import ForecastSection from './sections/ForecastSection.jsx';
import MapsSection from './sections/MapsSection.jsx';
import PastSection from './sections/PastSection.jsx';
import FireSection from './sections/FireSection.jsx';
import EnvironmentSection from './sections/EnvironmentSection.jsx';
import LearnSection from './sections/LearnSection.jsx';
import { DEFAULT_PLACE } from './config.js';
import { usePersistentState } from './hooks/usePersistentState.js';
import { useResolvedTheme, useThemeColors } from './hooks/useTheme.js';
import { useWeatherData } from './hooks/useWeatherData.js';
import { useWeatherWatch } from './hooks/useWeatherWatch.js';
import { useSavedPlaces } from './places/useSavedPlaces.js';
import { readUrlState, writeUrlState } from './lib/urlState.js';
import { sceneFrom, sceneOverride } from './lib/scene.js';
import WeatherScene from './components/scene/WeatherScene.jsx';
import SkyHero from './components/SkyHero.jsx';

const TABS = [
  { id: 'now', label: 'Now' },
  { id: 'forecast', label: 'Forecast' },
  { id: 'maps', label: 'Maps' },
  { id: 'fire', label: 'Fire' },
  { id: 'earth', label: 'Environment' },
  { id: 'past', label: 'Past' },
  { id: 'learn', label: 'Learn' },
];

const REFRESH_MS = 10 * 60 * 1000;
const fromUrl = readUrlState();

export default function App() {
  // A shared link wins; otherwise restore the last session.
  const [storedPlace, setStoredPlace] = usePersistentState('place', DEFAULT_PLACE);
  const [storedUnits, setStoredUnits] = usePersistentState('units', 'imperial');
  const [place, setPlace] = useState(fromUrl.place ?? storedPlace);
  const [units, setUnits] = useState(fromUrl.units ?? storedUnits);
  const [tab, setTab] = useState(fromUrl.tab ?? 'now');
  // New key so earlier light/dark choices don't hide the live sky.
  const [themePref, setThemePref] = usePersistentState('theme-v2', 'sky');
  const [preview, setPreview] = useState(() => window.location.search);
  const [notifications, setNotifications] = usePersistentState('notifications', false);
  const [refresh, setRefresh] = useState(0);

  const saved = useSavedPlaces();
  const weather = useWeatherData(place, units, refresh);

  // The sky follows the selected place's current weather. ?sky=storm&time=night
  // previews any other sky.
  const liveScene = useMemo(
    () => (weather.forecast.data ? sceneFrom(weather.forecast.data, units) : null),
    [weather.forecast.data, units]
  );
  const previewScene = useMemo(() => sceneOverride(preview, liveScene), [preview, liveScene]);
  const scene = previewScene ?? liveScene;
  const theme = useResolvedTheme(themePref, scene);
  const colors = useThemeColors(`${theme}-${themePref}-${scene?.key ?? ''}`);

  useEffect(() => {
    setStoredPlace(place);
    setStoredUnits(units);
    writeUrlState({ place, tab, units, keep: previewScene ? preview : null });
  }, [place, tab, units, setStoredPlace, setStoredUnits]);

  useEffect(() => {
    const id = setInterval(() => setRefresh((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  useWeatherWatch({ enabled: notifications, place, forecast: weather.forecast.data, alerts: weather.alerts.data });

  const choosePlace = (next) => {
    setPlace(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
    {themePref === 'sky' && <WeatherScene scene={scene} />}
    <div className="app">
      <Header onPlace={choosePlace} units={units} onUnits={setUnits} theme={themePref} onTheme={setThemePref} />
      <PlaceBar place={place} saved={saved} onPlace={choosePlace} />

      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tab"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'now' && (
        <SkyHero
          forecast={weather.forecast}
          scene={scene}
          units={units}
          previewing={Boolean(previewScene)}
          onEndPreview={() => setPreview('')}
        />
      )}

      <main className="sheet">
        {tab === 'now' && (
          <NowSection
            place={place}
            units={units}
            weather={weather}
            onPlace={choosePlace}
            notifications={notifications}
            onNotifications={setNotifications}
            refresh={refresh}
          />
        )}
        {tab === 'forecast' && <ForecastSection place={place} units={units} weather={weather} colors={colors} />}
        {tab === 'maps' && <MapsSection place={place} units={units} theme={theme} colors={colors} />}
        {tab === 'fire' && <FireSection place={place} units={units} weather={weather} theme={theme} colors={colors} />}
        {tab === 'earth' && <EnvironmentSection place={place} units={units} weather={weather} colors={colors} />}
        {tab === 'learn' && (
          <LearnSection
            place={place}
            units={units}
            weather={weather}
            onNavigate={(next) => {
              setTab(next);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {tab === 'past' && <PastSection place={place} units={units} weather={weather} colors={colors} theme={theme} />}
      </main>

      <footer className="credits">
        Weather data by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Alerts from the{' '}
        <a href="https://www.weather.gov/">National Weather Service</a>. Radar by{' '}
        <a href="https://www.rainviewer.com/">RainViewer</a>. Drought map from the{' '}
        <a href="https://droughtmonitor.unl.edu/">US Drought Monitor</a>. Fire perimeters from{' '}
        <a href="https://www.nifc.gov/">NIFC</a>; heat detections from <a href="https://firms.modaps.eosdis.nasa.gov/">NASA FIRMS</a>.
        Storm history from <a href="https://www.ncdc.noaa.gov/stormevents/">NOAA</a>; hurricane tracks from{' '}
        <a href="https://www.ncei.noaa.gov/products/international-best-track-archive">IBTrACS</a>. Seasonal outlooks and El Niño
        index from the <a href="https://www.cpc.ncep.noaa.gov/">Climate Prediction Center</a>. Air composition from{' '}
        <a href="https://atmosphere.copernicus.eu/">Copernicus CAMS</a>, river flow from{' '}
        <a href="https://www.globalfloods.eu/">GloFAS</a>, CO₂ from <a href="https://gml.noaa.gov/ccgg/trends/">NOAA GML</a>.
      </footer>
    </div>
    </>
  );
}
