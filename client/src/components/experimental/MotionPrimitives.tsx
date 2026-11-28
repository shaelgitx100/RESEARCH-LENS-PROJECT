import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react';

/**
 * Tracks whether the user prefers reduced motion.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Split-character / masked editorial headline reveal.
 * Uses GPU-only transforms and opacity with staggered delays.
 */
export function SplitTextReveal({
  text,
  className = '',
  delay = 0,
  step = 0.022,
}: {
  text: string;
  className?: string;
  delay?: number;
  step?: number;
}) {
  const reduced = useReducedMotion();
  const words = text.split(' ');
  let charIndex = 0;

  return (
    <span className={`exp-split-text ${className}`} aria-label={text}>
      {words.map((word, wIdx) => (
        <span key={`${word}-${wIdx}`} className="exp-split-word" aria-hidden="true">
          {Array.from(word).map((char, cIdx) => {
            const idx = charIndex++;
            const style = {
              '--char-delay': reduced ? '0s' : `${(delay + idx * step).toFixed(3)}s`,
            } as CSSProperties;
            return (
              <span key={`${cIdx}-${char}`} className="exp-split-char-mask">
                <span className="exp-split-char" style={style}>
                  {char}
                </span>
              </span>
            );
          })}
          {wIdx < words.length - 1 && <span className="exp-split-space">&nbsp;</span>}
        </span>
      ))}
    </span>
  );
}

/**
 * Scroll-triggered section reveal using IntersectionObserver.
 * Adds `is-revealed` once visible without causing extra React re-renders.
 */
export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  as = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: 'div' | 'section' | 'article' | 'footer';
} & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-revealed');
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -30px 0px', threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);

  const Tag = as as 'div';
  const style = {
    ...(rest.style || {}),
    '--reveal-delay': reduced ? '0s' : `${delay}s`,
  } as CSSProperties;

  return (
    <Tag ref={ref} className={`exp-scroll-reveal ${className}`} {...rest} style={style}>
      {children}
    </Tag>
  );
}

/**
 * Magnetic wrapper that subtly pulls its child toward the cursor
 * using CSS custom properties (zero React re-renders on pointer move).
 */
export function Magnetic({
  children,
  strength = 0.28,
  className = '',
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  const handleMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (reduced || e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    el.style.setProperty('--mag-x', `${dx.toFixed(2)}px`);
    el.style.setProperty('--mag-y', `${dy.toFixed(2)}px`);
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--mag-x', '0px');
    el.style.setProperty('--mag-y', '0px');
  };

  return (
    <span
      ref={ref}
      className={`exp-magnetic ${className}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      {children}
    </span>
  );
}

/**
 * 3D perspective tilt + cursor-reactive spotlight surface.
 * Updates CSS variables directly on the DOM node for 60fps performance.
 */
export function TiltSurface({
  children,
  className = '',
  maxTilt = 4.5,
  as = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  as?: 'div' | 'article' | 'section';
} & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / (rect.height || 1)));
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;
    el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--spot-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--spot-y', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--spot-opacity', '1');
  };

  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--spot-opacity', '0');
  };

  const Tag = as as 'div';
  return (
    <Tag
      ref={ref}
      className={`exp-tilt-surface ${className}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * Precision editorial cursor follower scoped to a container ref.
 * Uses rAF lerp and direct DOM transform for zero re-renders.
 */
export function CitationCursorFollower({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
}) {
  const followerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const container = containerRef.current;
    const follower = followerRef.current;
    if (!container || !follower) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      return;
    }

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let active = false;
    let rafId = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      follower.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
      if (active) rafId = window.requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest('button, a, select, input, .citation-alt-node, .citation-radar-series'),
      );
      follower.classList.toggle('is-hovering', isInteractive);
      if (!active) {
        active = true;
        follower.classList.add('is-active');
        currentX = targetX;
        currentY = targetY;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onLeave = () => {
      active = false;
      follower.classList.remove('is-active', 'is-hovering');
      window.cancelAnimationFrame(rafId);
    };

    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
  }, [containerRef, reduced]);

  if (reduced) return null;

  return (
    <div ref={followerRef} className="exp-cursor-follower" aria-hidden="true">
      <span className="exp-cursor-ring" />
      <span className="exp-cursor-dot" />
    </div>
  );
}

/**
 * Swiss editorial scroll-progress indicator bar.
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => {
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const scrollMax = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / scrollMax));
      el.style.transform = `scaleX(${progress.toFixed(4)})`;
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="exp-scroll-progress" aria-hidden="true">
      <div ref={barRef} className="exp-scroll-progress-bar" />
    </div>
  );
}
