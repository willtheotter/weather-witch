import { useEffect, useMemo, useState } from 'react';
import { layersFor, skyFor } from '../../lib/scene.js';
import { moonPhase } from '../../utils/moon.js';
import Precipitation from './Precipitation.jsx';

// Small seeded random so stars and clouds stay put between renders.
function seeded(seed) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function Cloud() {
  return (
    <svg viewBox="0 0 240 120" aria-hidden="true">
      <g className="cloud-shade">
        <ellipse cx="120" cy="92" rx="104" ry="24" />
      </g>
      <g className="cloud-body">
        <ellipse cx="62" cy="78" rx="50" ry="28" />
        <circle cx="100" cy="54" r="38" />
        <circle cx="146" cy="60" r="32" />
        <ellipse cx="178" cy="82" rx="46" ry="24" />
        <ellipse cx="118" cy="84" rx="86" ry="26" />
      </g>
    </svg>
  );
}

function Clouds({ count, dark, windy, drift }) {
  const clouds = useMemo(() => {
    const rand = seeded(count * 97 + 13);
    return Array.from({ length: count }, (_, i) => {
      const duration = (windy ? 55 : 150) * (0.8 + rand() * 0.9);
      return {
        id: i,
        top: 2 + rand() * (count > 7 ? 30 : 38),
        scale: 0.7 + rand() * 1.3,
        duration,
        delay: -rand() * duration,
        opacity: 0.55 + rand() * 0.4,
      };
    });
  }, [count, windy]);

  return clouds.map((c) => (
    <div
      key={c.id}
      className={`scene-cloud ${dark ? 'is-dark' : ''}`}
      style={{
        top: `${c.top}vh`,
        width: `${16 * c.scale}rem`,
        opacity: c.opacity,
        animationDuration: `${c.duration}s`,
        animationDelay: `${c.delay}s`,
        animationDirection: drift < 0 ? 'reverse' : 'normal',
      }}
    >
      <Cloud />
    </div>
  ));
}

function Stars() {
  const stars = useMemo(() => {
    const rand = seeded(42);
    return Array.from({ length: 110 }, (_, i) => ({
      id: i,
      left: rand() * 100,
      top: rand() * 62,
      size: rand() < 0.12 ? 2.5 : 1 + rand() * 1.2,
      delay: rand() * 6,
      duration: 2.5 + rand() * 4,
    }));
  }, []);
  return (
    <div className="scene-stars" aria-hidden="true">
      {stars.map((s) => (
        <span
          key={s.id}
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

/** The real moon phase: the shadow disc slides off as the moon fills. */
function Moon() {
  const phase = moonPhase();
  const r = 34;
  const offset = 2 * r * (phase.illumination / 100);
  const shadowX = 50 + (phase.waxing ? -offset : offset);
  return (
    <div className="scene-moon" aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <defs>
          <mask id="moon-phase">
            <rect width="100" height="100" fill="white" />
            <circle cx={shadowX} cy="50" r={r} fill="black" />
          </mask>
          <radialGradient id="moon-surface" cx="40%" cy="38%" r="70%">
            <stop offset="0%" stopColor="#fffbea" />
            <stop offset="100%" stopColor="#d9d0b4" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="rgba(240, 235, 215, 0.07)" />
        <circle cx="50" cy="50" r={r} fill="url(#moon-surface)" mask="url(#moon-phase)" />
      </svg>
    </div>
  );
}

function Lightning() {
  const [strike, setStrike] = useState(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let timer;
    const schedule = () => {
      timer = setTimeout(() => {
        const x = 15 + Math.random() * 70;
        let y = 0;
        let px = x;
        const points = [[px, y]];
        while (y < 55) {
          y += 4 + Math.random() * 7;
          px += (Math.random() - 0.5) * 7;
          points.push([px, y]);
        }
        setStrike({ id: Date.now(), points: points.map((p) => p.join(',')).join(' ') });
        setTimeout(() => setStrike(null), 450);
        schedule();
      }, 4000 + Math.random() * 9000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);
  if (!strike) return null;
  return (
    <>
      <div key={`flash-${strike.id}`} className="scene-flash" aria-hidden="true" />
      <svg key={`bolt-${strike.id}`} className="scene-bolt" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={strike.points} />
      </svg>
    </>
  );
}

/** Full-screen animated sky behind the app, drawn from the scene. */
export default function WeatherScene({ scene }) {
  if (!scene) return null;
  const layers = layersFor(scene);
  const sky = skyFor(scene);
  const [top, middle, bottom] = sky.stops;

  return (
    <div
      key={scene.key}
      className={`scene scene-${scene.period} scene-${scene.condition} temp-${scene.temp}`}
      style={{ background: `linear-gradient(180deg, ${top} 0%, ${middle} 55%, ${bottom} 100%)` }}
      aria-hidden="true"
    >
      <div className="scene-horizon" style={{ background: `linear-gradient(0deg, ${sky.horizon} 0%, transparent 45%)` }} />
      {layers.stars && <Stars />}
      {layers.moon && <Moon />}
      {layers.sun && (
        <div className="scene-sun" style={layers.haze === 'smoke' ? { filter: 'sepia(0.9) saturate(2.4) hue-rotate(-18deg)', opacity: 0.8 } : layers.haze === 'dust' ? { filter: 'sepia(0.6)', opacity: 0.75 } : undefined}>
          <div className="sun-rays" />
          <div className="sun-disc" />
        </div>
      )}
      {layers.clouds >= 8 && <div className={`scene-deck ${layers.darkClouds ? 'is-dark' : ''}`} />}
      {layers.clouds > 0 && <Clouds count={layers.clouds} dark={layers.darkClouds || scene.isNight} windy={scene.windy} drift={scene.drift} />}
      {layers.fog && (
        <div className="scene-fog">
          <span />
          <span />
          <span />
        </div>
      )}
      {layers.haze && (
        <div
          className="scene-haze"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              layers.haze === 'smoke'
                ? 'linear-gradient(180deg, rgba(150, 95, 55, 0.18) 0%, rgba(190, 110, 50, 0.35) 70%, rgba(205, 120, 60, 0.45) 100%)'
                : 'linear-gradient(180deg, rgba(200, 170, 120, 0.15) 0%, rgba(210, 180, 125, 0.35) 70%, rgba(215, 185, 130, 0.45) 100%)',
          }}
        />
      )}
      {layers.heat && <div className="scene-heat" />}
      {layers.frost && <div className="scene-frost" />}
      {layers.rain && <Precipitation kind="rain" intensity={layers.rain} drift={scene.drift} windy={scene.windy} night={scene.isNight} />}
      {layers.sleet && <Precipitation kind="sleet" drift={scene.drift} windy={scene.windy} night={scene.isNight} />}
      {layers.snow && <Precipitation kind="snow" drift={scene.drift} windy={scene.windy} night={scene.isNight} />}
      {layers.lightning && <Lightning />}
    </div>
  );
}
