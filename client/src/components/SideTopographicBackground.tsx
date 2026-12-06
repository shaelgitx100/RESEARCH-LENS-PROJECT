import { useEffect, useRef, type RefObject } from 'react';

export interface SideTopographicPalette {
  cyan?: string;
  mint?: string;
  seafoam?: string;
  violet?: string;
}

export interface SideTopographicBackgroundProps {
  cardRef?: RefObject<HTMLElement | null>;
  palette?: SideTopographicPalette;
  contourDensity?: number;
  animationIntensity?: number;
  interactionRadius?: number;
  glowIntensity?: number;
  waveSpeed?: number;
  edgeFadeWidth?: number;
  reducedMotion?: boolean;
  className?: string;
}

interface CardBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  strength: number;
  huePhase: number;
}

const DYNAMIC_GRADIENTS: Array<{
  primary: [number, number, number];
  secondary: [number, number, number];
}> = [
  { primary: [0, 229, 255], secondary: [139, 124, 255] },    // Electric Cyan -> Deep Violet
  { primary: [52, 245, 181], secondary: [0, 200, 232] },     // Neon Mint -> Teal Cyan
  { primary: [168, 85, 247], secondary: [255, 79, 216] },    // Electric Purple -> Magenta
  { primary: [255, 184, 77], secondary: [255, 94, 153] },    // Amber Gold -> Coral Pink
  { primary: [56, 123, 255], secondary: [168, 255, 232] },   // Neon Blue -> Seafoam
];

function sampleDynamicGradient(phase: number): {
  primary: [number, number, number];
  secondary: [number, number, number];
} {
  const count = DYNAMIC_GRADIENTS.length;
  const wrapped = ((phase % count) + count) % count;
  const i0 = Math.floor(wrapped);
  const i1 = (i0 + 1) % count;
  const t = wrapped - i0;
  const s = t * t * (3 - 2 * t);
  const a = DYNAMIC_GRADIENTS[i0];
  const b = DYNAMIC_GRADIENTS[i1];
  return {
    primary: [
      a.primary[0] + (b.primary[0] - a.primary[0]) * s,
      a.primary[1] + (b.primary[1] - a.primary[1]) * s,
      a.primary[2] + (b.primary[2] - a.primary[2]) * s,
    ],
    secondary: [
      a.secondary[0] + (b.secondary[0] - a.secondary[0]) * s,
      a.secondary[1] + (b.secondary[1] - a.secondary[1]) * s,
      a.secondary[2] + (b.secondary[2] - a.secondary[2]) * s,
    ],
  };
}

// Fast 2D Simplex Noise
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD3 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];
const PERM = new Uint8Array(512);
const PERM_MOD8 = new Uint8Array(512);
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 1337;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) {
    PERM[i] = p[i & 255];
    PERM_MOD8[i] = PERM[i] & 7;
  }
})();

function simplex2D(xin: number, yin: number): number {
  const s = (xin + yin) * F2;
  const i = Math.floor(xin + s);
  const j = Math.floor(yin + s);
  const t = (i + j) * G2;
  const x0 = xin - (i - t);
  const y0 = yin - (j - t);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;

  const ii = i & 255;
  const jj = j & 255;

  let n0 = 0;
  let n1 = 0;
  let n2 = 0;

  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 >= 0) {
    const g0 = GRAD3[PERM_MOD8[ii + PERM[jj]]];
    t0 *= t0;
    n0 = t0 * t0 * (g0[0] * x0 + g0[1] * y0);
  }

  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 >= 0) {
    const g1 = GRAD3[PERM_MOD8[ii + i1 + PERM[jj + j1]]];
    t1 *= t1;
    n1 = t1 * t1 * (g1[0] * x1 + g1[1] * y1);
  }

  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 >= 0) {
    const g2 = GRAD3[PERM_MOD8[ii + 1 + PERM[jj + 1]]];
    t2 *= t2;
    n2 = t2 * t2 * (g2[0] * x2 + g2[1] * y2);
  }

  return 70 * (n0 + n1 + n2);
}

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

export default function SideTopographicBackground({
  cardRef,
  palette,
  contourDensity = 1.0,
  animationIntensity = 1.0,
  interactionRadius = 210,
  glowIntensity = 1.0,
  waveSpeed = 1.0,
  edgeFadeWidth = 104,
  reducedMotion,
  className = '',
}: SideTopographicBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      reducedMotion ??
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const cyanRgb = hexToRgbTuple(palette?.cyan ?? '#00E5FF', [0, 229, 255]);
    const mintRgb = hexToRgbTuple(palette?.mint ?? '#B8E6C8', [184, 230, 200]);
    const seafoamRgb = hexToRgbTuple(palette?.seafoam ?? '#DFF5EA', [223, 245, 234]);
    const violetRgb = hexToRgbTuple(palette?.violet ?? '#8B7CFF', [139, 124, 255]);
    DYNAMIC_GRADIENTS[0].primary = cyanRgb;
    DYNAMIC_GRADIENTS[0].secondary = violetRgb;

    const state = {
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      card: { left: 0, right: 0, top: 0, bottom: 0 } as CardBounds,
      pointerX: -9999,
      pointerY: -9999,
      targetX: -9999,
      targetY: -9999,
      hover: 0,
      targetHover: 0,
      velocity: 0,
      colorPhase: 0,
      ripples: [] as Ripple[],
      lastTime: performance.now(),
      elapsed: 0,
      heightGrid: new Float32Array(0),
    };

    const measureCard = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      state.width = w;
      state.height = h;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(w * state.dpr);
      canvas.height = Math.floor(h * state.dpr);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

      const cardEl = cardRef?.current;
      if (cardEl) {
        const r = cardEl.getBoundingClientRect();
        state.card = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      } else {
        const fallbackW = Math.min(440, w - 48);
        state.card = {
          left: (w - fallbackW) / 2,
          right: (w + fallbackW) / 2,
          top: h * 0.15,
          bottom: h * 0.85,
        };
      }
    };

    measureCard();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && cardRef?.current) {
      resizeObserver = new ResizeObserver(measureCard);
      resizeObserver.observe(cardRef.current);
    }
    window.addEventListener('resize', measureCard);

    const isOverCard = (x: number, y: number) =>
      x >= state.card.left - 8 &&
      x <= state.card.right + 8 &&
      y >= state.card.top - 8 &&
      y <= state.card.bottom + 8;

    const handlePointer = (clientX: number, clientY: number) => {
      if (prefersReduced) return;
      if (isOverCard(clientX, clientY)) {
        state.targetHover = 0;
        return;
      }

      if (state.targetX < -500) {
        state.pointerX = clientX;
        state.pointerY = clientY;
      }

      const dx = clientX - state.targetX;
      const dy = clientY - state.targetY;
      const dist = Math.hypot(dx, dy);

      state.targetX = clientX;
      state.targetY = clientY;
      state.targetHover = 1;
      state.velocity = Math.min(2.4, state.velocity * 0.6 + dist * 0.05);
      state.colorPhase += dist * 0.0032;

      if (dist > 13 && (state.ripples.length === 0 || state.ripples[state.ripples.length - 1].age > 0.15)) {
        state.ripples.push({
          x: clientX,
          y: clientY,
          age: 0,
          strength: Math.min(1.3, 0.38 + dist * 0.02),
          huePhase: state.colorPhase + 0.8,
        });
        if (state.ripples.length > 3) state.ripples.shift();
      }
    };

    const onPointerMove = (e: PointerEvent) => handlePointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) handlePointer(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onMouseLeave = () => {
      state.targetHover = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    const gutterMaskAt = (x: number, side: 'left' | 'right'): number => {
      if (side === 'left') {
        if (x >= state.card.left) return 0;
        const fade = smoothstep(state.card.left, Math.max(0, state.card.left - edgeFadeWidth), x);
        const outerBoost = 0.72 + 0.28 * (1 - Math.min(1, x / Math.max(1, state.card.left)));
        return fade * outerBoost;
      }
      if (x <= state.card.right) return 0;
      const fade = smoothstep(state.card.right, Math.min(state.width, state.card.right + edgeFadeWidth), x);
      const span = Math.max(1, state.width - state.card.right);
      const outerBoost = 0.72 + 0.28 * Math.min(1, (x - state.card.right) / span);
      return fade * outerBoost;
    };

    const drawDotMatrixGutter = (
      xStart: number,
      xEnd: number,
      side: 'left' | 'right',
      spacing: number,
      time: number,
    ) => {
      const gutterW = xEnd - xStart;
      if (gutterW < 40) return;

      const cols = Math.ceil(gutterW / spacing) + 2;
      const rows = Math.ceil(state.height / spacing) + 2;
      const needed = cols * rows;
      if (state.heightGrid.length < needed) {
        state.heightGrid = new Float32Array(needed);
      }
      const heights = state.heightGrid;

      const rSq = interactionRadius * interactionRadius;
      const freq1 = 0.0042 * contourDensity;
      const freq2 = 0.0085 * contourDensity;
      const driftX = time * 0.06 * waveSpeed;
      const driftY = time * 0.042 * waveSpeed;

      // 1. Sample 3D elevation height at each dot lattice point
      for (let r = 0; r < rows; r++) {
        const py = r * spacing;
        const rowOff = r * cols;
        for (let c = 0; c < cols; c++) {
          const px = xStart + c * spacing;
          const n1 = simplex2D(px * freq1 + driftX, py * freq1 - driftY);
          const n2 = simplex2D(px * freq2 - driftY * 0.7 + n1 * 0.45, py * freq2 + driftX * 0.55);
          // Folded ridge shaping (resembling the sculpted relief in the reference)
          const ridge = 1 - Math.abs(n1 * 0.72 + n2 * 0.28);
          let h = ridge * ridge * 1.15 - 0.25;

          // Ripple wave height modulation
          for (let k = 0; k < state.ripples.length; k++) {
            const rp = state.ripples[k];
            const rd = Math.hypot(px - rp.x, py - rp.y);
            const waveFront = rp.age * 260;
            const band = Math.exp(-Math.pow((rd - waveFront) / 54, 2)) * Math.exp(-rp.age * 1.45) * rp.strength;
            h += Math.sin((rd - waveFront) * 0.1) * band * 0.42 * animationIntensity;
          }

          heights[rowOff + c] = h;
        }
      }

      const activeGrad = sampleDynamicGradient(
        state.colorPhase + (state.pointerY / Math.max(1, state.height)) * 0.6 + time * 0.12,
      );
      const gradPrimary = activeGrad.primary;
      const gradSecondary = activeGrad.secondary;

      // 2. Soft circular neon interaction glow clipped strictly to gutter
      if (state.hover > 0.01 && glowIntensity > 0) {
        const gMask = gutterMaskAt(state.pointerX, side);
        if (gMask > 0.01) {
          ctx.save();
          ctx.beginPath();
          if (side === 'left') {
            ctx.rect(0, 0, Math.max(0, state.card.left - 10), state.height);
          } else {
            ctx.rect(
              Math.min(state.width, state.card.right + 10),
              0,
              Math.max(0, state.width - state.card.right),
              state.height,
            );
          }
          ctx.clip();

          const grad = ctx.createRadialGradient(
            state.pointerX,
            state.pointerY,
            0,
            state.pointerX,
            state.pointerY,
            interactionRadius * 1.15,
          );
          const glowAlpha = 0.18 * state.hover * glowIntensity * gMask;
          grad.addColorStop(
            0,
            `rgba(${Math.round(gradPrimary[0])}, ${Math.round(gradPrimary[1])}, ${Math.round(gradPrimary[2])}, ${(glowAlpha * 0.95).toFixed(3)})`,
          );
          grad.addColorStop(
            0.48,
            `rgba(${Math.round(gradSecondary[0])}, ${Math.round(gradSecondary[1])}, ${Math.round(gradSecondary[2])}, ${(glowAlpha * 0.45).toFixed(3)})`,
          );
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(xStart, 0, gutterW, state.height);
          ctx.restore();
        }
      }

      // 3. Render 3D displaced & normal-shaded halftone dots
      const maxDotR = spacing * 0.42;
      const minDotR = spacing * 0.07;

      for (let r = 1; r < rows - 1; r++) {
        const baseY = r * spacing;
        const rowOff = r * cols;
        for (let c = 1; c < cols - 1; c++) {
          const baseX = xStart + c * spacing;
          const gMask = gutterMaskAt(baseX, side);
          if (gMask <= 0.01) continue;

          const h = heights[rowOff + c];
          const hx = heights[rowOff + c + 1] - heights[rowOff + c - 1];
          const hy = heights[rowOff + cols + c] - heights[rowOff - cols + c];

          // Directional lighting from top-left (-0.65, -0.75) to sculpt valleys & ridges
          const light = Math.max(0, Math.min(1, 0.42 + h * 0.46 - hx * 0.85 - hy * 0.95));

          // Subtle 3D relief parallax shift along surface normal/height
          let drawX = baseX - hx * 11.5;
          let drawY = baseY - h * 8.5 - hy * 9.0;

          // Mouse-reactive magnetic displacement & neon illumination
          let prox = 0;
          if (state.hover > 0.005) {
            const dx = baseX - state.pointerX;
            const dy = baseY - state.pointerY;
            const d2 = dx * dx + dy * dy;
            if (d2 < rSq * 2.2) {
              prox = Math.exp(-d2 / rSq) * state.hover;
              const invD = 1 / (Math.sqrt(d2) + 26);
              const push = (14 + state.velocity * 6) * prox * animationIntensity;
              drawX += dx * invD * push;
              drawY += dy * invD * push - prox * 6.5;
            }
          }

          // Skip dots completely hidden in deep shadow valleys unless illuminated by cursor
          const intensity = Math.min(1, light * 0.88 + prox * 0.72);
          if (intensity < 0.07) continue;

          const dotRadius = minDotR + (maxDotR - minDotR) * Math.pow(intensity, 1.05);

          // Restrained dark-sage/mint-teal at rest; dynamic multi-stop neon gradient near cursor
          let cr = mintRgb[0] * 0.62 + seafoamRgb[0] * 0.38;
          let cg = mintRgb[1] * 0.62 + seafoamRgb[1] * 0.38;
          let cb = mintRgb[2] * 0.62 + seafoamRgb[2] * 0.38;

          if (prox > 0.02) {
            const neonMix = Math.min(1, prox * 1.18 * glowIntensity);
            const angularSweep = 0.5 + 0.5 * Math.sin(Math.atan2(baseY - state.pointerY, baseX - state.pointerX) + time * 1.1);
            const stopBlend = Math.max(0, Math.min(1, (1 - prox) * 0.55 + angularSweep * 0.45));
            const targetR = gradPrimary[0] * (1 - stopBlend) + gradSecondary[0] * stopBlend;
            const targetG = gradPrimary[1] * (1 - stopBlend) + gradSecondary[1] * stopBlend;
            const targetB = gradPrimary[2] * (1 - stopBlend) + gradSecondary[2] * stopBlend;
            cr = cr * (1 - neonMix) + targetR * neonMix;
            cg = cg * (1 - neonMix) + targetG * neonMix;
            cb = cb * (1 - neonMix) + targetB * neonMix;
          }

          const restAlpha = 0.06 + light * 0.19;
          const finalAlpha = Math.min(0.88, (restAlpha + prox * 0.56 * glowIntensity) * gMask);

          ctx.fillStyle = `rgba(${Math.round(cr)}, ${Math.round(cg)}, ${Math.round(cb)}, ${finalAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    let rafId = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
      state.lastTime = now;

      if (!document.hidden) {
        if (!prefersReduced) {
          state.elapsed += dt;
          const lerp = 1 - Math.exp(-dt * 10);
          if (state.targetX > -500) {
            state.pointerX += (state.targetX - state.pointerX) * lerp;
            state.pointerY += (state.targetY - state.pointerY) * lerp;
          }
          state.hover += (state.targetHover - state.hover) * (1 - Math.exp(-dt * 5));
          state.velocity *= Math.exp(-dt * 4.5);

          for (let i = state.ripples.length - 1; i >= 0; i--) {
            state.ripples[i].age += dt;
            state.ripples[i].strength *= Math.exp(-dt * 1.8);
            if (state.ripples[i].age > 2.2) {
              state.ripples.splice(i, 1);
            }
          }
        }

        ctx.clearRect(0, 0, state.width, state.height);

        const isCompact = state.width < 1024;
        const spacing = isCompact ? 11.5 : 9.5;

        // Left gutter only
        drawDotMatrixGutter(0, Math.max(0, state.card.left), 'left', spacing, state.elapsed);
        // Right gutter only
        drawDotMatrixGutter(Math.min(state.width, state.card.right), state.width, 'right', spacing, state.elapsed);
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    if (prefersReduced) {
      renderFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measureCard);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [
    cardRef,
    palette?.cyan,
    palette?.mint,
    palette?.seafoam,
    palette?.violet,
    contourDensity,
    animationIntensity,
    interactionRadius,
    glowIntensity,
    waveSpeed,
    edgeFadeWidth,
    reducedMotion,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}
