import { useEffect, useId, useMemo, useRef, useState } from 'react';

export type CitationVizMode = 'timeline' | 'radial' | 'radar';

export type VizPaper = {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  citationCount: number | null;
  referenceCount: number | null;
  keywordsCount: number;
  venue?: string;
  isExternal?: boolean;
  color: string;
};

export type VizEdge = {
  id: string;
  source: string;
  target: string;
  provider: string;
};

type PositionedPaper = VizPaper & {
  x: number;
  y: number;
  radius: number;
  ringRole?: 'center' | 'citing' | 'cited' | 'other';
};

type HeatCell = {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
  avgCitations: number;
  intensity: number;
  yearLabel: string;
  tierLabel: string;
};

type RadarSeries = {
  paper: VizPaper;
  values: number[];
  rawValues: [string, string, string, string, string];
  points: Array<{ x: number; y: number }>;
  polygon: string;
};

const W = 960;
const H = 520;
const CENTER = { x: W / 2, y: H / 2 };
const RADAR_AXES = ['Citations', 'References', 'Recency', 'Library links', 'Topic depth'] as const;

function truncateLabel(text: string, limit = 24) {
  return text.length > limit ? `${text.slice(0, limit - 2)}…` : text;
}

function buildArcPath(a: PositionedPaper, b: PositionedPaper) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dist = Math.hypot(dx, dy) || 1;
  const curve = Math.min(54, dist * 0.22);
  const nx = -dy / dist;
  const ny = dx / dist;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${(mx + nx * curve).toFixed(1)} ${(my + ny * curve).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

export default function CitationVisualizations({
  mode,
  papers,
  edges,
  selectedId,
  onSelect,
}: {
  mode: CitationVizMode;
  papers: VizPaper[];
  edges: VizEdge[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<HeatCell | null>(null);
  const [cursorPt, setCursorPt] = useState<{ x: number; y: number } | null>(null);
  const [liveHeat, setLiveHeat] = useState(true);
  const [heatPhase, setHeatPhase] = useState(0);
  const focusId = hoveredId || selectedId;

  useEffect(() => {
    if (mode !== 'timeline' || !liveHeat) return;
    let frameId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      setHeatPhase((p) => (p + dt * 1.6) % (Math.PI * 2));
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [mode, liveHeat]);

  const { positioned, yearMarkers, maxCitations, heatCells } = useMemo<{
    positioned: PositionedPaper[];
    yearMarkers: Array<{ label: string; x: number }>;
    maxCitations: number;
    heatCells: HeatCell[];
  }>(() => {
    const datedYears = [...new Set(papers.map((p) => p.year).filter((y): y is number => Number.isInteger(y)))].sort((a, b) => a - b);
    const maxCit = Math.max(1, ...papers.map((p) => p.citationCount ?? 0));

    if (mode === 'timeline') {
      const hasUndated = papers.some((p) => !Number.isInteger(p.year));
      const padLeft = 88;
      const padRight = hasUndated ? 140 : 72;
      const usableW = W - padLeft - padRight;
      const minYear = datedYears[0] ?? 2020;
      const maxYear = datedYears[datedYears.length - 1] ?? minYear;
      const yearSpan = Math.max(1, maxYear - minYear);

      const raw: PositionedPaper[] = papers.map((paper, idx) => {
        const radius = paper.citationCount === null ? 9.5 : 9.5 + Math.min(8.5, Math.log10(paper.citationCount + 1) * 2.4);
        const x = Number.isInteger(paper.year)
          ? datedYears.length <= 1
            ? W / 2 - (hasUndated ? 40 : 0)
            : padLeft + (((paper.year as number) - minYear) / yearSpan) * usableW
          : W - 78;
        const citRatio = paper.citationCount === null ? 0.14 : Math.log10((paper.citationCount || 0) + 1) / Math.log10(maxCit + 1);
        const y = 410 - citRatio * 310 + ((idx % 3) - 1) * 14;
        return { ...paper, x, y, radius };
      });

      // Build realtime density & impact heatmap cells across timeline columns & tiers
      const cols = Math.max(5, Math.min(12, datedYears.length + (hasUndated ? 1 : 0)));
      const rows = 4;
      const gridLeft = 56;
      const gridRight = W - 40;
      const gridTop = 64;
      const gridBottom = 448;
      const cellW = (gridRight - gridLeft) / cols;
      const cellH = (gridBottom - gridTop) / rows;
      const tierNames = ['Peak impact', 'High impact', 'Moderate impact', 'Baseline'];
      const bins = new Map<string, { count: number; totalCit: number }>();

      raw.forEach((p) => {
        const col = Math.max(0, Math.min(cols - 1, Math.floor(((p.x - gridLeft) / (gridRight - gridLeft)) * cols)));
        const row = Math.max(0, Math.min(rows - 1, Math.floor(((p.y - gridTop) / (gridBottom - gridTop)) * rows)));
        const key = `${col}:${row}`;
        const prev = bins.get(key) || { count: 0, totalCit: 0 };
        bins.set(key, { count: prev.count + 1, totalCit: prev.totalCit + (p.citationCount ?? 0) });
      });
      const maxBin = Math.max(1, ...[...bins.values()].map((b) => b.count));
      const cells: HeatCell[] = [];
      for (let c = 0; c < cols; c += 1) {
        const colYear = hasUndated && c === cols - 1
          ? 'Undated'
          : String(Math.round(minYear + (c / Math.max(1, cols - 1)) * yearSpan));
        for (let r = 0; r < rows; r += 1) {
          const bin = bins.get(`${c}:${r}`);
          const count = bin?.count || 0;
          if (count > 0) {
            cells.push({
              key: `${c}:${r}`,
              x: gridLeft + c * cellW + 2.5,
              y: gridTop + r * cellH + 2.5,
              w: cellW - 5,
              h: cellH - 5,
              count,
              avgCitations: Math.round((bin?.totalCit || 0) / count),
              intensity: count / maxBin,
              yearLabel: colYear,
              tierLabel: tierNames[r] || 'Impact',
            });
          }
        }
      }

      // Simple iterative relaxation so nodes & labels don't collide
      for (let step = 0; step < 28; step += 1) {
        for (let i = 0; i < raw.length; i += 1) {
          for (let j = i + 1; j < raw.length; j += 1) {
            const a = raw[i];
            const b = raw[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDistX = 96;
            const minDistY = 48;
            if (Math.abs(dx) < minDistX && Math.abs(dy) < minDistY) {
              const pushY = (minDistY - Math.abs(dy)) * 0.35 * (dy >= 0 ? 1 : -1);
              const pushX = (minDistX - Math.abs(dx)) * 0.14 * (dx >= 0 ? 1 : -1);
              a.y = Math.max(66, Math.min(436, a.y - pushY));
              b.y = Math.max(66, Math.min(436, b.y + pushY));
              a.x = Math.max(68, Math.min(W - 68, a.x - pushX));
              b.x = Math.max(68, Math.min(W - 68, b.x + pushX));
            }
          }
        }
      }

      const markers = datedYears.map((year) => ({
        label: String(year),
        x:
          datedYears.length <= 1
            ? W / 2 - (hasUndated ? 40 : 0)
            : padLeft + ((year - minYear) / yearSpan) * usableW,
      }));
      if (hasUndated) markers.push({ label: 'Undated', x: W - 78 });

      return { positioned: raw, yearMarkers: markers, maxCitations: maxCit, heatCells: cells };
    }

    if (mode === 'radar') {
      return { positioned: [], yearMarkers: [], maxCitations: maxCit, heatCells: [] };
    }

    // Radial Orbit mode
    const citingSet = new Set(selectedId ? edges.filter((e) => e.target === selectedId).map((e) => e.source) : []);
    const citedSet = new Set(selectedId ? edges.filter((e) => e.source === selectedId).map((e) => e.target) : []);

    if (selectedId && papers.some((p) => p.id === selectedId)) {
      const centerPaper = papers.find((p) => p.id === selectedId)!;
      const citing = papers.filter((p) => citingSet.has(p.id));
      const cited = papers.filter((p) => citedSet.has(p.id) && !citingSet.has(p.id));
      const others = papers.filter((p) => p.id !== selectedId && !citingSet.has(p.id) && !citedSet.has(p.id));

      const placeRing = (items: VizPaper[], rx: number, ry: number, startAngle: number, arc: number, role: PositionedPaper['ringRole']) =>
        items.map((paper, idx) => {
          const angle = items.length === 1 ? startAngle + arc / 2 : startAngle + (idx / Math.max(1, items.length - 1)) * arc;
          const radius = paper.citationCount === null ? 9.5 : 9.5 + Math.min(7, Math.log10(paper.citationCount + 1) * 2.1);
          return {
            ...paper,
            x: CENTER.x + Math.cos(angle) * rx,
            y: CENTER.y + Math.sin(angle) * ry,
            radius,
            ringRole: role,
          };
        });

      const placed: PositionedPaper[] = [
        { ...centerPaper, x: CENTER.x, y: CENTER.y, radius: 15, ringRole: 'center' },
        ...placeRing(cited, 155, 115, -Math.PI * 0.85, Math.PI * 0.7, 'cited'),
        ...placeRing(citing, 235, 165, Math.PI * 0.15, Math.PI * 0.7, 'citing'),
        ...others.map((paper, idx) => {
          const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
          const radius = paper.citationCount === null ? 8.5 : 8.5 + Math.min(6, Math.log10(paper.citationCount + 1) * 1.8);
          return {
            ...paper,
            x: CENTER.x + Math.cos(angle) * 340,
            y: CENTER.y + Math.sin(angle) * 210,
            radius,
            ringRole: 'other' as const,
          };
        }),
      ];
      return { positioned: placed, yearMarkers: [], maxCitations: maxCit, heatCells: [] };
    }

    const sorted = [...papers].sort((a, b) => (b.citationCount ?? -1) - (a.citationCount ?? -1));
    const innerCount = Math.min(sorted.length, Math.max(3, Math.ceil(sorted.length * 0.32)));
    const inner = sorted.slice(0, innerCount);
    const outer = sorted.slice(innerCount);

    const placed: PositionedPaper[] = [
      ...inner.map((paper, idx) => {
        const angle = (idx / Math.max(1, inner.length)) * Math.PI * 2 - Math.PI / 2;
        const radius = paper.citationCount === null ? 10 : 10 + Math.min(7.5, Math.log10(paper.citationCount + 1) * 2.2);
        return {
          ...paper,
          x: CENTER.x + Math.cos(angle) * (outer.length ? 165 : 220),
          y: CENTER.y + Math.sin(angle) * (outer.length ? 115 : 155),
          radius,
        };
      }),
      ...outer.map((paper, idx) => {
        const angle = (idx / Math.max(1, outer.length)) * Math.PI * 2 - Math.PI / 2 + Math.PI / Math.max(4, outer.length);
        const radius = paper.citationCount === null ? 9 : 9 + Math.min(6, Math.log10(paper.citationCount + 1) * 1.8);
        return {
          ...paper,
          x: CENTER.x + Math.cos(angle) * 325,
          y: CENTER.y + Math.sin(angle) * 205,
          radius,
        };
      }),
    ];

    return { positioned: placed, yearMarkers: [], maxCitations: maxCit, heatCells: [] };
  }, [mode, papers, edges, selectedId]);

  // Interactive Radar Chart data
  const radarData = useMemo(() => {
    if (mode !== 'radar') return { series: [] as RadarSeries[], axisPoints: [] as Array<{ label: string; x: number; y: number; lx: number; ly: number }> };
    const radarR = 185;
    const radarCenter = { x: W / 2, y: H / 2 + 6 };
    const linkCounts = new Map<string, number>();
    edges.forEach((e) => {
      linkCounts.set(e.source, (linkCounts.get(e.source) || 0) + 1);
      linkCounts.set(e.target, (linkCounts.get(e.target) || 0) + 1);
    });
    const maxCit = Math.max(1, ...papers.map((p) => p.citationCount ?? 0));
    const maxRef = Math.max(1, ...papers.map((p) => p.referenceCount ?? 0));
    const maxLinks = Math.max(1, ...linkCounts.values());
    const maxKw = Math.max(1, ...papers.map((p) => p.keywordsCount || 0));
    const years = papers.map((p) => p.year).filter((y): y is number => Number.isInteger(y));
    const minY = years.length ? Math.min(...years) : 2015;
    const maxY = years.length ? Math.max(...years) : 2025;

    const axisPoints = RADAR_AXES.map((label, idx) => {
      const angle = (idx / RADAR_AXES.length) * Math.PI * 2 - Math.PI / 2;
      return {
        label,
        x: radarCenter.x + Math.cos(angle) * radarR,
        y: radarCenter.y + Math.sin(angle) * radarR,
        lx: radarCenter.x + Math.cos(angle) * (radarR + 28),
        ly: radarCenter.y + Math.sin(angle) * (radarR + 24),
      };
    });

    const displayed = [...papers]
      .sort((a, b) => {
        if (a.id === selectedId) return -1;
        if (b.id === selectedId) return 1;
        return (b.citationCount ?? -1) - (a.citationCount ?? -1);
      })
      .slice(0, 8);

    const series: RadarSeries[] = displayed.map((paper) => {
      const citScore = paper.citationCount === null ? 0.12 : Math.max(0.15, Math.log10(paper.citationCount + 1) / Math.log10(maxCit + 1));
      const refScore = paper.referenceCount === null ? 0.12 : Math.max(0.15, Math.log10(paper.referenceCount + 1) / Math.log10(maxRef + 1));
      const recencyScore = !paper.year ? 0.25 : maxY === minY ? 0.75 : 0.2 + ((paper.year - minY) / (maxY - minY)) * 0.8;
      const linkCount = linkCounts.get(paper.id) || 0;
      const linkScore = linkCount === 0 ? 0.12 : 0.2 + (linkCount / maxLinks) * 0.8;
      const kwScore = paper.keywordsCount === 0 ? 0.15 : 0.2 + (paper.keywordsCount / maxKw) * 0.8;

      const values = [citScore, refScore, recencyScore, linkScore, kwScore];
      const rawValues: [string, string, string, string, string] = [
        paper.citationCount != null ? `${paper.citationCount.toLocaleString()} citations` : 'Citations N/A',
        paper.referenceCount != null ? `${paper.referenceCount.toLocaleString()} refs` : 'Refs N/A',
        paper.year ? String(paper.year) : 'Year N/A',
        `${linkCount} library link${linkCount === 1 ? '' : 's'}`,
        `${paper.keywordsCount} topic${paper.keywordsCount === 1 ? '' : 's'}`,
      ];

      const points = values.map((val, idx) => {
        const angle = (idx / RADAR_AXES.length) * Math.PI * 2 - Math.PI / 2;
        return {
          x: radarCenter.x + Math.cos(angle) * (radarR * val),
          y: radarCenter.y + Math.sin(angle) * (radarR * val),
        };
      });

      return {
        paper,
        values,
        rawValues,
        points,
        polygon: points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '),
      };
    });

    return { series, axisPoints };
  }, [mode, papers, edges, selectedId]);

  const byId = useMemo(() => new Map(positioned.map((p) => [p.id, p])), [positioned]);
  const focusNeighbors = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    edges.forEach((e) => {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    });
    return set;
  }, [focusId, edges]);

  const hoveredPaper = hoveredId ? papers.find((p) => p.id === hoveredId) : undefined;
  const hoveredPos = hoveredId ? byId.get(hoveredId) : undefined;
  const activeRadar = radarData.series.find((s) => s.paper.id === (hoveredId || selectedId)) || radarData.series[0];

  if (mode === 'radar') {
    const radarCenter = { x: W / 2, y: H / 2 + 6 };
    const radarR = 185;
    return (
      <div className="citation-graph-canvas citation-alt-canvas citation-radar-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Interactive multi-axis citation impact radar chart"
          onClick={() => onSelect(null)}
        >
          <defs>
            <filter id={`${uid}-radar-glow`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Concentric radar web rings */}
          {[0.2, 0.4, 0.6, 0.8, 1].map((level) => {
            const pts = RADAR_AXES.map((_, idx) => {
              const angle = (idx / RADAR_AXES.length) * Math.PI * 2 - Math.PI / 2;
              return `${(radarCenter.x + Math.cos(angle) * radarR * level).toFixed(1)},${(radarCenter.y + Math.sin(angle) * radarR * level).toFixed(1)}`;
            }).join(' ');
            return <polygon key={level} points={pts} className="citation-radar-web" />;
          })}

          {/* Axis spokes & labels */}
          {radarData.axisPoints.map((axis) => (
            <g key={axis.label}>
              <line x1={radarCenter.x} y1={radarCenter.y} x2={axis.x} y2={axis.y} className="citation-radar-spoke" />
              <text x={axis.lx} y={axis.ly} textAnchor="middle" dominantBaseline="middle" className="citation-radar-axis-label">
                {axis.label}
              </text>
            </g>
          ))}

          {/* Paper radar polygons */}
          {[...radarData.series]
            .sort((a, b) => (a.paper.id === focusId ? 1 : b.paper.id === focusId ? -1 : 0))
            .map((item) => {
              const isFocused = item.paper.id === focusId;
              const dimmed = focusId && !isFocused;
              return (
                <g
                  key={item.paper.id}
                  className={`citation-radar-series ${isFocused ? 'is-active' : ''}`}
                  opacity={dimmed ? 0.24 : 1}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.paper.title} radar profile`}
                  onMouseEnter={() => setHoveredId(item.paper.id)}
                  onMouseLeave={() => setHoveredId((curr) => (curr === item.paper.id ? null : curr))}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(selectedId === item.paper.id ? null : item.paper.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(selectedId === item.paper.id ? null : item.paper.id);
                    }
                  }}
                >
                  <polygon
                    points={item.polygon}
                    fill={item.paper.color}
                    stroke={item.paper.color}
                    className="citation-radar-poly"
                    filter={isFocused ? `url(#${uid}-radar-glow)` : undefined}
                  />
                  {item.points.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={isFocused ? 5.2 : 3.4}
                      fill={item.paper.color}
                      className="citation-radar-vertex"
                    />
                  ))}
                </g>
              );
            })}
        </svg>

        {/* Interactive radar paper selector & live metric bar */}
        <div className="citation-radar-overlay">
          {activeRadar && (
            <div className="citation-radar-readout">
              <strong>{truncateLabel(activeRadar.paper.title, 44)}</strong>
              <span>{activeRadar.rawValues.join(' · ')}</span>
            </div>
          )}
          <div className="citation-radar-pills" role="list" aria-label="Publications on radar">
            {radarData.series.map((item) => (
              <button
                key={item.paper.id}
                type="button"
                className={item.paper.id === (hoveredId || selectedId) ? 'active' : ''}
                onMouseEnter={() => setHoveredId(item.paper.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelect(selectedId === item.paper.id ? null : item.paper.id)}
              >
                <i style={{ backgroundColor: item.paper.color }} />
                <span>{truncateLabel(item.paper.title, 20)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const thermalFill = (intensity: number) => {
    if (intensity >= 0.75) return 'rgba(244, 119, 104, 0.42)';
    if (intensity >= 0.45) return 'rgba(243, 162, 26, 0.34)';
    if (intensity >= 0.25) return 'rgba(34, 197, 139, 0.28)';
    return 'rgba(34, 150, 243, 0.22)';
  };

  return (
    <div className="citation-graph-canvas citation-alt-canvas">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          mode === 'timeline'
            ? 'Chronological citation landscape with realtime thermal heatmap ordered by publication year and citation impact'
            : 'Radial citation orbit arranged by citation hierarchy'
        }
        onPointerMove={(e) => {
          if (mode !== 'timeline' || !svgRef.current) return;
          const rect = svgRef.current.getBoundingClientRect();
          setCursorPt({
            x: ((e.clientX - rect.left) / rect.width) * W,
            y: ((e.clientY - rect.top) / rect.height) * H,
          });
        }}
        onPointerLeave={() => {
          setCursorPt(null);
          setHoveredCell(null);
        }}
        onClick={() => onSelect(null)}
      >
        <defs>
          <filter id={`${uid}-glow`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id={`${uid}-heat-bloom`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f3a21a" stopOpacity="0.48" />
            <stop offset="45%" stopColor="#22c58b" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2296f3" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-cursor-heat`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#22c58b" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#2296f3" stopOpacity="0" />
          </radialGradient>
          <marker
            id={`${uid}-arrow`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 0L10 5L0 10z" fill="var(--accent)" />
          </marker>
        </defs>

        {mode === 'timeline' ? (
          <g className="citation-timeline-grid">
            {/* Realtime thermal density blooms */}
            <g className="citation-timeline-heatmap">
              {positioned.map((paper, idx) => {
                const isFocused = paper.id === focusId;
                const baseR = isFocused ? 95 : 54 + (paper.citationCount ? Math.min(28, Math.log10(paper.citationCount + 1) * 9) : 0);
                const pulse = liveHeat ? Math.sin(heatPhase + idx * 0.7) * 6 : 0;
                return (
                  <circle
                    key={`bloom-${paper.id}`}
                    cx={paper.x}
                    cy={paper.y}
                    r={baseR + pulse}
                    fill={`url(#${uid}-heat-bloom)`}
                    opacity={isFocused ? 0.95 : 0.45}
                    pointerEvents="none"
                  />
                );
              })}
              {cursorPt && (
                <circle
                  cx={cursorPt.x}
                  cy={cursorPt.y}
                  r="88"
                  fill={`url(#${uid}-cursor-heat)`}
                  pointerEvents="none"
                />
              )}
              {heatCells.map((cell, idx) => {
                const isHot = hoveredCell?.key === cell.key;
                const shimmer = liveHeat ? Math.sin(heatPhase + idx * 0.5) * 0.08 : 0;
                return (
                  <g
                    key={cell.key}
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell((c) => (c?.key === cell.key ? null : c))}
                  >
                    <rect
                      x={cell.x}
                      y={cell.y}
                      width={cell.w}
                      height={cell.h}
                      rx="10"
                      className={`citation-heat-cell ${isHot ? 'is-hot' : ''}`}
                      fill={thermalFill(cell.intensity)}
                      style={{ opacity: Math.min(0.92, Math.max(0.28, 0.42 + cell.intensity * 0.44 + shimmer)) }}
                    />
                    {cell.count > 1 && (
                      <text
                        x={cell.x + cell.w - 8}
                        y={cell.y + 15}
                        textAnchor="end"
                        className="citation-heat-count"
                      >
                        {cell.count}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
            {[
              { y: 100, label: `High impact (${maxCitations.toLocaleString()})` },
              { y: 255, label: 'Moderate impact' },
              { y: 410, label: 'Baseline / uncounted' },
            ].map((band) => (
              <g key={band.y}>
                <line x1="56" y1={band.y} x2={W - 40} y2={band.y} className="citation-grid-line" />
                <text x="60" y={band.y - 7} className="citation-grid-label">
                  {band.label}
                </text>
              </g>
            ))}
            {yearMarkers.map((marker) => (
              <g key={marker.label}>
                <line x1={marker.x} y1="54" x2={marker.x} y2="455" className="citation-grid-v" />
                <text x={marker.x} y="478" textAnchor="middle" className="citation-year-label">
                  {marker.label}
                </text>
              </g>
            ))}
          </g>
        ) : (
          <g className="citation-radial-guides" aria-hidden="true">
            <ellipse cx={CENTER.x} cy={CENTER.y} rx="165" ry="115" className="citation-orbit-ring" />
            <ellipse cx={CENTER.x} cy={CENTER.y} rx="245" ry="165" className="citation-orbit-ring" />
            <ellipse cx={CENTER.x} cy={CENTER.y} rx="335" ry="210" className="citation-orbit-ring" />
            <circle cx={CENTER.x} cy={CENTER.y} r="6" className="citation-orbit-center-dot" />
          </g>
        )}

        {/* Curved citation arcs */}
        <g className="citation-alt-edges">
          {edges.map((edge) => {
            const a = byId.get(edge.source);
            const b = byId.get(edge.target);
            if (!a || !b) return null;
            const active = focusId === a.id || focusId === b.id;
            return (
              <path
                key={edge.id}
                d={buildArcPath(a, b)}
                className={`citation-alt-edge ${active ? 'active' : ''}`}
                opacity={focusNeighbors ? (active ? 0.92 : 0.12) : 0.56}
                markerEnd={`url(#${uid}-arrow)`}
              />
            );
          })}
        </g>

        {/* Luminous paper nodes */}
        <g className="citation-alt-nodes">
          {positioned.map((paper) => {
            const isSelected = selectedId === paper.id;
            const isHovered = hoveredId === paper.id;
            const dimmed = focusNeighbors ? !focusNeighbors.has(paper.id) : false;
            return (
              <g
                key={paper.id}
                className={`citation-alt-node ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''}`}
                transform={`translate(${paper.x.toFixed(1)} ${paper.y.toFixed(1)})`}
                opacity={dimmed ? 0.28 : 1}
                role="button"
                tabIndex={0}
                aria-label={`${paper.title}${paper.year ? `, ${paper.year}` : ''}${paper.citationCount != null ? `, ${paper.citationCount} citations` : ''}`}
                onMouseEnter={() => setHoveredId(paper.id)}
                onMouseLeave={() => setHoveredId((curr) => (curr === paper.id ? null : curr))}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(isSelected ? null : paper.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(isSelected ? null : paper.id);
                  }
                }}
              >
                <circle
                  r={paper.radius + 9}
                  fill={paper.color}
                  className="citation-alt-halo"
                  filter={isSelected || isHovered ? `url(#${uid}-glow)` : undefined}
                />
                {(isSelected || isHovered || paper.ringRole === 'center') && (
                  <circle r={paper.radius + 4.5} stroke={paper.color} className="citation-alt-ring" />
                )}
                <circle
                  r={paper.radius}
                  fill={paper.color}
                  className="citation-alt-core"
                />
                <circle
                  cx={-paper.radius * 0.32}
                  cy={-paper.radius * 0.32}
                  r={Math.max(1.6, paper.radius * 0.24)}
                  className="citation-alt-specular"
                />
                <text y={paper.radius + 15} textAnchor="middle" className="citation-alt-label">
                  {truncateLabel(paper.title, mode === 'timeline' ? 22 : 24)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {mode === 'timeline' && (
        <>
          {hoveredCell && !hoveredPaper && (
            <div className="citation-heat-readout" role="status">
              <strong>{hoveredCell.yearLabel}</strong> · {hoveredCell.tierLabel} · {hoveredCell.count} paper{hoveredCell.count === 1 ? '' : 's'} · {hoveredCell.avgCitations.toLocaleString()} avg citations
            </div>
          )}
          <div className="citation-heat-legend">
            <button
              type="button"
              className={`citation-heat-toggle ${liveHeat ? 'is-live' : ''}`}
              onClick={() => setLiveHeat((v) => !v)}
              aria-pressed={liveHeat}
            >
              <b />
              <span>{liveHeat ? 'Live heatmap' : 'Heatmap paused'}</span>
            </button>
            <span className="citation-heat-scale" aria-hidden="true" />
          </div>
        </>
      )}

      {hoveredPaper && hoveredPos && (
        <div
          className="citation-node-tooltip"
          role="status"
          style={{
            left: `${Math.min(72, Math.max(4, (hoveredPos.x / W) * 100 + 2))}%`,
            top: `${Math.min(74, Math.max(6, (hoveredPos.y / H) * 100 - 12))}%`,
          }}
        >
          <strong>{hoveredPaper.title}</strong>
          <span>
            {[
              hoveredPaper.authors.slice(0, 2).join(', '),
              hoveredPaper.year,
              hoveredPaper.citationCount != null
                ? `${hoveredPaper.citationCount.toLocaleString()} citations`
                : 'Citation count unavailable',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
}
