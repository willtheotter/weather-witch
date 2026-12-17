import { useEffect, useState } from 'react';
import { useGLMap } from './GLMap.jsx';

/**
 * A small label that follows the pointer over features of `layers`.
 *   text(feature) -> string or null
 * Hover help only: the same facts are in the layer's panel and details card,
 * so keyboard and touch users don't depend on it.
 */
export default function HoverTip({ layers, text }) {
  const { map, styleKey } = useGLMap();
  const [tip, setTip] = useState(null);
  const ids = layers.join('|');

  useEffect(() => {
    if (!map) return undefined;
    const move = (e) => {
      const live = layers.filter((id) => map.getLayer(id));
      const f = live.length ? map.queryRenderedFeatures(e.point, { layers: live })[0] : null;
      const label = f ? text(f) : null;
      setTip(label ? { x: e.point.x, y: e.point.y, label } : null);
    };
    const out = () => setTip(null);
    map.on('mousemove', move);
    map.getCanvas().addEventListener('mouseleave', out);
    return () => {
      map.off('mousemove', move);
      map.getCanvas().removeEventListener('mouseleave', out);
    };
  }, [map, styleKey, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tip) return null;
  return (
    <div className="map-tip" style={{ transform: `translate(${tip.x + 14}px, ${tip.y + 14}px)` }} aria-hidden="true">
      {tip.label}
    </div>
  );
}
