import { useEffect, useRef, useState } from 'react';

interface AnimatedCountProps {
  value: number;
  durationMs?: number;
  className?: string;
}

/**
 * Smoothly counts to `value` using ease-out cubic timing whenever `value` changes
 * or the counter re-enters the viewport on scroll. Respects `prefers-reduced-motion`.
 */
export default function AnimatedCount({ value, durationMs = 650, className }: AnimatedCountProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const elementRef = useRef<HTMLSpanElement | null>(null);
  const previousValueRef = useRef<number>(0);
  const frameIdRef = useRef<number>(0);
  const isInViewRef = useRef<boolean>(false);

  const runAnimation = (from: number, to: number) => {
    cancelAnimationFrame(frameIdRef.current);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || from === to) {
      previousValueRef.current = to;
      setDisplayValue(to);
      return;
    }

    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (to - from) * eased);

      setDisplayValue(next);

      if (progress < 1) {
        frameIdRef.current = requestAnimationFrame(tick);
      } else {
        previousValueRef.current = to;
      }
    };

    frameIdRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const node = elementRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      runAnimation(previousValueRef.current, value);
      return () => cancelAnimationFrame(frameIdRef.current);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !isInViewRef.current) {
            isInViewRef.current = true;
            runAnimation(0, value);
          } else if (!entry.isIntersecting && isInViewRef.current) {
            isInViewRef.current = false;
            cancelAnimationFrame(frameIdRef.current);
            previousValueRef.current = 0;
          }
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameIdRef.current);
    };
  }, [value, durationMs]);

  useEffect(() => {
    if (isInViewRef.current) {
      runAnimation(previousValueRef.current, value);
    }
    return () => cancelAnimationFrame(frameIdRef.current);
  }, [value, durationMs]);

  return (
    <span ref={elementRef} className={className}>
      {displayValue}
    </span>
  );
}
