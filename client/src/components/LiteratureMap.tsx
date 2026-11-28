import { useEffect, useId, useMemo, useState } from 'react';
import { Compass, Search, Sparkles } from 'lucide-react';
import './literature-map.css';

type MapPaper = {
  _id?: string;
  projectId?: string;
  title: string;
  authors?: string[];
  keywords?: string[];
  abstract?: string;
  extractedText?: string;
  publicationYear?: number;
  venue?: string;
  publicationUrl?: string;
  doi?: string;
};

type MapProject = {
  _id: string;
  title: string;
  topic?: string;
  keywords?: string[];
};

type NodeType = 'paper' | 'author' | 'keyword' | 'topic';
type MapNode = {
  id: string;
  label: string;
  type: NodeType;
  description: string;
  paper?: MapPaper;
  x: number;
  y: number;
  baseAngle: number;
  orbitIndex: number;
};
type MapEdge = { id: string; source: string; target: string; label: string };

const NODE_LABELS: Record<NodeType, string> = {
  paper: 'Papers',
  author: 'Authors',
  keyword: 'Keywords',
  topic: 'Project topics',
};
const MAP_CENTER = { x: 480, y: 280 };

const norm = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
const CONTENT_STOP_WORDS = new Set(
  'research study studies method methods model models data analysis result results approach using used based paper papers'.split(
    /\s+/,
  ),
);
const TEXT_STOP_WORDS = new Set(
  'about after again against all also although among an and any are around as at based be because been before being between both but by can could did do does during each either enough especially etc even ever every few for from further had has have having he her here hers herself him himself his how however i if in into is it its itself just less many may me might more most much must my myself neither no nor not of off on once one only or other our ours ourselves out over own same she should since so some such than that the their theirs them themselves then there these they this those through to too under until up upon us very was we were what when where which while who whom whose why will with within without would you your yours yourselves according academic analysis approach accordingly actually added additional affect affected affects afterwards almost alone along already although always among amongst anyone anything anyway anywhere apparently appear appreciate appropriate associated available away became become becomes becoming beforehand behalf behind besides beyond brief came certain clearly come contain concerning consequently consider considered course currently definitely described despite detailed due edu eight else elsewhere employed entirely especially et ever exactly example existing far fifth first following former formerly forth found four hence her hereby herein hereupon herself high hopefully ignored immediate inasmuch indicate indicated indicates inner insofar instead just latter latterly least less lest let like likely little look looking ltd mainly may maybe meantime meanwhile merely moreover mostly name namely nd near nearly necessary need needs neither never nevertheless next nine nobody non none nonetheless noone normally nothing novel now nowhere obviously often oh okay old once onwards others otherwise outside overall particular particularly per perhaps placed please plus possible presumably probably provides que quite rather rd re really reasonably regarding regardless regards relatively respectively right said saw say saying says second secondly see seeing seem seemed seeming seems seen self selves sensible sent serious seriously seven several shall six somehow someone something sometime sometimes somewhat somewhere soon sorry specified specify sub such sup sure take taken tell tends th thank thanks thanx third thorough thoroughly though three throughout thru thus together took toward towards tried tries truly try trying twice two un uncom used use used using various via viz vs want wants way welcome well went whatever whenever whereafter whereas whereby wherein whereupon wherever whether whence whither whoever whole willing wish within wonder yes yet'.split(
    /\s+/,
  ),
);

function makeMap(project: Partial<MapProject>, papers: MapPaper[]) {
  const nodes = new Map<string, Omit<MapNode, 'x' | 'y' | 'baseAngle' | 'orbitIndex'>>();
  const edges = new Map<string, MapEdge>();

  const addNode = (node: Omit<MapNode, 'x' | 'y' | 'baseAngle' | 'orbitIndex'>) => {
    if (!nodes.has(node.id)) nodes.set(node.id, node);
  };
  const addEdge = (source: string, target: string, label: string) => {
    const key = [source, target].sort().join('|');
    if (!edges.has(key)) edges.set(key, { id: key, source, target, label });
  };
  const topics = [
    ...new Set(
      [project.topic || '', ...(project.keywords || [])]
        .map((item) => item.trim())
        .filter((item) => item.length > 2),
    ),
  ];
  const termCounts = papers.map((paper) => {
    const text = `${paper.title} ${paper.abstract || ''} ${(paper.extractedText || '').slice(0, 12000)}`.toLowerCase();
    const counts = new Map<string, number>();
    (text.match(/[a-z][a-z0-9-]{2,}/g) || []).forEach((term) => {
      if (
        !TEXT_STOP_WORDS.has(term) &&
        !CONTENT_STOP_WORDS.has(term) &&
        !/^\d+$/.test(term)
      ) {
        counts.set(term, (counts.get(term) || 0) + 1);
      }
    });
    return counts;
  });
  const documentFrequency = new Map<string, number>();
  termCounts.forEach((counts) =>
    counts.forEach((_count, term) =>
      documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1),
    ),
  );
  const sharedTerms = new Set(
    [...documentFrequency].filter(([, count]) => count > 1).map(([term]) => term),
  );

  papers.forEach((paper, index) => {
    const id = `paper:${paper._id || index}`;
    addNode({
      id,
      label: paper.title,
      type: 'paper',
      description: 'Saved publication metadata in this project.',
      paper,
    });

    [...new Set((paper.authors || []).map((name) => name.trim()).filter(Boolean))]
      .slice(0, 6)
      .forEach((name) => {
        const authorId = `author:${norm(name)}`;
        addNode({
          id: authorId,
          label: name,
          type: 'author',
          description: 'Author listed in the saved publication metadata.',
        });
        addEdge(id, authorId, 'authored by');
      });

    const explicitKeywords = [
      ...new Set((paper.keywords || []).map((word) => word.trim()).filter(Boolean)),
    ].slice(0, 8);
    explicitKeywords.forEach((word) => {
      const keywordId = `keyword:${norm(word)}`;
      addNode({
        id: keywordId,
        label: word,
        type: 'keyword',
        description: 'Keyword listed in the saved publication metadata.',
      });
      addEdge(id, keywordId, 'tagged with');
    });
    const explicitIds = new Set(explicitKeywords.map((word) => norm(word)));
    [...(termCounts[index] || [])]
      .filter(([term]) => (sharedTerms.has(term) || explicitKeywords.length === 0) && !explicitIds.has(term))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .forEach(([term]) => {
        const keywordId = `keyword:${term}`;
        const label =
          term.length <= 3
            ? term.toUpperCase()
            : `${term[0].toUpperCase()}${term.slice(1)}`;
        addNode({
          id: keywordId,
          label,
          type: 'keyword',
          description: sharedTerms.has(term)
            ? 'Term repeated in the title, abstract, or extracted text of multiple saved papers.'
            : 'Derived from this paper’s title, abstract, or extracted text; not a provider-supplied keyword.',
        });
        addEdge(id, keywordId, 'shares term');
      });

    const haystack = norm(
      [paper.title, paper.abstract || '', ...(paper.keywords || [])].join(' '),
    );
    topics.forEach((topic) => {
      if (!haystack.includes(norm(topic))) return;
      const topicId = `topic:${norm(topic)}`;
      addNode({
        id: topicId,
        label: topic,
        type: 'topic',
        description: 'Project topic or keyword found in this paper’s saved metadata.',
      });
      addEdge(id, topicId, 'matches project topic');
    });
  });

  const paperNodes = [...nodes.values()].filter((node) => node.type === 'paper');
  const conceptNodes = [...nodes.values()]
    .filter((node) => node.type !== 'paper')
    .sort((a, b) => a.type.localeCompare(b.type) || a.label.localeCompare(b.label));
  const positionedNodes = [
    ...paperNodes.map((node, index) => {
      const angle =
        (index / Math.max(1, paperNodes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        ...node,
        x: MAP_CENTER.x + Math.cos(angle) * 205,
        y: MAP_CENTER.y + Math.sin(angle) * 155,
        baseAngle: angle,
        orbitIndex: index,
      };
    }),
    ...conceptNodes.map((node, index) => {
      const angle =
        (index / Math.max(1, conceptNodes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        ...node,
        x: MAP_CENTER.x + Math.cos(angle) * 325,
        y: MAP_CENTER.y + Math.sin(angle) * 215,
        baseAngle: angle,
        orbitIndex: index,
      };
    }),
  ];
  return { nodes: positionedNodes, edges: [...edges.values()] };
}

function buildCurvedEdgePath(source: MapNode, target: MapNode): string {
  const midX = (source.x + target.x) / 2;
  const midY = (source.y + target.y) / 2;
  const cx = midX + (MAP_CENTER.x - midX) * 0.22;
  const cy = midY + (MAP_CENTER.y - midY) * 0.22;
  return `M ${source.x} ${source.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${target.x} ${target.y}`;
}

export default function LiteratureMap({
  project,
  papers,
  onCreateProject,
  onDiscover,
}: {
  project?: MapProject;
  papers: MapPaper[];
  onCreateProject: () => void;
  onDiscover: () => void;
}) {
  const uid = useId().replace(/:/g, '');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [simTime, setSimTime] = useState(0);
  const [visibleTypes, setVisibleTypes] = useState<Set<NodeType>>(
    new Set(['paper', 'author', 'keyword', 'topic']),
  );

  useEffect(() => {
    if (!simRunning) return;
    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const delta = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      setSimTime((current) => current + delta);
      frameId = window.requestAnimationFrame(step);
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [simRunning]);

  const projectPapers = useMemo(
    () =>
      project
        ? papers.filter((paper) => String(paper.projectId) === String(project._id))
        : papers,
    [project, papers],
  );
  const graph = useMemo(
    () => (projectPapers.length ? makeMap(project || {}, projectPapers) : { nodes: [], edges: [] }),
    [project, projectPapers],
  );
  const visibleNodes = useMemo(
    () => graph.nodes.filter((node) => visibleTypes.has(node.type)),
    [graph.nodes, visibleTypes],
  );
  const visibleIds = useMemo(
    () => new Set(visibleNodes.map((node) => node.id)),
    [visibleNodes],
  );
  const visibleEdges = useMemo(
    () =>
      graph.edges.filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
      ),
    [graph.edges, visibleIds],
  );
  const animatedNodes = useMemo(() => {
    if (simTime === 0) return visibleNodes;
    return visibleNodes.map((node) => {
      const isPaper = node.type === 'paper';
      const angle = isPaper
        ? node.baseAngle + simTime * 0.34
        : node.baseAngle - simTime * 0.18;
      const rx = isPaper
        ? 205 + Math.sin(simTime * 1.3 + node.orbitIndex * 0.9) * 9
        : 325 + Math.cos(simTime * 0.95 + node.orbitIndex * 0.6) * 11;
      const ry = isPaper
        ? 155 + Math.cos(simTime * 1.1 + node.orbitIndex * 0.9) * 7
        : 215 + Math.sin(simTime * 0.85 + node.orbitIndex * 0.6) * 8;
      return {
        ...node,
        x: MAP_CENTER.x + Math.cos(angle) * rx,
        y: MAP_CENTER.y + Math.sin(angle) * ry,
      };
    });
  }, [visibleNodes, simTime]);

  const nodeById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );
  const animatedNodeById = useMemo(
    () => new Map(animatedNodes.map((node) => [node.id, node])),
    [animatedNodes],
  );
  const selectedNode = selectedId ? nodeById.get(selectedId) : undefined;
  const focusId = hoveredId || selectedId;
  const focusNode = focusId ? nodeById.get(focusId) : undefined;
  const queryText = norm(query);
  const matchingIds = useMemo(
    () =>
      new Set(
        visibleNodes
          .filter((node) => queryText && norm(node.label).includes(queryText))
          .map((node) => node.id),
      ),
    [visibleNodes, queryText],
  );
  const connectedEdges = useMemo(
    () =>
      selectedId
        ? graph.edges.filter(
            (edge) => edge.source === selectedId || edge.target === selectedId,
          )
        : [],
    [graph.edges, selectedId],
  );
  const focusConnectedIds = useMemo(() => {
    if (!focusId) return new Set<string>();
    const connected = new Set<string>([focusId]);
    graph.edges.forEach((edge) => {
      if (edge.source === focusId) connected.add(edge.target);
      if (edge.target === focusId) connected.add(edge.source);
    });
    return connected;
  }, [graph.edges, focusId]);

  const degreeById = useMemo(() => {
    const degree = new Map<string, number>();
    graph.edges.forEach((edge) => {
      degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
      degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
    });
    return degree;
  }, [graph.edges]);

  const conceptCount = graph.nodes.filter((node) => node.type !== 'paper').length;
  const toggleType = (type: NodeType) =>
    setVisibleTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  if (projectPapers.length === 0)
    return (
      <section className="panel literature-map-empty">
        <div className="literature-map-empty-icon">
          <Compass size={22} />
        </div>
        <div>
          <h2>
            {project
              ? `No papers in ${project.title} yet`
              : 'No saved papers to map yet'}
          </h2>
          <p>
            Find and save literature{project ? ' to this project' : ' to your library'}.
            The map will connect metadata from your collection.
          </p>
        </div>
        <button className="button primary" onClick={onDiscover}>
          Find papers
        </button>
        {!project && (
          <button className="button secondary" onClick={onCreateProject}>
            Create project
          </button>
        )}
      </section>
    );

  return (
    <section
      className={`literature-map panel ${simRunning ? 'simulating' : ''}`}
      aria-label="Project literature map"
    >
      <div className="literature-map-heading">
        <div>
          <div className="section-kicker">
            <Sparkles size={11} aria-hidden="true" />{' '}
            {project ? 'PROJECT LITERATURE MAP' : 'WORKSPACE LITERATURE MAP'}
          </div>
          <h2>{project?.title || 'My saved literature'}</h2>
          <p>
            Explore links grounded in saved authors, keywords, project topics, and
            repeated terms in paper text.
          </p>
        </div>
        <div className="literature-map-stats">
          <span>
            <strong>{projectPapers.length}</strong> papers
          </span>
          <span>
            <strong>{conceptCount}</strong> concepts
          </span>
          <span>
            <strong>{graph.edges.length}</strong> links
          </span>
        </div>
      </div>

      {conceptCount === 0 && (
        <div className="literature-map-no-links" role="status">
          No author, keyword, or shared text terms are available to connect these
          papers yet. The paper nodes are still shown below.
        </div>
      )}

      <div className="literature-map-controls">
        <label className="literature-map-search">
          <Search size={16} />
          <input
            aria-label="Search map nodes"
            placeholder="Find a paper, author, or keyword"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="literature-map-filters" aria-label="Map node filters">
          {(Object.keys(NODE_LABELS) as NodeType[]).map((type) => (
            <button
              key={type}
              className={`literature-map-filter ${visibleTypes.has(type) ? 'active' : ''}`}
              onClick={() => toggleType(type)}
              aria-pressed={visibleTypes.has(type)}
            >
              <i className={`map-dot map-dot-${type}`} />
              {NODE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      <div className="literature-map-content">
        <div className="literature-map-canvas">
          <svg
            viewBox="0 0 960 560"
            role="img"
            aria-label={`Literature map for ${project?.title || 'your saved literature'}. Select a node to inspect its connections.`}
          >
            <defs>
              <radialGradient id={`${uid}-ambient`} cx="50%" cy="50%" r="54%">
                <stop offset="0%" stopColor="var(--map-glow-core)" stopOpacity="0.22" />
                <stop offset="55%" stopColor="var(--map-glow-core)" stopOpacity="0.06" />
                <stop offset="100%" stopColor="var(--map-glow-core)" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-paper`} cx="35%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#fff3cf" />
                <stop offset="45%" stopColor="var(--map-paper)" />
                <stop offset="100%" stopColor="#8d6a22" />
              </radialGradient>
              <radialGradient id={`${uid}-author`} cx="35%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#dbf4ff" />
                <stop offset="45%" stopColor="var(--map-author)" />
                <stop offset="100%" stopColor="#285f78" />
              </radialGradient>
              <radialGradient id={`${uid}-keyword`} cx="35%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#dffce2" />
                <stop offset="45%" stopColor="var(--map-keyword)" />
                <stop offset="100%" stopColor="#2c6b42" />
              </radialGradient>
              <radialGradient id={`${uid}-topic`} cx="35%" cy="32%" r="70%">
                <stop offset="0%" stopColor="#f6e3ff" />
                <stop offset="45%" stopColor="var(--map-topic)" />
                <stop offset="100%" stopColor="#6f3b85" />
              </radialGradient>
              <filter id={`${uid}-glow`} x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="3.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Atmospheric constellation backdrop & orbital guides */}
            <ellipse
              cx={MAP_CENTER.x}
              cy={MAP_CENTER.y}
              rx="390"
              ry="245"
              fill={`url(#${uid}-ambient)`}
              className="map-backdrop-glow"
            />
            <ellipse
              cx={MAP_CENTER.x}
              cy={MAP_CENTER.y}
              rx="205"
              ry="155"
              className="map-orbit-ring map-orbit-inner"
            />
            <ellipse
              cx={MAP_CENTER.x}
              cy={MAP_CENTER.y}
              rx="325"
              ry="215"
              className="map-orbit-ring map-orbit-outer"
            />
            {/* Curved glowing connections */}
            <g className="map-edges-layer">
              {visibleEdges.map((edge) => {
                const source = animatedNodeById.get(edge.source);
                const target = animatedNodeById.get(edge.target);
                if (!source || !target) return null;
                const active = focusId === source.id || focusId === target.id;
                const dimmed =
                  queryText.length > 0 &&
                  !matchingIds.has(source.id) &&
                  !matchingIds.has(target.id);
                return (
                  <path
                    key={edge.id}
                    d={buildCurvedEdgePath(source, target)}
                    className={`map-edge ${active ? 'selected' : ''} ${simRunning ? 'simulating' : ''}`}
                    opacity={
                      dimmed
                        ? 0.08
                        : active
                          ? 0.92
                          : simRunning
                            ? 0.72
                            : !focusNode
                              ? 0.58
                              : 0.1
                    }
                  />
                );
              })}
            </g>

            {/* Interactive simulation center node (above edges for reliable clicking) */}
            <g
              className={`map-center-core ${simRunning ? 'running' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={simRunning}
              aria-label={
                simRunning
                  ? 'Pause literature map simulation'
                  : 'Run literature map simulation'
              }
              onClick={() => {
                setSimRunning((running) => {
                  const next = !running;
                  if (next) setSelectedId(null);
                  return next;
                });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSimRunning((running) => {
                    const next = !running;
                    if (next) setSelectedId(null);
                    return next;
                  });
                }
              }}
            >
              <circle
                cx={MAP_CENTER.x}
                cy={MAP_CENTER.y}
                r="28"
                fill="transparent"
                className="map-core-hit"
              />
              <circle
                cx={MAP_CENTER.x}
                cy={MAP_CENTER.y}
                r="18"
                className="map-core-pulse-ring"
              />
              <circle
                cx={MAP_CENTER.x}
                cy={MAP_CENTER.y}
                r="18"
                className="map-core-pulse-ring map-core-pulse-ring-delayed"
              />
              <g
                className="map-center-core-body"
                filter={`url(#${uid}-glow)`}
              >
                <circle cx={MAP_CENTER.x} cy={MAP_CENTER.y} r="22" className="map-core-outer-ring" />
                <circle cx={MAP_CENTER.x} cy={MAP_CENTER.y} r="15" className="map-core-halo" />
                <circle cx={MAP_CENTER.x} cy={MAP_CENTER.y} r="7" className="map-core-dot" />
                <circle
                  cx={MAP_CENTER.x - 2.2}
                  cy={MAP_CENTER.y - 2.2}
                  r="2"
                  className="map-core-specular"
                />
              </g>
              <text
                x={MAP_CENTER.x}
                y={MAP_CENTER.y + 34}
                textAnchor="middle"
                className="map-core-label"
              >
                {simRunning ? 'Running' : 'Simulate'}
              </text>
            </g>

            {/* Multi-layered luminous nodes */}
            <g className="map-nodes-layer">
              {animatedNodes.map((node, index) => {
                const degree = degreeById.get(node.id) || 0;
                const selected = selectedId === node.id;
                const hovered = hoveredId === node.id;
                const matched = matchingIds.has(node.id);
                const isConnected = focusConnectedIds.has(node.id);
                const dimmed = queryText.length > 0 && !matched;
                const showLabel =
                  node.type === 'paper' ||
                  selected ||
                  hovered ||
                  matched ||
                  degree > 1 ||
                  queryText.length > 0;
                const labelLimit = node.type === 'paper' ? 26 : 18;
                const shortLabel =
                  node.label.length > labelLimit
                    ? `${node.label.slice(0, labelLimit - 2)}…`
                    : node.label;
                const radius =
                  node.type === 'paper' ? 10 : 6 + Math.min(degree, 5) * 0.9;

                return (
                  <g
                    key={node.id}
                    className={`map-node map-node-${node.type} ${selected ? 'selected' : ''} ${hovered ? 'hovered' : ''} ${matched ? 'matched' : ''} ${simRunning ? 'simulating' : ''}`}
                    style={
                      simRunning
                        ? ({ '--node-sim-delay': `${(index % 12) * 0.18}s` } as React.CSSProperties)
                        : undefined
                    }
                    transform={`translate(${node.x} ${node.y})`}
                    opacity={dimmed ? 0.18 : focusNode && !isConnected ? 0.28 : 1}
                    role="button"
                    tabIndex={0}
                    aria-label={`${NODE_LABELS[node.type].replace(/s$/, '')}: ${node.label}`}
                    aria-pressed={selected}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() =>
                      setHoveredId((current) => (current === node.id ? null : current))
                    }
                    onClick={() => setSelectedId(selected ? null : node.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedId(selected ? null : node.id);
                      }
                    }}
                  >
                    <g
                      className="map-node-body"
                      filter={
                        selected || hovered || matched || simRunning
                          ? `url(#${uid}-glow)`
                          : undefined
                      }
                    >
                      <circle r={radius + 9} className="map-node-halo" />
                      {(node.type === 'paper' || selected || hovered || simRunning) && (
                        <circle r={radius + 4.5} className="map-node-orbit" />
                      )}
                      <circle
                        r={radius}
                        className="map-node-core"
                        fill={`url(#${uid}-${node.type})`}
                      />
                      <circle
                        cx={-radius * 0.32}
                        cy={-radius * 0.32}
                        r={Math.max(1.5, radius * 0.22)}
                        className="map-node-specular"
                      />
                    </g>
                    {showLabel && (
                      <text y={radius + 15} textAnchor="middle">
                        {shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
          {visibleNodes.length === 0 && (
            <div className="literature-map-no-visible-nodes">
              Turn on a node type to show the map.
            </div>
          )}
          <div className="literature-map-help">
            Click center node to {simRunning ? 'pause' : 'run'} simulation · Hover to preview · Click a node to inspect
          </div>
        </div>

        <aside className="literature-map-details">
          {!selectedNode ? (
            <div className="literature-map-detail-empty">
              <Search size={18} />
              <strong>{simRunning ? 'Simulation running' : 'Select a node'}</strong>
              <span>
                {simRunning
                  ? `Animating ${visibleNodes.length} nodes and ${visibleEdges.length} connections. Click any node to inspect it, or click the center node to pause.`
                  : 'Click the center node to run the live constellation simulation, or select any paper, author, or concept.'}
              </span>
              <button
                type="button"
                className="button secondary literature-map-sim-btn"
                onClick={() => {
                  setSimRunning((running) => {
                    const next = !running;
                    if (next) setSelectedId(null);
                    return next;
                  });
                }}
              >
                {simRunning ? 'Pause simulation' : 'Run simulation'}
              </button>
            </div>
          ) : (
            <>
              <span className={`literature-map-type map-type-${selectedNode.type}`}>
                {NODE_LABELS[selectedNode.type].replace(/s$/, '')}
              </span>
              <h3>{selectedNode.label}</h3>
              {selectedNode.paper ? (
                <>
                  <p className="literature-map-meta">
                    {selectedNode.paper.authors?.join(', ') || 'Authors unavailable'}
                    {selectedNode.paper.publicationYear
                      ? ` · ${selectedNode.paper.publicationYear}`
                      : ''}
                    {selectedNode.paper.venue ? ` · ${selectedNode.paper.venue}` : ''}
                  </p>
                  {selectedNode.paper.abstract && (
                    <p className="literature-map-abstract">
                      {selectedNode.paper.abstract}
                    </p>
                  )}
                  {(selectedNode.paper.publicationUrl || selectedNode.paper.doi) && (
                    <a
                      className="literature-map-source"
                      href={
                        selectedNode.paper.publicationUrl ||
                        `https://doi.org/${selectedNode.paper.doi}`
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open publication ↗
                    </a>
                  )}
                </>
              ) : (
                <p className="literature-map-meta">{selectedNode.description}</p>
              )}
              <div className="literature-map-connections">
                <strong>
                  Connections <span>{connectedEdges.length}</span>
                </strong>
                {connectedEdges.length ? (
                  connectedEdges.map((edge) => {
                    const otherId =
                      edge.source === selectedNode.id ? edge.target : edge.source;
                    const other = nodeById.get(otherId);
                    return other ? (
                      <button key={edge.id} onClick={() => setSelectedId(other.id)}>
                        <span className={`map-dot map-dot-${other.type}`} />
                        <span>{other.label}</span>
                        <small>{edge.label}</small>
                      </button>
                    ) : null;
                  })
                ) : (
                  <p>No connected records in this project.</p>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      <p className="literature-map-note">
        {visibleNodes.length} nodes and {visibleEdges.length} links shown. Links
        reflect saved metadata or terms repeated in titles, abstracts, or extracted
        text; semantic relationships are not invented.
      </p>
    </section>
  );
}
