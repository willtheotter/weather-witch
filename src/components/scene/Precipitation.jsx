import { useEffect, useRef } from 'react';

const COUNTS = { rain: { light: 110, medium: 240, heavy: 460 }, snow: { light: 120, medium: 200, heavy: 320 }, sleet: { light: 160, medium: 260, heavy: 380 } };

/** Falling rain or snow on a full-screen canvas. Draws one still frame when motion is reduced. */
export default function Precipitation({ kind, intensity = 'medium', drift = 1, windy = false, night = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let particles = [];
    let raf = 0;
    let last = performance.now();

    const slant = drift * (windy ? 0.45 : 0.15);
    const spawn = (anywhere) => {
      if (kind === 'snow') {
        return { x: Math.random() * w, y: anywhere ? Math.random() * h : -10, r: 1 + Math.random() * 2.4, v: 0.5 + Math.random() * 1.1, phase: Math.random() * Math.PI * 2 };
      }
      if (kind === 'sleet') {
        // Ice pellets bounce down faster than snow and slower than rain.
        const pellet = Math.random() < 0.45;
        return { x: Math.random() * (w + 100) - 50, y: anywhere ? Math.random() * h : -20, pellet, r: 1 + Math.random() * 1.3, len: 5 + Math.random() * 7, v: pellet ? 6 + Math.random() * 4 : 10 + Math.random() * 6 };
      }
      return { x: Math.random() * (w + 200) - 100, y: anywhere ? Math.random() * h : -30, len: 10 + Math.random() * 16, v: 13 + Math.random() * 9 };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const area = (w * h) / (1440 * 900);
      const count = Math.round((COUNTS[kind]?.[intensity] ?? 200) * Math.max(0.35, Math.min(area, 1.6)));
      particles = Array.from({ length: count }, () => spawn(true));
    };

    const draw = (dt) => {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'snow') {
        ctx.fillStyle = night ? 'rgba(225, 232, 245, 0.75)' : 'rgba(255, 255, 255, 0.92)';
        for (const p of particles) {
          p.phase += 0.02 * dt;
          p.y += p.v * dt;
          p.x += (Math.sin(p.phase) * 0.6 + slant * 2) * dt;
          if (p.y > h + 10 || p.x < -20 || p.x > w + 20) Object.assign(p, spawn(false));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }
      if (kind === 'sleet') {
        ctx.strokeStyle = night ? 'rgba(180, 200, 225, 0.4)' : 'rgba(230, 240, 250, 0.55)';
        ctx.fillStyle = night ? 'rgba(220, 232, 248, 0.8)' : 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const p of particles) {
          p.y += p.v * dt;
          p.x += p.v * slant * dt;
          if (p.y > h + 20) Object.assign(p, spawn(false));
          if (!p.pellet) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.len * slant, p.y - p.len);
          }
        }
        ctx.stroke();
        for (const p of particles) {
          if (!p.pellet) continue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }
      ctx.strokeStyle = night ? 'rgba(170, 190, 220, 0.35)' : 'rgba(225, 235, 248, 0.5)';
      ctx.lineWidth = intensity === 'heavy' ? 1.4 : 1;
      ctx.beginPath();
      for (const p of particles) {
        p.y += p.v * dt;
        p.x += p.v * slant * dt;
        if (p.y > h + 30) Object.assign(p, spawn(false));
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.len * slant, p.y - p.len);
      }
      ctx.stroke();
    };

    const loop = (now) => {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      draw(dt);
      raf = requestAnimationFrame(loop);
    };

    resize();
    window.addEventListener('resize', resize);
    if (reduce) draw(0);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [kind, intensity, drift, windy, night]);

  return <canvas ref={ref} className="scene-precip" aria-hidden="true" />;
}
