import './animated-metric-icons.css';

export type MetricIconVariant = 'library' | 'folder' | 'lightbulb' | 'question';

interface AnimatedMetricIconProps {
  variant: MetricIconVariant;
  size?: number;
}

/**
 * Renders animated SVG icons for the 4 overview dashboard metric cards.
 * Uses `pathLength={1}` for crisp cross-browser stroke drawing and replays smoothly on card hover.
 */
export default function AnimatedMetricIcon({ variant, size = 19 }: AnimatedMetricIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  if (variant === 'library') {
    return (
      <svg {...common} className="metric-icon-svg metric-icon-library">
        <path className="lib-line lib-line-1" pathLength={1} d="M4 4v16" />
        <path className="lib-line lib-line-2" pathLength={1} d="M8 8v12" />
        <path className="lib-line lib-line-3" pathLength={1} d="M12 6v14" />
        <path className="lib-line lib-line-4" pathLength={1} d="m16 6 4 14" />
      </svg>
    );
  }

  if (variant === 'folder') {
    return (
      <svg {...common} className="metric-icon-svg metric-icon-folder">
        <path
          className="folder-body"
          pathLength={1}
          d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"
        />
        <path className="folder-bar folder-bar-1" pathLength={1} d="M8 10v4" />
        <path className="folder-bar folder-bar-2" pathLength={1} d="M12 10v2" />
        <path className="folder-bar folder-bar-3" pathLength={1} d="M16 10v6" />
      </svg>
    );
  }

  if (variant === 'lightbulb') {
    return (
      <svg {...common} className="metric-icon-svg metric-icon-bulb">
        <defs>
          <radialGradient id="metric-bulb-glow" cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor="rgba(34, 211, 238, 0.78)" />
            <stop offset="100%" stopColor="rgba(34, 211, 238, 0)" />
          </radialGradient>
        </defs>
        <circle className="bulb-glow-core" cx="12" cy="9" r="7.5" fill="url(#metric-bulb-glow)" stroke="none" />
        <path
          className="bulb-outline"
          pathLength={1}
          d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"
        />
        <path className="bulb-base-1" pathLength={1} d="M9 18h6" />
        <path className="bulb-base-2" pathLength={1} d="M10 22h4" />
      </svg>
    );
  }

  return (
    <svg {...common} className="metric-icon-svg metric-icon-question">
      <circle className="q-pulse-ring" cx="12" cy="12" r="10" stroke="rgba(34, 211, 238, 0.85)" strokeWidth="1.6" />
      <circle className="q-circle" pathLength={1} cx="12" cy="12" r="10" />
      <path className="q-mark" pathLength={1} d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path className="q-dot" pathLength={1} d="M12 17h.01" />
    </svg>
  );
}
