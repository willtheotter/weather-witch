// How each risk outlook looks and reads on the map, in its legend and panel.
// Colors follow each center's own maps (SPC's green-yellow-orange-red-magenta
// ladder), so they match what forecasters and TV maps show. Every level also
// has its name and rank ("2 of 5"), so color is never the only cue.
import { OUTLOOK_LEVELS } from '../data/providers/outlooks';

export const OUTLOOK_LAYERS = {
  severe: {
    kind: 'severe',
    product: 'Severe storm outlook',
    center: 'NOAA Storm Prediction Center',
    credit: 'Severe outlook: <a href="https://www.spc.noaa.gov/" target="_blank" rel="noopener">NOAA Storm Prediction Center</a>',
    about: 'Where severe thunderstorms (large hail, damaging wind or tornadoes) are possible, for today and the next two days. Each level is a step up in how many storms, and how strong.',
    link: (day) => ({ text: 'Read SPC’s outlook and discussion', href: `https://www.spc.noaa.gov/products/outlook/day${day}otlk.html` }),
    colors: { TSTM: '#9fd89f', MRGL: '#3fa34d', SLGT: '#f2d54a', ENH: '#ff9a3d', MDT: '#ff4040', HIGH: '#ff5cff' },
  },
  fireOutlook: {
    kind: 'fire',
    product: 'Fire weather outlook',
    center: 'NOAA Storm Prediction Center',
    credit: 'Fire outlook: <a href="https://www.spc.noaa.gov/" target="_blank" rel="noopener">NOAA Storm Prediction Center</a>',
    about: 'Where wind and dry air could make wildfires spread, and where lightning with little rain could start them, for today and tomorrow. Dry-thunderstorm areas have dashed edges.',
    link: (day) => ({ text: 'Read SPC’s fire weather outlook', href: `https://www.spc.noaa.gov/products/fire_wx/fwdy${day}.html` }),
    colors: { IDRT: '#c99a6a', SDRT: '#b5713a', ELEV: '#ffb05c', CRIT: '#ff4040', EXTM: '#ff5cff' },
  },
  floodOutlook: {
    kind: 'rain',
    product: 'Flash flood outlook',
    center: 'NOAA Weather Prediction Center',
    credit: 'Flash flood outlook: <a href="https://www.wpc.ncep.noaa.gov/" target="_blank" rel="noopener">NOAA Weather Prediction Center</a>',
    about: 'The chance that rain falls fast enough to cause flash flooding within 25 miles (40 km) of a point, for today and the next two days (WPC’s excessive rainfall outlook).',
    link: () => ({ text: 'Read WPC’s excessive rainfall outlook', href: 'https://www.wpc.ncep.noaa.gov/qpf/excessive_rainfall_outlook_ero.php' }),
    colors: { MRGL: '#3fa34d', SLGT: '#f2d54a', MDT: '#ff4040', HIGH: '#ff5cff' },
  },
};

export const isOutlookLayer = (id) => id in OUTLOOK_LAYERS;

/** Legend rows, lowest risk first. */
export const outlookRows = (id) => {
  const o = OUTLOOK_LAYERS[id];
  return OUTLOOK_LEVELS[o.kind].map((l) => ({ code: l.code, color: o.colors[l.code], label: l.label, meaning: l.meaning }));
};

const dayName = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const clock = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** "Day 1 outlook, Fri, Dec 18". */
export const outlookDayLabel = (day) => (day ? `Day ${day.day} outlook, ${dayName(day.from + 12 * 3600 * 1000 - 1)}` : '');
/** "Fri 7:00 AM to Sat 6:00 AM". */
export const outlookPeriod = (day) => (day ? `${clock(day.from)} to ${clock(day.to)}` : '');

/** Time-slider frames: each day at the middle of its period. */
export const outlookFrames = (days) => (days ?? []).map((d) => ({ time: Math.round(d.valid / 1000), kind: 'forecast', label: outlookDayLabel(d) }));
