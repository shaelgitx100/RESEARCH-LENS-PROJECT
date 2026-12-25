import { useEffect, useRef, useState } from 'react';
import {
  SEASON_PARTICLE_COUNTS,
  SEASON_PHASE_TIMINGS,
  type SeasonId,
  type SeasonPhase,
} from '../../config/seasons.config';
import { SeasonBuilds } from './SeasonBuilds';
import './season-navbar.css';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  phase: number;
  color: string;
  kind: 'flake' | 'petal' | 'butterfly' | 'dust' | 'firefly' | 'drop' | 'leaf';
}

interface Splash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SeasonNavbarOverlayProps {
  season: SeasonId;
  enabled: boolean;
  theme: 'cyber' | 'light' | 'ocean' | 'forest';
}

const LEAF_COLORS = ['#f97316', '#ea580c', '#dc2626', '#d97706', '#92400e'];
const PETAL_COLORS = ['#fbcfe8', '#f9a8d4', '#fce7f3', '#f472b6'];

function makeParticle(
  season: SeasonId,
  width: number,
  height: number,
  isDark: boolean,
  randomY: boolean,
  index: number,
): Particle {
  const x = Math.random() * Math.max(1, width);
  const y = randomY ? Math.random() * height : -10 - Math.random() * 20;

  if (season === 'winter') {
    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 14,
      vy: 14 + Math.random() * 20,
      size: 1.1 + Math.random() * 2.5,
      alpha: 0.45 + Math.random() * 0.5,
      angle: Math.random() * Math.PI * 2,
      spin: 0,
      phase: Math.random() * Math.PI * 2,
      color: isDark ? '#e0f4ff' : '#93c5fd',
      kind: 'flake',
    };
  }

  if (season === 'spring') {
    const isButterfly = index < 2;
    return {
      x,
      y: isButterfly ? 10 + Math.random() * Math.max(12, height - 24) : y,
      vx: isButterfly ? 16 + Math.random() * 14 : 10 + Math.random() * 14,
      vy: isButterfly ? (Math.random() - 0.5) * 8 : 11 + Math.random() * 12,
      size: isButterfly ? 5.5 : 3 + Math.random() * 2.6,
      alpha: 0.72 + Math.random() * 0.25,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 2.2,
      phase: Math.random() * Math.PI * 2,
      color: isButterfly ? '#fbbf24' : PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
      kind: isButterfly ? 'butterfly' : 'petal',
    };
  }

  if (season === 'summer') {
    const isFirefly = isDark && index % 2 === 0;
    return {
      x,
      y: Math.random() * Math.max(1, height),
      vx: (Math.random() - 0.5) * (isFirefly ? 14 : 9),
      vy: (Math.random() - 0.5) * (isFirefly ? 10 : 6),
      size: isFirefly ? 2.2 + Math.random() * 1.4 : 1.2 + Math.random() * 1.8,
      alpha: isFirefly ? 0.85 : 0.4 + Math.random() * 0.35,
      angle: 0,
      spin: 0,
      phase: Math.random() * Math.PI * 2,
      color: isFirefly ? '#fde047' : '#fcd34d',
      kind: isFirefly ? 'firefly' : 'dust',
    };
  }

  if (season === 'rainy') {
    return {
      x,
      y,
      vx: -48 - Math.random() * 18,
      vy: 190 + Math.random() * 110,
      size: 8 + Math.random() * 7,
      alpha: 0.35 + Math.random() * 0.35,
      angle: 0,
      spin: 0,
      phase: 0,
      color: isDark ? '#7dd3fc' : '#0284c7',
      kind: 'drop',
    };
  }

  return {
    x,
    y,
    vx: (Math.random() - 0.5) * 20,
    vy: 15 + Math.random() * 18,
    size: 4 + Math.random() * 3.4,
    alpha: 0.78 + Math.random() * 0.2,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 2.8,
    phase: Math.random() * Math.PI * 2,
    color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
    kind: 'leaf',
  };
}

export default function SeasonNavbarOverlay({ season, enabled, theme }: SeasonNavbarOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<SeasonPhase>('falling');
  const [winterClearMode, setWinterClearMode] = useState<'gust' | 'melt'>('gust');
  const phaseRef = useRef<SeasonPhase>('falling');
  const lightningRef = useRef<number>(0);

  const isDark = theme !== 'light';

  // 4-phase state machine: falling -> building -> lingering -> clearing -> repeat
  useEffect(() => {
    if (!enabled) {
      phaseRef.current = 'falling';
      setPhase('falling');
      return;
    }

    const order: SeasonPhase[] = ['falling', 'building', 'lingering', 'clearing'];
    let idx = 0;
    let timer: number | undefined;
    let cancelled = false;

    const advance = () => {
      if (cancelled) return;
      const current = order[idx];
      phaseRef.current = current;
      setPhase(current);
      if (current === 'clearing' && season === 'winter') {
        setWinterClearMode((prev) => (prev === 'gust' ? 'melt' : 'gust'));
      }
      const duration = SEASON_PHASE_TIMINGS[current];
      idx = (idx + 1) % order.length;
      timer = window.setTimeout(advance, duration);
    };

    advance();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [season, enabled]);

  // Single requestAnimationFrame Canvas 2D particle loop
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || 66;
    let particles: Particle[] = [];
    let splashes: Splash[] = [];

    const resize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || 66;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scale = width < 600 ? 0.52 : width < 900 ? 0.78 : 1;
      const target = Math.max(8, Math.round(SEASON_PARTICLE_COUNTS[season] * scale));
      particles = Array.from({ length: target }, (_, i) =>
        makeParticle(season, width, height, isDark, true, i),
      );
      splashes = [];
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (paused) return;

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);
      const currentPhase = phaseRef.current;
      const clearingBoost = currentPhase === 'clearing';

      // Subtle lightning flash for rainy season
      if (season === 'rainy' && Math.random() < 0.0014 && lightningRef.current <= 0) {
        lightningRef.current = 0.22;
      }
      if (lightningRef.current > 0) {
        ctx.fillStyle = `rgba(224, 242, 254, ${lightningRef.current * 0.6})`;
        ctx.fillRect(0, 0, width, height);
        lightningRef.current = Math.max(0, lightningRef.current - dt * 1.4);
      }

      // Summer diagonal warm sun rays
      if (season === 'summer') {
        const rayAlpha = isDark ? 0.07 : 0.14;
        ctx.save();
        for (let r = 0; r < 3; r += 1) {
          const rx = ((r * 0.36 + 0.12) * width) + Math.sin(elapsed * 0.35 + r) * 18;
          const grad = ctx.createLinearGradient(rx, 0, rx + 55, height);
          grad.addColorStop(0, `rgba(253, 224, 71, ${rayAlpha})`);
          grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(rx - 22, 0);
          ctx.lineTo(rx + 28, 0);
          ctx.lineTo(rx + 92, height);
          ctx.lineTo(rx + 18, height);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Update & draw particles
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (p.kind === 'flake') {
          const gust = clearingBoost && winterClearMode === 'gust' ? 165 : 0;
          p.x += (p.vx + Math.sin(elapsed * 1.5 + p.phase) * 12 + gust) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 4 || p.x > width + 12 || p.x < -12) {
            particles[i] = makeParticle(season, width, height, isDark, false, i);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'petal') {
          const breeze = clearingBoost ? 140 : 0;
          p.x += (p.vx + Math.sin(elapsed * 2.1 + p.phase) * 14 + breeze) * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          if (p.y > height + 6 || p.x > width + 16) {
            particles[i] = makeParticle(season, width, height, isDark, false, i);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'butterfly') {
          p.x += p.vx * dt;
          p.y += Math.sin(elapsed * 3.4 + p.phase) * 20 * dt;
          if (p.x > width + 20) {
            p.x = -16;
            p.y = 12 + Math.random() * Math.max(12, height - 26);
          }
          const wing = 0.45 + Math.abs(Math.sin(elapsed * 14 + p.phase)) * 0.8;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(-2.8, 0, 3.2 * wing, 2.2, -0.35, 0, Math.PI * 2);
          ctx.ellipse(2.8, 0, 3.2 * wing, 2.2, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'firefly' || p.kind === 'dust') {
          p.x += (p.vx + Math.sin(elapsed * 1.1 + p.phase) * 10) * dt;
          p.y += (p.vy + Math.cos(elapsed * 0.9 + p.phase) * 6) * dt;
          if (p.x < -6) p.x = width + 4;
          if (p.x > width + 6) p.x = -4;
          if (p.y < 4) p.y = height - 8;
          if (p.y > height - 4) p.y = 6;
          const pulse = 0.35 + (Math.sin(elapsed * 3.2 + p.phase) + 1) * 0.35;
          ctx.save();
          ctx.globalAlpha = p.alpha * pulse;
          if (p.kind === 'firefly') {
            ctx.shadowColor = '#fde047';
            ctx.shadowBlur = 8;
          }
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'drop') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > height - 2) {
            if (splashes.length < 18 && Math.random() < 0.45) {
              splashes.push({ x: p.x, y: height - 2, radius: 1, maxRadius: 7 + Math.random() * 5, alpha: 0.55 });
            }
            particles[i] = makeParticle(season, width, height, isDark, false, i);
            continue;
          }
          ctx.globalAlpha = p.alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.size * 0.25, p.y + p.size);
          ctx.stroke();
        } else if (p.kind === 'leaf') {
          const vortex = clearingBoost ? 155 : 0;
          const lift = clearingBoost ? -42 * Math.sin(elapsed * 5 + p.phase) : 0;
          p.x += (p.vx + Math.sin(elapsed * 2 + p.phase) * 20 + vortex) * dt;
          p.y += (p.vy + lift) * dt;
          p.angle += (p.spin + (clearingBoost ? 5 : 0)) * dt;
          if (p.y > height + 8 || p.x > width + 20 || p.x < -20) {
            particles[i] = makeParticle(season, width, height, isDark, false, i);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw rain splashes & puddle ripples
      if (splashes.length > 0) {
        for (let s = splashes.length - 1; s >= 0; s -= 1) {
          const sp = splashes[s];
          sp.radius += dt * 18;
          sp.alpha -= dt * 1.1;
          if (sp.alpha <= 0 || sp.radius >= sp.maxRadius) {
            splashes.splice(s, 1);
            continue;
          }
          ctx.globalAlpha = sp.alpha;
          ctx.strokeStyle = isDark ? '#7dd3fc' : '#0284c7';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, sp.radius, sp.radius * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [season, enabled, isDark, winterClearMode]);

  if (!enabled) return null;

  return (
    <div
      ref={containerRef}
      className={`rl-season-layer rl-season-${season} phase-${phase}${
        season === 'winter' && phase === 'clearing' ? ` clear-${winterClearMode}` : ''
      }`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="rl-season-canvas" />

      {/* Bottom accumulation strip */}
      <div className="rl-season-accumulation" />

      {/* Winter subtle hanging icicles */}
      {season === 'winter' && <div className="rl-season-icicles" />}

      {/* Summer clearing ocean wave */}
      {season === 'summer' && phase === 'clearing' && <div className="rl-season-wave" />}

      {/* Miniature SVG builds along the bottom rail */}
      <SeasonBuilds season={season} phase={phase} winterClearMode={winterClearMode} />
    </div>
  );
}
