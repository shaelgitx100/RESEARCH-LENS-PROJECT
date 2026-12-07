import { useRef, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import './glass-pill-button.css';

interface GlassPillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

const BOLD_3D_SPRING = { type: 'spring', stiffness: 460, damping: 24, mass: 0.7 } as const;

export default function GlassPillButton({
  children,
  className = '',
  type = 'button',
  disabled = false,
  onPointerMove,
  onPointerLeave,
  ...rest
}: GlassPillButtonProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!reducedMotion && !disabled && wrapRef.current) {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const nx = (x / Math.max(1, rect.width) - 0.5) * 2;
      const ny = (y / Math.max(1, rect.height) - 0.5) * 2;
      wrapRef.current.style.setProperty('--mx', `${x}px`);
      wrapRef.current.style.setProperty('--my', `${y}px`);
      wrapRef.current.style.setProperty('--rx', `${(-ny * 7).toFixed(2)}deg`);
      wrapRef.current.style.setProperty('--ry', `${(nx * 10).toFixed(2)}deg`);
    }
    onPointerMove?.(event);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLButtonElement>) => {
    if (wrapRef.current) {
      wrapRef.current.style.removeProperty('--mx');
      wrapRef.current.style.removeProperty('--my');
      wrapRef.current.style.removeProperty('--rx');
      wrapRef.current.style.removeProperty('--ry');
    }
    onPointerLeave?.(event);
  };

  return (
    <motion.div
      ref={wrapRef}
      className={`rl-apple-glass-wrap ${className}`.trim()}
      whileTap={reducedMotion || disabled ? undefined : { scale: 0.98 }}
      transition={BOLD_3D_SPRING}
    >
      <button
        type={type}
        disabled={disabled}
        className="rl-apple-glass-btn"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        {...(rest as any)}
      >
        <span className="rl-apple-glass-specular" aria-hidden="true" />
        <span className="rl-apple-glass-sheen" aria-hidden="true" />
        <span className="rl-apple-glass-label">{children}</span>
      </button>
    </motion.div>
  );
}

