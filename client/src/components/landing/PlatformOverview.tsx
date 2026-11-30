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
            and what remains open for investigation.
          </p>
        </div>

        <div className="rl-grid-3">
          {modules.map((mod) => (
            <article className="rl-card" key={mod.id}>
              <span className="rl-num">MODULE {mod.id}</span>
              <h3 className="rl-h3">{mod.title}</h3>
              <p className="rl-lead" style={{ fontSize: '0.92rem' }}>
                {mod.summary}
              </p>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--rl-text-muted)', fontSize: '0.86rem' }}>
                {mod.items.map((item) => (
                  <li key={item} style={{ marginBottom: 4 }}>
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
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
