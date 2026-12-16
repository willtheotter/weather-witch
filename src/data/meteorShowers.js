// Major annual meteor showers. Peak dates shift by about a day from year to
// year; rates are the best-case hourly count under a dark sky with the
// radiant overhead (ZHR), so real counts are usually lower.
export const METEOR_SHOWERS = [
  { id: 'quadrantids', name: 'Quadrantids', start: '12-28', peak: '01-03', end: '01-12', zhr: 110, note: 'A short, sharp peak of only a few hours; best before dawn.' },
  { id: 'lyrids', name: 'Lyrids', start: '04-14', peak: '04-22', end: '04-30', zhr: 18, note: 'Occasional bright meteors with glowing trails; best before dawn.' },
  { id: 'eta-aquariids', name: 'Eta Aquariids', start: '04-19', peak: '05-06', end: '05-28', zhr: 50, note: 'Dust from Halley’s Comet; best before dawn, and better in the Southern Hemisphere.' },
  { id: 'delta-aquariids', name: 'Southern Delta Aquariids', start: '07-12', peak: '07-30', end: '08-23', zhr: 25, note: 'Faint meteors best seen from southern latitudes after midnight.' },
  { id: 'perseids', name: 'Perseids', start: '07-17', peak: '08-12', end: '08-24', zhr: 100, note: 'The summer favorite in the Northern Hemisphere; warm nights and many bright meteors.' },
  { id: 'draconids', name: 'Draconids', start: '10-06', peak: '10-08', end: '10-10', zhr: 10, note: 'Unusual for being best in the evening rather than before dawn.' },
  { id: 'orionids', name: 'Orionids', start: '10-02', peak: '10-21', end: '11-07', zhr: 20, note: 'Also from Halley’s Comet; fast meteors, best after midnight.' },
  { id: 'taurids', name: 'Northern Taurids', start: '10-20', peak: '11-12', end: '12-10', zhr: 5, note: 'Few meteors, but known for slow, bright fireballs.' },
  { id: 'leonids', name: 'Leonids', start: '11-06', peak: '11-17', end: '11-30', zhr: 15, note: 'Fast meteors from Comet Tempel-Tuttle; famous for rare meteor storms.' },
  { id: 'geminids', name: 'Geminids', start: '12-04', peak: '12-14', end: '12-20', zhr: 150, note: 'Often the year’s best shower, and good from mid-evening on.' },
  { id: 'ursids', name: 'Ursids', start: '12-17', peak: '12-22', end: '12-26', zhr: 10, note: 'A modest shower around the winter solstice.' },
];

const md = (date) => date.toISOString().slice(5, 10);
const within = (x, from, to) => (from <= to ? x >= from && x <= to : x >= from || x <= to);

/** Showers active on a date (UTC month-day is close enough at this precision). */
export const showersOn = (date) => METEOR_SHOWERS.filter((s) => within(md(date), s.start, s.end));

/** The next peak of each shower after `from`, as Dates at 00:00 UTC. */
export function nextPeaks(from, days = 120) {
  const out = [];
  for (const s of METEOR_SHOWERS) {
    const [m, d] = s.peak.split('-').map(Number);
    for (const year of [from.getUTCFullYear(), from.getUTCFullYear() + 1]) {
      const date = new Date(Date.UTC(year, m - 1, d));
      if (date >= from && date - from <= days * 86400000) out.push({ ...s, date });
    }
  }
  return out.sort((a, b) => a.date - b.date);
}
