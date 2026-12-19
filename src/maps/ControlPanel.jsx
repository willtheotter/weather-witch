// The map's one panel for controls and details: a column beside the map on
// wide screens (which can be collapsed to give the map the room), a bottom
// sheet on phones. Two tabs: Layers (toggles, opacity, time, refresh and map
// settings) and Details (the point or feature picked on the map).
import { useId, useRef } from 'react';
import { LAYER_GROUPS, NONE } from './layers.js';
import { PRESETS } from './presets.js';

const TABS = [
  { id: 'layers', label: 'Layers' },
  { id: 'details', label: 'Details' },
];

/**
 *   id:            the panel element's id (the control stack's panel button points at it)
 *   open:          the phone sheet is pulled up
 *   collapsed:     hidden beside the map on wide screens
 *   tab, onTab
 *   handle:        { label, onClick, ...touch handlers } for the phone sheet's handle
 *   layersTab, detailsTab: the two tabs' content
 */
export default function ControlPanel({ id, open, collapsed, tab, onTab, handle, layersTab, detailsTab, surface }) {
  const ids = useId();
  const tabRefs = useRef({});
  const { label: handleLabel, ...handleProps } = handle;

  // Arrow keys move between tabs (the ARIA tabs pattern); Home and End jump.
  const onKeyDown = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length].id;
    onTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <aside id={id} className={`map-panel map-sheet${open ? ' is-open' : ''}${collapsed ? ' is-collapsed' : ''}`} style={{ '--sheet-bg': surface }} aria-label="Map layers and details" hidden={collapsed}>
      <button type="button" className="sheet-handle" aria-expanded={open} aria-controls={`${ids}-body`} {...handleProps}>
        {handleLabel}
        <span className="sheet-hint" aria-hidden="true">
          swipe sideways to change layers
        </span>
      </button>
      <div id={`${ids}-body`} className="sheet-body">
        <div className="panel-tabs" role="tablist" aria-label="Panel" onKeyDown={onKeyDown}>
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`${ids}-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`${ids}-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => onTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${ids}-panel-layers`} aria-labelledby={`${ids}-tab-layers`} hidden={tab !== 'layers'} className="panel-tab">
          {layersTab}
        </div>
        <div role="tabpanel" id={`${ids}-panel-details`} aria-labelledby={`${ids}-tab-details`} hidden={tab !== 'details'} className="panel-tab">
          {detailsTab}
        </div>
      </div>
    </aside>
  );
}

/** A titled block inside a tab. */
export function PanelSection({ title, children, className = '' }) {
  const id = useId();
  return (
    <section className={`panel-section ${className}`} aria-labelledby={id}>
      <h3 id={id} className="panel-section-title">
        {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * The layer switches, by group, each with an opacity slider while it's on
 * (for layers drawn as pictures).
 *   layers: ids that are on; onToggle(id); onNone()
 *   fades: ids that take an opacity; opacityOf(id); onOpacity(id, value)
 *   notes: { [id]: short text shown under a layer that's on } (say, "US only")
 */
export function LayerToggles({ layers, onToggle, onNone, fades, opacityOf, onOpacity, notes = {} }) {
  return (
    <div className="layer-toggles">
      {LAYER_GROUPS.map((g) => (
        <div key={g.id} className="layer-toggle-group" role="group" aria-labelledby={`layer-group-${g.id}`}>
          <h4 id={`layer-group-${g.id}`} className="layer-toggle-group-label">
            {g.label}
          </h4>
          <ul>
            {g.layers.map((l) => {
              const on = layers.includes(l.id);
              return (
                <li key={l.id} className={on ? 'is-on' : ''}>
                  <button type="button" className="layer-toggle" aria-pressed={on} onClick={() => onToggle(l.id)}>
                    <span className="layer-toggle-box" aria-hidden="true" />
                    {l.label}
                  </button>
                  {on && fades.has(l.id) && (
                    <label className="layer-opacity">
                      <span className="visually-hidden">{l.label} opacity</span>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={opacityOf(l.id)}
                        aria-valuetext={`${Math.round(opacityOf(l.id) * 100)}%`}
                        onChange={(e) => onOpacity(l.id, Number(e.target.value))}
                      />
                      <span aria-hidden="true">{Math.round(opacityOf(l.id) * 100)}%</span>
                    </label>
                  )}
                  {on && notes[l.id] && <p className="layer-note">{notes[l.id]}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <button type="button" className="tool-button layer-none" onClick={onNone} disabled={!layers.length}>
        {layers.length ? 'Turn all layers off' : `${NONE.label}: no layers on`}
      </button>
    </div>
  );
}

/**
 * One-tap sets of layers. The preset that's on is pressed; layers can still
 * be turned on and off below it.
 *   preset: the preset that's on, or null; onPick(preset)
 */
export function PresetPicker({ preset, onPick }) {
  return (
    <PanelSection title="Presets">
      <div className="map-presets" role="group" aria-label="Map presets">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" className="map-preset" aria-pressed={preset?.id === p.id} onClick={() => onPick(p)} title={p.about}>
            {p.label}
          </button>
        ))}
      </div>
      <p className="map-preset-about">{preset ? preset.about : 'Pick one to start, then add or remove layers below.'}</p>
    </PanelSection>
  );
}
