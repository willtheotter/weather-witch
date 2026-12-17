import { useRef } from 'react';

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
