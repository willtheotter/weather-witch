import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import PlaceBar from './components/PlaceBar.jsx';
import TimeNav, { TimeBar, normalizeTab, timeOf } from './components/TimeNav.jsx';
import AlertsBanner from './components/AlertsBanner.jsx';
import PresentSection from './sections/PresentSection.jsx';
// Now loads with the app; every other page loads the first time it's opened.
const ForecastSection = lazy(() => import('./sections/ForecastSection.jsx'));
const MapsSection = lazy(() => import('./sections/MapsSection.jsx'));
const PastSection = lazy(() => import('./sections/PastSection.jsx'));
const HazardsSection = lazy(() => import('./sections/HazardsSection.jsx'));
const EnvironmentSection = lazy(() => import('./sections/EnvironmentSection.jsx'));
const LearnSection = lazy(() => import('./sections/LearnSection.jsx'));
import { UNIT_SYSTEMS } from './config.js';
import FirstVisit from './components/FirstVisit.jsx';
import { useRecentPlaces } from './places/recent.js';
import { usePersistentState } from './hooks/usePersistentState.js';
import { pageColors, useResolvedTheme, useThemeColors } from './hooks/useTheme.js';
import TimeHeader from './components/TimeHeader.jsx';
import { Loading } from './components/Status.jsx';
import { prefetchForecast, useWeatherData } from './hooks/useWeatherData.js';
import { useWeatherWatch } from './hooks/useWeatherWatch.js';
import { useRegion } from './hooks/useRegion.js';
import { placeKey, useSavedPlaces } from './places/useSavedPlaces.js';
import { readUrlState, writeUrlState } from './lib/urlState.js';
import { pageMeta } from './lib/pageMeta.js';
import { sceneFrom, sceneOverride } from './lib/scene.js';
import WeatherScene from './components/scene/WeatherScene.jsx';
import SkyHero from './components/SkyHero.jsx';
import './pages.css';
import './theme.css';

const REFRESH_MS = 10 * 60 * 1000;
const fromUrl = readUrlState();

function readStoredPlace() {
  try {
    const p = JSON.parse(localStorage.getItem('ww:place'));
    return p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? p : null;
  } catch {
    return null;
  }
}

/**
 * A shared link wins; otherwise the last place used on this device. With
 * neither (a first visit), ask for a region rather than assume one.
 */
export default function App() {
  const [start, setStart] = useState(() => fromUrl.place ?? readStoredPlace());
  const [recent, remember] = useRecentPlaces();
  if (!start) return <FirstVisit recent={recent} onPlace={setStart} />;
  return <WeatherApp initialPlace={start} recent={recent} remember={remember} />;
}

function WeatherApp({ initialPlace, recent, remember }) {
  const [, setStoredPlace] = usePersistentState('place', null);
  const [storedUnits, setStoredUnits] = usePersistentState('units', 'imperial');
  const [place, setPlace] = useState(initialPlace);
  const [units, setUnits] = useState(fromUrl.units ?? storedUnits);
  const [tab, setTabRaw] = useState(() => normalizeTab(fromUrl.tab ?? 'now'));
  // New key so earlier light/dark choices don't hide the live sky.
  const [themePref, setThemePref] = usePersistentState('theme-v2', 'sky');
  const [preview, setPreview] = useState(() => window.location.search);
  const [notifications, setNotifications] = usePersistentState('notifications', false);
  const [refresh, setRefresh] = useState(0);

  const setTab = (next) => setTabRaw(normalizeTab(next));
  const saved = useSavedPlaces();
  const weather = useWeatherData(place, units, refresh);
  const region = useRegion(place);

  // The sky follows the selected place's current weather. ?sky=storm&time=night
  // previews any other sky.
  const liveScene = useMemo(
    () =>
      weather.forecast.data
        ? sceneFrom(weather.forecast.data, units, { air: weather.air.data?.current, coastal: region.coastal })
        : null,
    [weather.forecast.data, weather.air.data, units, region.coastal]
  );
  const previewScene = useMemo(() => sceneOverride(preview, liveScene), [preview, liveScene]);
  const scene = previewScene ?? liveScene;
  const theme = useResolvedTheme(themePref, scene);
  const colors = useThemeColors(`${theme}-${themePref}-${scene?.key ?? ''}`);
  // Charts on Past and Future use that page's accent; everything else keeps the theme's.
  const time = timeOf(tab);
  const timeColors = useMemo(() => pageColors(colors, time, theme), [colors, time, theme]);

  // Sky-preview parameters stay in the link only while previewing, so ending
  // a preview also clears ?sky=… from the address bar.
  const keepPreview = previewScene ? preview : null;
  useEffect(() => {
    setStoredPlace(place);
    setStoredUnits(units);
    remember(place);
    writeUrlState({ place, tab, units, keep: keepPreview });
    // remember is a fresh function each render; recording on place changes is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, tab, units, keepPreview, setStoredPlace, setStoredUnits]);

  // Tab title and description follow the place, page and current weather.
  const current = weather.forecast.data?.current;
  useEffect(() => {
    const { title, description } = pageMeta({ place, tab, current, tempUnit: UNIT_SYSTEMS[units].temp });
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [place, tab, current, units]);

  useEffect(() => {
    const id = setInterval(() => setRefresh((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  useWeatherWatch({ enabled: notifications, place, forecast: weather.forecast.data, alerts: weather.alerts.data });

  const choosePlace = (next) => {
    setPlace(next);
    window.scrollTo({ top: 0 });
  };

  // Optional second argument opens Learn on a particular view (e.g. 'history').
  const [learnView, setLearnView] = useState({ view: 'course', n: 0 });
  const navigate = (next, view) => {
    if (next === 'learn' && view) setLearnView((v) => ({ view, n: v.n + 1 }));
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  // Open the Maps page on a given layer (used by hazard tiles and chips).
  const openMap = (layer) => {
    const url = new URL(window.location.href);
    let style = 'standard';
    try {
      style = JSON.parse(localStorage.getItem('ww.map.basemap')) || 'standard';
    } catch {
      // keep the default style
    }
    url.searchParams.set('map', `${layer}~${style}`);
    window.history.replaceState(window.history.state, '', url);
    navigate('maps');
  };

  return (
    <>
      {themePref === 'sky' && <WeatherScene scene={scene} />}
      <div className="app" data-time={timeOf(tab)}>
        <Header
          onPlace={choosePlace}
          recent={recent.filter((p) => placeKey(p) !== placeKey(place))}
          units={units}
          onUnits={setUnits}
          onPrefetchUnits={(other) => prefetchForecast(place, other)}
          theme={themePref} onTheme={setThemePref} />
        <PlaceBar place={place} saved={saved} onPlace={choosePlace} />

        <TimeBar tab={tab} onTab={navigate} />
        <TimeNav tab={tab} onTab={navigate} />

        {/* Active alerts come first on Now, in a slot that never changes height. */}
        {tab === 'now' && <AlertsBanner alerts={weather.alerts} region={region} place={place} />}

        {time !== 'other' && <TimeHeader time={time} place={place} weather={weather} region={region} compact={time === 'present'} />}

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
          <Suspense fallback={<Loading>Opening the page…</Loading>}>
          {tab === 'now' && (
            <PresentSection
              place={place}
              units={units}
              weather={weather}
              region={region}
              saved={saved}
              onNavigate={navigate}
              notifications={notifications}
              onNotifications={setNotifications}
              refresh={refresh}
            />
          )}
          {tab === 'forecast' && <ForecastSection place={place} units={units} weather={weather} colors={timeColors} region={region} onOpenTimeline={() => navigate('learn', 'history')} />}
          {tab === 'maps' && (
            <MapsSection place={place} units={units} theme={theme} colors={colors} saved={saved} savedPlaces={saved.places} onPlace={choosePlace} />
          )}
          {tab === 'hazards' && (
            <HazardsSection
              place={place}
              units={units}
              weather={weather}
              theme={theme}
              colors={colors}
              region={region}
              onOpenMap={openMap}
            />
          )}
          {tab === 'earth' && (
            <EnvironmentSection place={place} units={units} weather={weather} colors={colors} region={region} onOpenMap={openMap} />
          )}
          {tab === 'learn' && (
            <LearnSection
              key={learnView.n}
              initialView={learnView.view}
              place={place}
              units={units}
              weather={weather}
              onNavigate={navigate}
              region={region}
              onOpenMap={openMap}
            />
          )}
          {tab === 'past' && <PastSection place={place} units={units} weather={weather} colors={timeColors} theme={theme} region={region} />}
          </Suspense>
        </main>

        <footer className="credits">
          Weather data by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Alerts from the{' '}
          <a href="https://www.weather.gov/">National Weather Service</a>. Radar by{' '}
          <a href="https://www.rainviewer.com/">RainViewer</a>. Drought map from the{' '}
          <a href="https://droughtmonitor.unl.edu/">US Drought Monitor</a>. Fire perimeters from{' '}
          <a href="https://www.nifc.gov/">NIFC</a>; heat detections from <a href="https://firms.modaps.eosdis.nasa.gov/">NASA FIRMS</a>.
          Earthquakes from the <a href="https://earthquake.usgs.gov/">USGS</a>. River flow from{' '}
          <a href="https://waterdata.usgs.gov/">USGS Water Data</a> and the{' '}
          <a href="https://water.noaa.gov/">National Water Prediction Service</a>; reservoirs from{' '}
          <a href="https://www.nrcs.usda.gov/">NRCS</a> and <a href="https://cdec.water.ca.gov/">California DWR</a>. Storm history from{' '}
          <a href="https://www.ncdc.noaa.gov/stormevents/">NOAA</a>; hurricane tracks from{' '}
          <a href="https://www.ncei.noaa.gov/products/international-best-track-archive">IBTrACS</a>. Seasonal outlooks and El Niño
          index from the <a href="https://www.cpc.ncep.noaa.gov/">Climate Prediction Center</a>. Air composition from{' '}
          <a href="https://atmosphere.copernicus.eu/">Copernicus CAMS</a>; monitors from <a href="https://www.airnow.gov/">AirNow</a>.
          CO₂ from <a href="https://gml.noaa.gov/ccgg/trends/">NOAA GML</a>.
        </footer>
      </div>
    </>
  );
}
