import { useEffect } from 'react';
import { Pane, useMap } from 'react-leaflet';

/**
 * A Leaflet pane whose CSS (z-index, opacity, blend mode) can change after mount.
 * Layers rendered inside it are drawn into the pane.
 */
export default function StyledPane({ name, style, children }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getPane(name);
    if (el) Object.assign(el.style, style);
  });
  return (
    <Pane name={name} style={style}>
      {children}
    </Pane>
  );
}
