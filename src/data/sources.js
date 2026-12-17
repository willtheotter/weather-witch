// Every data source Weather Witch uses, grouped for the About & Sources
// page. Keep this in step with the hosts the app and Worker call.

export const SOURCE_GROUPS = [
  {
    title: 'Weather and forecasts',
    sources: [
      {
        name: 'Open-Meteo',
        url: 'https://open-meteo.com/',
        use: 'Forecasts, model comparisons and ensembles, the daily record since 1940, air quality, marine and river-flow forecasts, place search and elevation.',
        license: 'CC BY 4.0',
      },
      { name: 'Copernicus (ECMWF ERA5 reanalysis, CAMS)', url: 'https://atmosphere.copernicus.eu/', use: 'The historical record and air-composition forecasts behind Open-Meteo’s data.' },
      { name: 'National Weather Service', url: 'https://www.weather.gov/', use: 'Official watches, warnings and advisories (US).' },
      { name: 'NOAA Climate Prediction Center', url: 'https://www.cpc.ncep.noaa.gov/', use: 'Seasonal outlooks and the El Niño index.' },
      { name: 'NOAA National Hurricane Center', url: 'https://www.nhc.noaa.gov/', use: 'Active tropical storms and hurricanes.' },
      { name: 'RainViewer', url: 'https://www.rainviewer.com/', use: 'Radar on the map.' },
      { name: 'Iowa Environmental Mesonet', url: 'https://mesonet.agron.iastate.edu/', use: 'Satellite cloud imagery on the map.' },
    ],
  },
  {
    title: 'Disasters',
    sources: [
      { name: 'USGS Earthquake Hazards Program', url: 'https://earthquake.usgs.gov/', use: 'Recent earthquakes.' },
      { name: 'National Interagency Fire Center (WFIGS)', url: 'https://www.nifc.gov/', use: 'Wildfire locations and perimeters (US).' },
      { name: 'NASA FIRMS', url: 'https://firms.modaps.eosdis.nasa.gov/', use: 'Satellite heat detections from active fires.' },
      { name: 'NASA EONET', url: 'https://eonet.gsfc.nasa.gov/', use: 'Natural events around the world.' },
      { name: 'NOAA Storm Events Database (NCEI)', url: 'https://www.ncdc.noaa.gov/stormevents/', use: 'Past storms near you (US).' },
      { name: 'IBTrACS (NOAA NCEI)', url: 'https://www.ncei.noaa.gov/products/international-best-track-archive', use: 'Historical hurricane tracks.' },
      { name: 'US Drought Monitor', url: 'https://droughtmonitor.unl.edu/', use: 'Drought levels and county drought history (US).' },
      { name: 'FCC Area API', url: 'https://geo.fcc.gov/', use: 'Finding your county for drought history (US).' },
    ],
  },
  {
    title: 'Water, air and climate',
    sources: [
      { name: 'USGS Water Data', url: 'https://waterdata.usgs.gov/', use: 'River and stream gauges.' },
      { name: 'NOAA National Water Prediction Service', url: 'https://water.noaa.gov/', use: 'River forecasts and flood stages.' },
      { name: 'NOAA Tides and Currents', url: 'https://tidesandcurrents.noaa.gov/', use: 'Tides and water levels.' },
      { name: 'USDA NRCS (SNOTEL)', url: 'https://www.nrcs.usda.gov/', use: 'Snowpack and reservoirs.' },
      { name: 'California DWR (CDEC)', url: 'https://cdec.water.ca.gov/', use: 'California reservoirs and snow.' },
      { name: 'AirNow (EPA and partners)', url: 'https://www.airnow.gov/', use: 'Air-quality monitors.' },
      { name: 'NOAA Global Monitoring Laboratory', url: 'https://gml.noaa.gov/ccgg/trends/', use: 'Carbon dioxide at Mauna Loa.' },
    ],
  },
  {
    title: 'Maps',
    sources: [
      { name: 'Esri', url: 'https://www.esri.com/', use: 'Base maps, satellite imagery and topographic maps.' },
      { name: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', use: 'Map data in the base maps.', license: 'ODbL' },
      { name: 'OpenTopoMap', url: 'https://opentopomap.org/', use: 'The terrain map style.', license: 'CC BY-SA' },
      { name: 'USGS The National Map', url: 'https://www.usgs.gov/programs/national-geospatial-program/national-map', use: 'US topographic and water maps.' },
      { name: 'AWS Terrain Tiles', url: 'https://registry.opendata.aws/terrain-tiles/', use: 'Elevation for the 3D view.' },
    ],
  },
];
