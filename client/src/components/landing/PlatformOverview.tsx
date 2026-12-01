import { useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const modules = [
  {
    id: '01',
    title: 'Academic Paper Discovery',
    summary:
      'Discover relevant scholarly publications using research keywords, titles, topics, and available academic metadata.',
    items: [
      'Research keyword search',
      'Publication discovery',
      'Academic metadata retrieval',
      'Paper organization',
      'Publication details and identifiers',
      'Research collection management',
    ],
  },
  {
    id: '02',
    title: 'AI-Powered Paper Analysis Engine',
    summary:
      'Transform lengthy academic papers into structured research insights, including Visual Intelligence for figures, charts, and tables.',
    items: [
      'Research objectives & questions',
      'Methodology & dataset extraction',
      'Algorithm & model identification',
      'Experimental findings & contributions',
      'Limitations & future directions',
      'Figure, chart, table & diagram interpretation',
    ],
  },
  {
    id: '03',
    title: 'Literature Comparison Matrix',
    summary: 'Compare multiple academic publications systematically across methods, datasets, and reported results.',
    items: [
      'Research objectives & methodologies',
      'Datasets, algorithms & models',
      'Evaluation metrics & findings',
      'Contributions & limitations',
    ],
  },
  {
    id: '04',
    title: 'Research Gap Discovery',
    summary:
      'Explore potential unexplored areas by examining findings, limitations, and differences across publications. AI-generated gaps are suggestions requiring researcher validation.',
    items: [
      'Methodological & theoretical gaps',
      'Dataset & application gaps',
      'Evaluation & contextual gaps',
      'Supporting publication evidence & reasoning',
    ],
  },
  {
    id: '05',
    title: 'Citation Network Visualization',
    summary:
      'Explore relationships between academic publications through interactive research networks when corresponding citation metadata is available.',
    items: [
      'Citation connections & lineage',
      'Connected research clusters',
      'Influential publication exploration',
      'Interactive network inspection',
    ],
  },
  {
    id: '06',
    title: 'Research Analytics',
    summary: 'Transform academic literature into understandable visual insights and structured collection statistics.',
    items: [
      'Publication & topic distribution',
      'Methodology & dataset comparisons',
      'Research trend visualization',
      'Interactive analytical charts',
    ],
  },
];

const matrixSample = [
  {
    study: 'Study A (Illustrative, 2023)',
    method: 'Transformer + Contrastive Loss',
    dataset: 'SciCite (11k)',
    metric: 'Macro-F1: 86.4%',
    limitation: 'Single-language abstracts only',
  },
  {
    study: 'Study B (Illustrative, 2024)',
    method: 'Graph Attention + BM25',
    dataset: 'OpenAlex Subset',
    metric: 'MRR@10: 0.78',
    limitation: 'Requires dense citation links',
  },
  {
    study: 'Study C (Illustrative, 2024)',
    method: 'Multimodal PDF Parser',
    dataset: 'DocFigure + Tables',
    metric: 'Table Acc: 91.2%',
    limitation: 'Sensitive to low-DPI scans',
  },
];

export default function PlatformOverview() {
  const [activeIndex, setActiveIndex] = useState(1);

  const prev = () => setActiveIndex((i) => (i - 1 + modules.length) % modules.length);
  const next = () => setActiveIndex((i) => (i + 1) % modules.length);

  return (
    <section id="platform" className="rl-section">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            PLATFORM OVERVIEW
          </div>
          <h2 className="rl-h2">One Platform. An Entire Research Intelligence Workflow.</h2>
          <p className="rl-lead">
            Six connected modules designed to answer what has been researched, how it was conducted, what was found,
            and what remains open for investigation. Click any fanned card to bring it forward and reveal its
            capabilities.
          </p>
        </div>

        <div
          className="rl-fan-stage"
          role="region"
          aria-label="ResearchLens six-module fan carousel"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') prev();
            if (e.key === 'ArrowRight') next();
          }}
        >
          <div className="rl-fan-deck">
            {modules.map((mod, idx) => {
              let offset = idx - activeIndex;
              if (offset > modules.length / 2) offset -= modules.length;
              if (offset < -modules.length / 2) offset += modules.length;

              const absOffset = Math.abs(offset);
              const isActive = offset === 0;
              const style = {
                '--fan-offset': offset,
                '--fan-abs': absOffset,
                zIndex: 20 - absOffset,
              } as CSSProperties;

              return (
                <button
                  key={mod.id}
                  type="button"
                  className={`rl-fan-card${isActive ? ' is-active' : ''}`}
                  style={style}
                  aria-pressed={isActive}
                  onClick={() => setActiveIndex(idx)}
                >
                  <div className="rl-fan-card-head">
                    <span className="rl-num">MODULE {mod.id}</span>
                    {!isActive && <span className="rl-fan-tap">Click to reveal</span>}
                  </div>
                  <h3 className="rl-h3">{mod.title}</h3>
                  <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                    {mod.summary}
                  </p>
                  <div className={`rl-fan-reveal${isActive ? ' is-open' : ''}`}>
                    <ul>
                      {mod.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rl-fan-controls">
            <button type="button" className="rl-btn rl-btn-secondary" onClick={prev} aria-label="Previous module">
              <ChevronLeft size={16} /> Prev
            </button>

            <div className="rl-fan-dots" role="tablist" aria-label="Select module">
              {modules.map((mod, idx) => (
                <button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIndex}
                  className={`rl-fan-dot${idx === activeIndex ? ' is-active' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                >
                  {mod.id}
                </button>
              ))}
            </div>

            <button type="button" className="rl-btn rl-btn-secondary" onClick={next} aria-label="Next module">
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="rl-matrix-wrap">
          <div className="rl-visual-topbar">
            <span>LITERATURE COMPARISON MATRIX · SAMPLE STRUCTURE</span>
            <span className="rl-visual-badge">ILLUSTRATIVE SAMPLE DATA</span>
          </div>
          <div className="rl-matrix-scroll">
            <table className="rl-matrix-table">
              <thead>
                <tr>
                  <th>Publication</th>
                  <th>Methodology / Model</th>
                  <th>Dataset</th>
                  <th>Reported Metric</th>
                  <th>Key Limitation</th>
                </tr>
              </thead>
              <tbody>
                {matrixSample.map((row) => (
                  <tr key={row.study}>
                    <td>
                      <strong>{row.study}</strong>
                    </td>
                    <td>{row.method}</td>
                    <td>{row.dataset}</td>
                    <td style={{ fontFamily: 'var(--rl-font-mono)', color: 'var(--rl-accent-2)' }}>{row.metric}</td>
                    <td style={{ color: 'var(--rl-text-muted)' }}>{row.limitation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
