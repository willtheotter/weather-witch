// The app's sections, shared by the navigation and by the site Worker that
// writes link previews (which can't import JSX).

export const TIME_TABS = [
  { id: 'past', label: 'Past', motto: 'What was', glyph: '☾' },
  { id: 'now', label: 'Now', motto: 'What is', glyph: '○' },
  { id: 'forecast', label: 'Future', motto: 'What will be', glyph: '☽' },
];

export const MORE_TABS = [
  { id: 'maps', label: 'Maps' },
  { id: 'hazards', label: 'Disasters' },
  { id: 'earth', label: 'Environment' },
  { id: 'learn', label: 'Learn' },
  { id: 'data', label: 'APIs & Data' },
  { id: 'about', label: 'About' },
];

export const ALL_TABS = [...TIME_TABS, ...MORE_TABS];

// Old links (?tab=fire) still land somewhere sensible.
const ALIASES = { fire: 'hazards', fires: 'hazards', present: 'now', future: 'forecast', environment: 'earth', disasters: 'hazards', sources: 'data', apis: 'data', api: 'data' };
export const normalizeTab = (id) => {
  const t = ALIASES[id] ?? id;
  return ALL_TABS.some((x) => x.id === t) ? t : 'now';
};

export const timeOf = (tab) => (tab === 'past' ? 'past' : tab === 'now' ? 'present' : tab === 'forecast' ? 'future' : 'other');
