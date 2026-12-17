// One timeline of past events from several sources (the notable-events
// library, NOAA storm records, the biggest days in the local record),
// newest first, without duplicates.

export const SOURCE_LABELS = {
  notable: 'Notable event',
  noaa: 'NOAA storm record',
  record: 'Record in the data',
};

/** lists: { notable: [], noaa: [], record: [] } of events with id and start ("YYYY-MM-DD"). */
export function mergeTimeline(lists) {
  const seen = new Set();
  const out = [];
  for (const [source, events] of Object.entries(lists)) {
    for (const e of events ?? []) {
      if (!e?.id || !e.start || seen.has(e.id)) continue;
      seen.add(e.id);
      out.push({ ...e, source });
    }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
}

/** Groups a sorted timeline by decade: [{ decade: '2010s', events }]. */
export function byDecade(timeline) {
  const groups = [];
  for (const e of timeline) {
    const decade = `${e.start.slice(0, 3)}0s`;
    const last = groups[groups.length - 1];
    if (last?.decade === decade) last.events.push(e);
    else groups.push({ decade, events: [e] });
  }
  return groups;
}
