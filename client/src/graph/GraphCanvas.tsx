import { useEffect, useMemo, useRef, useState } from 'react';
import { layout } from './forceLayout';

export interface CNode { id: string; label: string; color: string; radius?: number; ring?: boolean; status?: string; author?: string; year?: number | null; citationCount?: number | null }
export interface CEdge { id: string; source: string; target: string; directed?: boolean; label?: string }
interface Props { nodes: CNode[]; edges: CEdge[]; selectedId?: string | null; highlight?: Set<string> | null; onSelect: (id: string | null) => void; height?: number; ariaLabel: string; draggableNodes?: boolean; degreeSized?: boolean; highContrast?: boolean }

export function GraphCanvas({ nodes, edges, selectedId, highlight, onSelect, height = 560, ariaLabel, draggableNodes = false, degreeSized = true, highContrast = false }: Props) {
  const W = 900, H = 600;
  const sig = nodes.map((n) => n.id).join('|') + '#' + edges.map((e) => e.source + '>' + e.target).join('|');
  const pos = useMemo(() => layout(nodes.map((n) => n.id), edges, W, H), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitView = useMemo(() => {
    if (!nodes.length) return { x: 0, y: 0, k: 1 };
    const points = nodes.map((node) => pos.get(node.id)).filter((point): point is { x: number; y: number } => !!point);
    if (!points.length) return { x: 0, y: 0, k: 1 };
    const minX = Math.min(...points.map((point) => point.x)), maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y)), maxY = Math.max(...points.map((point) => point.y));
    const spanX = Math.max(120, maxX - minX), spanY = Math.max(100, maxY - minY);
    const k = Math.min(1.65, (W - 180) / spanX, (H - 150) / spanY);
    return { x: W / 2 - ((minX + maxX) / 2) * k, y: H / 2 - ((minY + maxY) / 2) * k, k };
  }, [sig, pos]);
  const [view, setView] = useState(fitView);
  const [nodeOffsets, setNodeOffsets] = useState<Map<string, { x: number; y: number }>>(() => new Map());
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const nodeDrag = useRef<{ id: string; x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => { setView(fitView); setNodeOffsets(new Map()); }, [sig, fitView]);
  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * W, my = ((e.clientY - rect.top) / rect.height) * H;
      setView((v) => { const k = Math.min(4, Math.max(0.3, v.k * (e.deltaY < 0 ? 1.12 : 0.89))); const r = k / v.k; return { k, x: mx - (mx - v.x) * r, y: my - (my - v.y) * r }; });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const degree = useMemo(() => { const d = new Map<string, number>(); edges.forEach((e) => { d.set(e.source, (d.get(e.source) || 0) + 1); d.set(e.target, (d.get(e.target) || 0) + 1); }); return d; }, [edges]);
  const nb = useMemo(() => {
    const focus = selectedId || hover?.id; if (!focus) return null;
    const s = new Set<string>([focus]); edges.forEach((e) => { if (e.source === focus) s.add(e.target); if (e.target === focus) s.add(e.source); }); return s;
  }, [selectedId, hover, edges]);

  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; };
  const move = (e: React.PointerEvent) => {
    if (nodeDrag.current && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const dx = e.clientX - nodeDrag.current.x, dy = e.clientY - nodeDrag.current.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) nodeDrag.current.moved = true;
      if (nodeDrag.current.moved) setNodeOffsets((offsets) => new Map(offsets).set(nodeDrag.current!.id, {
        x: nodeDrag.current!.ox + (dx / rect.width) * W / view.k,
        y: nodeDrag.current!.oy + (dy / rect.height) * H / view.k,
      }));
      return;
    }
    if (!drag.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect(); const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
    setView((v) => ({ ...v, x: drag.current!.vx + (dx / rect.width) * W, y: drag.current!.vy + (dy / rect.height) * H }));
  };
  const up = () => {
    if (nodeDrag.current) { nodeDrag.current = null; return; }
    if (drag.current && !drag.current.moved) onSelect(null);
    drag.current = null;
  };
  const position = (id: string) => {
    const point = pos.get(id);
    const offset = nodeOffsets.get(id);
    return point ? { x: point.x + (offset?.x || 0), y: point.y + (offset?.y || 0) } : undefined;
  };
  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(4, Math.max(0.3, v.k * f)) }));

  return (
    <div className="citation-graph-canvas relative overflow-hidden rounded-lg border border-line bg-bg">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} style={{ height, touchAction: 'none', cursor: drag.current ? 'grabbing' : 'grab' }} className="w-full select-none" role="img" aria-label={ariaLabel} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { drag.current = null; setHover(null); }} onKeyDown={(event) => { if (event.key === 'Escape') onSelect(null); }}>
        <defs>
          <filter id="citation-node-glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="5" result="blur"/><feComposite in="SourceGraphic" in2="blur" operator="over"/></filter>
          <filter id="citation-selected-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="9" result="blur"/><feComposite in="SourceGraphic" in2="blur" operator="over"/></filter>
          <marker id="citation-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#82b9d4"/></marker>
        </defs>
        <rect className="citation-graph-atmosphere" width={W} height={H} rx="12" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {edges.map((e) => {
            const a = position(e.source), b = position(e.target); if (!a || !b) return null;
            const on = nb ? nb.has(e.source) && nb.has(e.target) : true; const hl = highlight ? highlight.has(e.source) && highlight.has(e.target) : false;
            return <line className={`citation-edge${on && (selectedId || hover) ? ' is-connected' : ''}${hl ? ' is-highlighted' : ''}`} key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hl ? '#8bdcff' : '#7196b1'} strokeOpacity={on ? (hl ? 0.94 : 0.48) : 0.08} strokeWidth={hl ? 1.8 : 1} markerEnd={e.directed ? 'url(#citation-arrow)' : undefined}><title>{e.label || 'Citation relationship'}</title></line>;
          })}
          {nodes.map((n, nodeIndex) => {
            const p = position(n.id); if (!p) return null;
            const r = (n.radius || 7) + (degreeSized ? Math.min(5, (degree.get(n.id) || 0) * 0.5) : 0);
            const dim = nb ? !nb.has(n.id) : highlight ? !highlight.has(n.id) : false;
            const showLabel = nodes.length <= 16 || n.id === selectedId || n.id === hover?.id || (nb?.has(n.id) ?? false) || view.k > 1.35 || (degree.get(n.id) || 0) >= 5;
            const kind = n.color.includes('selected') ? 'selected' : n.color.includes('citing') ? 'citing' : n.color.includes('cited') ? 'cited' : n.color.includes('external') ? 'external' : 'community';
            const gradientId = `citation-node-fill-${nodeIndex}`;
            return (
              <g key={n.id} className={`citation-node citation-node-${kind}${n.id === selectedId ? ' is-selected' : ''}${n.id === hover?.id ? ' is-hovered' : ''}`} transform={`translate(${p.x} ${p.y})`} opacity={dim ? (highContrast ? 0.44 : 0.22) : 1} style={{ cursor: 'pointer', ['--node-color' as string]: `var(${n.color.match(/--([\w-]+)/)?.[0] || ''})` }} tabIndex={0} role="button" aria-label={`${n.label}${n.author ? ` · ${n.author}` : ''}${n.year ? ` · ${n.year}` : ''}${n.citationCount != null ? ` · ${n.citationCount} citations` : ''}${n.status ? ` · ${n.status}` : ''}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (draggableNodes) {
                    const offset = nodeOffsets.get(n.id);
                    nodeDrag.current = { id: n.id, x: e.clientX, y: e.clientY, ox: offset?.x || 0, oy: offset?.y || 0, moved: false };
                    (e.currentTarget as SVGGElement).setPointerCapture(e.pointerId);
                  }
                }} onClick={(e) => { e.stopPropagation(); onSelect(n.id); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(n.id); } }}
                onMouseEnter={(e) => setHover({ id: n.id, x: e.clientX, y: e.clientY })} onMouseMove={(e) => hover?.id === n.id && setHover({ id: n.id, x: e.clientX, y: e.clientY })} onMouseLeave={() => setHover(null)}>
                <circle className="citation-node-halo" r={r + (n.id === selectedId ? 13 : 8)} fill={n.color} opacity={n.id === selectedId ? .28 : .16} filter={n.id === selectedId ? 'url(#citation-selected-glow)' : 'url(#citation-node-glow)'} />
                <defs><radialGradient id={gradientId}><stop offset="0%" stopColor="white" stopOpacity=".96"/><stop offset="35%" stopColor={n.color} stopOpacity=".98"/><stop offset="100%" stopColor={n.color} stopOpacity=".78"/></radialGradient></defs>
                <circle className="citation-node-core" r={r} fill={`url(#${gradientId})`} stroke={n.color} strokeWidth={n.id === selectedId ? 2.8 : 1.6}>
                  {n.status && <title>{n.label} · {n.status}</title>}
                </circle>
                {n.ring && <circle className="citation-node-ring" r={r + 4} fill="none" stroke={n.color} strokeOpacity={0.82} />}
                {n.id === selectedId && <circle className="citation-node-selection-ring" r={r + 8} fill="none" stroke={n.color} strokeOpacity=".8" strokeWidth="1.4" />}
                {showLabel && <text className="citation-node-label" y={r + 17} textAnchor="middle" fontSize={Math.max(11, 13 / Math.max(.85, view.k * .9))} fill="#dceaf4" style={{ paintOrder: 'stroke', stroke: '#0a1420', strokeWidth: 4 }}>{n.label.length > 42 ? n.label.slice(0, 40) + '\u2026' : n.label}</text>}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button className="btn !px-2" onClick={() => zoom(1.25)} aria-label="Zoom in">+</button>
        <button className="btn !px-2" onClick={() => zoom(0.8)} aria-label="Zoom out">{'\u2212'}</button>
        <button className="btn !px-2 text-xs" onClick={() => setView(fitView)} aria-label="Fit graph to view">Fit</button>
      </div>
      <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-muted">Scroll to zoom. Drag to pan. Select a node for details.</p>
      {hover && (() => {
        const node = nodes.find((item) => item.id === hover.id);
        if (!node) return null;
        const rect = svgRef.current?.getBoundingClientRect();
        const left = rect ? Math.min(rect.width - 250, Math.max(10, hover.x - rect.left + 14)) : 12;
        const top = rect ? Math.min(rect.height - 92, Math.max(8, hover.y - rect.top - 62)) : 12;
        return <div className="citation-node-tooltip" role="status" style={{ left, top }}><strong>{node.label}</strong><span>{[node.author, node.year, node.citationCount != null ? `${node.citationCount.toLocaleString()} citations` : null].filter(Boolean).join(' · ') || 'Publication details available on selection'}</span></div>;
      })()}
    </div>
  );
}
