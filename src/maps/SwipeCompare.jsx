import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';

/**
 * Clips the left-hand panes to the left of the divider and the right-hand panes
 * to the right. Panes live in layer coordinates, so the clip is recomputed as
 * the map moves.
 */
export function SwipeClip({ ratio, leftPanes, rightPanes }) {
  const map = useMap();
  const latest = useRef({ ratio, leftPanes, rightPanes });
  latest.current = { ratio, leftPanes, rightPanes };

  useEffect(() => {
    const update = () => {
      const { ratio: r, leftPanes: left, rightPanes: right } = latest.current;
      const size = map.getSize();
      const nw = map.containerPointToLayerPoint([0, 0]);
      const se = map.containerPointToLayerPoint([size.x, size.y]);
      const x = map.containerPointToLayerPoint([size.x * r, 0]).x;
      const box = (a, b) => `polygon(${a}px ${nw.y}px, ${b}px ${nw.y}px, ${b}px ${se.y}px, ${a}px ${se.y}px)`;
      left.forEach((n) => {
        const el = map.getPane(n);
        if (el) el.style.clipPath = box(nw.x, x);
      });
      right.forEach((n) => {
        const el = map.getPane(n);
        if (el) el.style.clipPath = box(x, se.x);
      });
    };
    update();
    const frame = requestAnimationFrame(update); // panes mounted this render
    map.on('move zoom resize viewreset', update);
    return () => {
      cancelAnimationFrame(frame);
      map.off('move zoom resize viewreset', update);
    };
  });

  useEffect(
    () => () => {
      [...latest.current.leftPanes, ...latest.current.rightPanes].forEach((n) => {
        const el = map.getPane(n);
        if (el) el.style.clipPath = '';
      });
    },
    [map]
  );

  return null;
}

/** Draggable divider drawn over the map, with a label for each side. */
export function SwipeHandle({ ratio, onRatio, leftLabel, rightLabel }) {
  const ref = useRef(null);

  const moveTo = (clientX) => {
    const rect = ref.current?.parentElement?.getBoundingClientRect();
    if (!rect) return;
    onRatio(Math.min(0.95, Math.max(0.05, (clientX - rect.left) / rect.width)));
  };

  return (
    <div className="swipe" ref={ref} style={{ left: `${ratio * 100}%` }}>
      <span className="swipe-label swipe-label-left">{leftLabel}</span>
      <span className="swipe-label swipe-label-right">{rightLabel}</span>
      <button
        type="button"
        className="swipe-grip"
        aria-label="Drag to compare layers"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          moveTo(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e.clientX);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') onRatio(Math.max(0.05, ratio - 0.05));
          if (e.key === 'ArrowRight') onRatio(Math.min(0.95, ratio + 0.05));
        }}
      />
    </div>
  );
}
