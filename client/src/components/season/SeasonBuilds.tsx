import type { SeasonId, SeasonPhase } from '../../config/seasons.config';

interface SeasonBuildsProps {
  season: SeasonId;
  phase: SeasonPhase;
  winterClearMode: 'gust' | 'melt';
}

export function SeasonBuilds({ season, phase, winterClearMode }: SeasonBuildsProps) {
  const showBuilds = phase === 'building' || phase === 'lingering' || phase === 'clearing';
  const phaseClass = `is-${phase}${season === 'winter' && phase === 'clearing' ? ` clear-${winterClearMode}` : ''}`;

  return (
    <div
      className={`rl-season-builds rl-season-${season} ${showBuilds ? 'is-visible' : ''} ${phaseClass}`}
      aria-hidden="true"
    >
      {season === 'winter' && (
        <>
          <div className="rl-build rl-build-1 rl-build-pine" style={{ left: '12%' }}>
            <svg viewBox="0 0 32 34" width="28" height="30">
              <rect x="14" y="25" width="4" height="7" rx="1" fill="#6b4423" />
              <polygon points="16,3 6,16 26,16" fill="#1e6b52" />
              <polygon points="16,9 4,26 28,26" fill="#175943" />
              <path d="M16 3 L11.5 9 Q16 11.2 20.5 9 Z" fill="#eef9ff" opacity="0.95" />
              <path d="M9.5 16 Q16 18.6 22.5 16 L19.5 12 Q16 14 12.5 12 Z" fill="#e0f4ff" opacity="0.9" />
            </svg>
          </div>
          <div className="rl-build rl-build-2 rl-build-snowman" style={{ left: '30%' }}>
            <svg viewBox="0 0 30 34" width="26" height="30">
              <circle cx="15" cy="24" r="8" fill="#f1f8ff" stroke="#bae6fd" strokeWidth="0.9" />
              <circle cx="15" cy="13.5" r="5.5" fill="#f8fcff" stroke="#bae6fd" strokeWidth="0.9" />
              <circle cx="13.2" cy="12.5" r="0.9" fill="#0f172a" />
              <circle cx="16.8" cy="12.5" r="0.9" fill="#0f172a" />
              <polygon points="15,13.6 20.5,14.6 15,15.4" fill="#f97316" />
              <rect x="10" y="17.8" width="10" height="2.4" rx="1.2" fill="#ef4444" />
              <rect x="17" y="19" width="2.4" height="5" rx="1" fill="#ef4444" />
              <circle cx="15" cy="23" r="0.9" fill="#1e293b" />
              <circle cx="15" cy="26.2" r="0.9" fill="#1e293b" />
              <rect x="10.5" y="7.8" width="9" height="1.8" rx="0.9" fill="#1e293b" />
              <rect x="12" y="3.5" width="6" height="4.8" rx="1" fill="#1e293b" />
            </svg>
          </div>
          <div className="rl-build rl-build-3 rl-build-igloo" style={{ left: '66%' }}>
            <svg viewBox="0 0 42 26" width="38" height="24">
              <path d="M3 24 A18 18 0 0 1 39 24 Z" fill="#e8f6ff" stroke="#93c5fd" strokeWidth="0.9" />
              <path d="M8 14 H34 M5 19 H37" stroke="#bae6fd" strokeWidth="0.8" />
              <path d="M16 24 V17 A5 5 0 0 1 26 17 V24 Z" fill="#1e3a5f" opacity="0.72" />
              <path d="M14 24 V18 A7 7 0 0 1 28 18 V24" fill="none" stroke="#dbeafe" strokeWidth="2" />
            </svg>
          </div>
          <div className="rl-build rl-build-4 rl-build-penguin" style={{ left: '84%' }}>
            <svg viewBox="0 0 26 30" width="23" height="26">
              <ellipse cx="13" cy="17" rx="7" ry="10" fill="#0f172a" />
              <ellipse cx="13" cy="18.5" rx="4.4" ry="7.2" fill="#f8fafc" />
              <circle cx="11" cy="11.2" r="0.9" fill="#f8fafc" />
              <circle cx="15" cy="11.2" r="0.9" fill="#f8fafc" />
              <polygon points="13,12 10.6,13.6 15.4,13.6" fill="#f59e0b" />
              <ellipse cx="10.2" cy="26.8" rx="2.6" ry="1.3" fill="#f59e0b" />
              <ellipse cx="15.8" cy="26.8" rx="2.6" ry="1.3" fill="#f59e0b" />
            </svg>
          </div>
        </>
      )}

      {season === 'spring' && (
        <>
          <div className="rl-build rl-build-1 rl-build-tree" style={{ left: '14%' }}>
            <svg viewBox="0 0 38 34" width="34" height="30">
              <path d="M17 32 L18 17 H20 L21 32 Z" fill="#6b4226" />
              <circle cx="13" cy="14" r="7.5" fill="#fbcfe8" />
              <circle cx="24" cy="14.5" r="7" fill="#f9a8d4" />
              <circle cx="18.5" cy="9.5" r="8" fill="#fce7f3" />
              <circle cx="16" cy="11" r="1.3" fill="#f472b6" />
              <circle cx="23" cy="13" r="1.2" fill="#ec4899" />
              <circle cx="11" cy="15" r="1.1" fill="#ec4899" />
            </svg>
          </div>
          <div className="rl-build rl-build-2 rl-build-flowers" style={{ left: '34%' }}>
            <svg viewBox="0 0 56 26" width="50" height="23">
              {[
                { x: 9, c: '#f472b6', h: 10 },
                { x: 21, c: '#fbbf24', h: 7 },
                { x: 34, c: '#c084fc', h: 11 },
                { x: 46, c: '#fb7185', h: 8 },
              ].map((fl) => (
                <g key={fl.x} className="rl-flower-sway">
                  <line x1={fl.x} y1="25" x2={fl.x} y2={fl.h} stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx={fl.x - 2.6} cy={fl.h} r="2.3" fill={fl.c} />
                  <circle cx={fl.x + 2.6} cy={fl.h} r="2.3" fill={fl.c} />
                  <circle cx={fl.x} cy={fl.h - 2.6} r="2.3" fill={fl.c} />
                  <circle cx={fl.x} cy={fl.h + 2.2} r="2.3" fill={fl.c} />
                  <circle cx={fl.x} cy={fl.h} r="1.8" fill="#fef08a" />
                </g>
              ))}
            </svg>
          </div>
          <div className="rl-build rl-build-3 rl-build-nest" style={{ left: '78%' }}>
            <svg viewBox="0 0 40 26" width="36" height="23">
              <g className="rl-chick-bob">
                <circle cx="15" cy="12" r="4" fill="#fde047" />
                <circle cx="13.8" cy="11.2" r="0.6" fill="#0f172a" />
                <polygon points="15,12 17,13 15,13.6" fill="#f97316" />
              </g>
              <g className="rl-chick-bob rl-delay-2">
                <circle cx="24" cy="12.5" r="3.6" fill="#facc15" />
                <circle cx="25" cy="11.7" r="0.6" fill="#0f172a" />
                <polygon points="24,12.5 22,13.4 24,14" fill="#f97316" />
              </g>
              <path d="M5 16 Q20 28 35 16 Q31 14 20 15 Q9 14 5 16 Z" fill="#92400e" />
              <path d="M8 17 Q20 22 32 17" fill="none" stroke="#b45309" strokeWidth="1.2" />
            </svg>
          </div>
        </>
      )}

      {season === 'summer' && (
        <>
          <div className="rl-build rl-build-1 rl-build-umbrella" style={{ left: '14%' }}>
            <svg viewBox="0 0 36 34" width="32" height="30">
              <line x1="18" y1="12" x2="21" y2="32" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
              <path d="M4 16 A14 11 0 0 1 32 16 Z" fill="#f43f5e" />
              <path d="M10 16 A8 11 0 0 1 26 16 Z" fill="#fef3c7" />
              <path d="M14.5 16 A4 11 0 0 1 21.5 16 Z" fill="#f43f5e" />
              <circle cx="18" cy="4.5" r="1.4" fill="#fbbf24" />
            </svg>
          </div>
          <div className="rl-build rl-build-2 rl-build-castle" style={{ left: '31%' }}>
            <svg viewBox="0 0 42 28" width="38" height="25">
              <rect x="6" y="13" width="30" height="14" fill="#f5c97b" rx="1" />
              <rect x="4" y="9" width="8" height="18" fill="#eab55e" rx="1" />
              <rect x="30" y="9" width="8" height="18" fill="#eab55e" rx="1" />
              <rect x="15" y="6" width="12" height="21" fill="#f9d89c" rx="1" />
              <path d="M18 27 V20 A3 3 0 0 1 24 20 V27 Z" fill="#92400e" opacity="0.7" />
              <line x1="21" y1="6" x2="21" y2="1" stroke="#b45309" strokeWidth="1" />
              <polygon points="21,1 26,3 21,5" fill="#ef4444" />
            </svg>
          </div>
          <div className="rl-build rl-build-3 rl-build-icecream" style={{ left: '66%' }}>
            <svg viewBox="0 0 26 32" width="24" height="28">
              <polygon points="7,15 19,15 13,30" fill="#d99a4e" />
              <circle cx="13" cy="12" r="6" fill="#fda4af" className="rl-icecream-melt" />
              <circle cx="13" cy="7.5" r="4.5" fill="#fef3c7" className="rl-icecream-melt" />
              <path className="rl-icecream-drip" d="M10 14 V19 M16 13 V21" stroke="#fda4af" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </div>
          <div className="rl-build rl-build-4 rl-build-crab" style={{ left: '84%' }}>
            <svg viewBox="0 0 32 20" width="28" height="18">
              <ellipse cx="16" cy="12" rx="7.5" ry="5" fill="#ef4444" />
              <path d="M9 12 L4 8 M23 12 L28 8 M9 15 L4 18 M23 15 L28 18" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="13.5" cy="8.5" r="1.3" fill="#0f172a" />
              <circle cx="18.5" cy="8.5" r="1.3" fill="#0f172a" />
              <circle cx="4" cy="7" r="2.2" fill="#f87171" />
              <circle cx="28" cy="7" r="2.2" fill="#f87171" />
            </svg>
          </div>
        </>
      )}

      {season === 'rainy' && (
        <>
          <div className="rl-build rl-build-rainbow" style={{ left: '50%' }}>
            <svg viewBox="0 0 110 40" width="110" height="40">
              <path d="M8 38 A47 34 0 0 1 102 38" fill="none" stroke="#f87171" strokeWidth="3" opacity="0.42" />
              <path d="M12 38 A43 30 0 0 1 98 38" fill="none" stroke="#fbbf24" strokeWidth="3" opacity="0.42" />
              <path d="M16 38 A39 26 0 0 1 94 38" fill="none" stroke="#34d399" strokeWidth="3" opacity="0.42" />
              <path d="M20 38 A35 22 0 0 1 90 38" fill="none" stroke="#38bdf8" strokeWidth="3" opacity="0.42" />
              <path d="M24 38 A31 18 0 0 1 86 38" fill="none" stroke="#a78bfa" strokeWidth="3" opacity="0.42" />
            </svg>
          </div>
          <div className="rl-build rl-build-1 rl-build-boat" style={{ left: '16%' }}>
            <svg viewBox="0 0 38 24" width="34" height="22">
              <polygon points="19,3 11,16 27,16" fill="#f8fafc" stroke="#93c5fd" strokeWidth="0.9" />
              <polygon points="4,15 34,15 28,22 10,22" fill="#e2e8f0" stroke="#60a5fa" strokeWidth="0.9" />
            </svg>
          </div>
          <div className="rl-build rl-build-2 rl-build-frog" style={{ left: '36%' }}>
            <svg viewBox="0 0 36 22" width="32" height="20">
              <ellipse cx="18" cy="18" rx="14" ry="3.5" fill="#16a34a" />
              <path d="M18 18 L30 16.5 L26 20.5 Z" fill="rgba(56,189,248,0.65)" />
              <ellipse cx="17" cy="13" rx="6" ry="4.5" fill="#4ade80" />
              <circle cx="14.5" cy="9" r="2" fill="#4ade80" />
              <circle cx="19.5" cy="9" r="2" fill="#4ade80" />
              <circle cx="14.5" cy="8.8" r="0.9" fill="#0f172a" />
              <circle cx="19.5" cy="8.8" r="0.9" fill="#0f172a" />
            </svg>
          </div>
          <div className="rl-build rl-build-3 rl-build-kids-umbrella" style={{ left: '80%' }}>
            <svg viewBox="0 0 34 32" width="30" height="28">
              <path d="M17 14 V26 A3 3 0 0 1 11 26" fill="none" stroke="#94a3b8" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M4 16 A13 11 0 0 1 30 16 Z" fill="#38bdf8" />
              <path d="M11 16 A6 11 0 0 1 23 16 Z" fill="#facc15" />
            </svg>
          </div>
        </>
      )}

      {season === 'autumn' && (
        <>
          <div className="rl-build rl-build-1 rl-build-scarecrow" style={{ left: '14%' }}>
            <svg viewBox="0 0 34 36" width="30" height="32">
              <line x1="17" y1="12" x2="17" y2="34" stroke="#78350f" strokeWidth="2.2" />
              <line x1="6" y1="18" x2="28" y2="18" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
              <rect x="12" y="15" width="10" height="10" rx="1.5" fill="#d97706" />
              <circle cx="17" cy="11" r="4" fill="#fde68a" />
              <polygon points="10,9 24,9 17,2" fill="#92400e" />
            </svg>
          </div>
          <div className="rl-build rl-build-2 rl-build-pumpkin" style={{ left: '32%' }}>
            <svg viewBox="0 0 32 24" width="28" height="21">
              <path d="M15 6 Q16 2 18.5 2.5" fill="none" stroke="#15803d" strokeWidth="2.2" strokeLinecap="round" />
              <ellipse cx="11" cy="14" rx="6" ry="7.5" fill="#ea580c" />
              <ellipse cx="21" cy="14" rx="6" ry="7.5" fill="#ea580c" />
              <ellipse cx="16" cy="14" rx="6.5" ry="8" fill="#f97316" />
              <polygon points="12.5,12.5 14.5,12.5 13.5,10.5" fill="#fef08a" opacity="0.85" />
              <polygon points="17.5,12.5 19.5,12.5 18.5,10.5" fill="#fef08a" opacity="0.85" />
            </svg>
          </div>
          <div className="rl-build rl-build-3 rl-build-mushrooms" style={{ left: '68%' }}>
            <svg viewBox="0 0 36 26" width="32" height="23">
              <rect x="10" y="14" width="4" height="10" rx="1.2" fill="#fef3c7" />
              <path d="M5 15 A7 7 0 0 1 19 15 Z" fill="#dc2626" />
              <circle cx="10" cy="11.5" r="1.2" fill="#fff" />
              <circle cx="15" cy="12.5" r="1" fill="#fff" />
              <rect x="23" y="16" width="3.4" height="8" rx="1" fill="#fde68a" />
              <path d="M19 17 A5.8 5.8 0 0 1 30.6 17 Z" fill="#ea580c" />
              <circle cx="24.5" cy="14" r="1" fill="#fff" />
            </svg>
          </div>
          <div className="rl-build rl-build-4 rl-build-hedgehog" style={{ left: '84%' }}>
            <svg viewBox="0 0 32 20" width="28" height="18">
              <path d="M6 16 A10 9 0 0 1 25 14 L29 15 L25 17 Z" fill="#78350f" />
              <ellipse cx="22.5" cy="14.2" rx="4.5" ry="3.2" fill="#fde68a" />
              <circle cx="23.5" cy="13.5" r="0.8" fill="#0f172a" />
              <circle cx="28.6" cy="14.8" r="1" fill="#0f172a" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
