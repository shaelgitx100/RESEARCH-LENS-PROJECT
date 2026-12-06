import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type ShowcaseTab = 'analysis' | 'comparison' | 'gaps' | 'citations' | 'analytics';

const tabs: Array<{ id: ShowcaseTab; label: string }> = [
  { id: 'analysis', label: 'Paper Analysis' },
  { id: 'comparison', label: 'Literature Comparison' },
  { id: 'gaps', label: 'Research Gap Discovery' },
  { id: 'citations', label: 'Citation Network' },
  { id: 'analytics', label: 'Research Analytics' },
];

const analyticsSample = [
  { topic: 'NLP', papers: 24 },
  { topic: 'Vision', papers: 18 },
  { topic: 'Graphs', papers: 15 },
  { topic: 'Eval', papers: 12 },
];

export default function ProductShowcase() {
  const [active, setActive] = useState<ShowcaseTab>('analysis');
  const reducedMotion = useReducedMotion();

  return (
    <section id="showcase" className="rl-section rl-section-alt">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            INTERACTIVE PRODUCT SHOWCASE
          </div>
          <h2 className="rl-h2">Explore the ResearchLens Experience.</h2>
        </div>

        <div className="rl-tabs" role="tablist" aria-label="ResearchLens workspace previews">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active === tab.id}
              className={`rl-tab-btn${active === tab.id ? ' is-active' : ''}`}
              onClick={() => setActive(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="rl-showcase-frame">
          <div className="rl-visual-topbar" style={{ margin: '-24px -24px 20px', borderRadius: '14px 14px 0 0' }}>
            <span>WORKSPACE PREVIEW · {tabs.find((t) => t.id === active)?.label.toUpperCase()}</span>
            <span className="rl-visual-badge">INTERACTIVE INTERFACE PREVIEW</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={active}
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {active === 'analysis' && (
                <div className="rl-grid-2">
                  <div className="rl-mini-card">
                    <span className="rl-mini-label">STRUCTURED EXTRACTION</span>
                    <h3 className="rl-h3">Objective, Methodology &amp; Findings</h3>
                    <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                      Every uploaded PDF or saved paper is parsed into objective, study design, datasets, experimental
                      findings, limitations, and exact source quotations.
                    </p>
                    <div className="rl-chip-list">
                      <span className="rl-chip">Source Evidence Quotes</span>
                      <span className="rl-chip">Confidence Indicator</span>
                    </div>
                  </div>
                  <div className="rl-mini-card">
                    <span className="rl-mini-label">VISUAL INTELLIGENCE</span>
                    <h3 className="rl-h3">Figures, Charts &amp; Table Extraction</h3>
                    <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                      Detects embedded charts, diagrams, and tables directly from PDFs, preserving original figures alongside
                      structured interpretations and page references.
                    </p>
                    <div className="rl-chip-list">
                      <span className="rl-chip">Original Figure Preserved</span>
                      <span className="rl-chip">Page Traceability</span>
                    </div>
                  </div>
                </div>
              )}

              {active === 'comparison' && (
                <div className="rl-matrix-scroll">
                  <table className="rl-matrix-table">
                    <thead>
                      <tr>
                        <th>Dimension</th>
                        <th>Paper 01 (Preview)</th>
                        <th>Paper 02 (Preview)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Methodology</td>
                        <td>Cross-Encoder Reranking</td>
                        <td>Bi-Encoder + Citation Graph</td>
                      </tr>
                      <tr>
                        <td>Evaluation Metric</td>
                        <td>nDCG@10: 0.71</td>
                        <td>nDCG@10: 0.68</td>
                      </tr>
                      <tr>
                        <td>Stated Limitation</td>
                        <td>Higher inference latency</td>
                        <td>Lower recall on new preprints</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {active === 'gaps' && (
                <div className="rl-grid-2">
                  <div className="rl-mini-card">
                    <span className="rl-mini-label">METHODOLOGICAL GAP (CANDIDATE)</span>
                    <h3 className="rl-h3">Cross-Domain Calibration</h3>
                    <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                      Reviewed papers evaluate accuracy on curated benchmarks without measuring calibration drift on noisy
                      real-world abstracts.
                    </p>
                  </div>
                  <div className="rl-mini-card">
                    <span className="rl-mini-label">DATASET GAP (CANDIDATE)</span>
                    <h3 className="rl-h3">Underrepresented Languages</h3>
                    <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                      Candidate opportunity flagged from paper limitations — requires independent literature verification by
                      the researcher.
                    </p>
                  </div>
                </div>
              )}

              {active === 'citations' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <p className="rl-lead" style={{ fontSize: '0.92rem' }}>
                    Interactive citation graphs map references and citing works whenever provider citation metadata is
                    available.
                  </p>
                  <svg viewBox="0 0 640 180" width="100%" height="180" aria-label="Illustrative citation network preview">
                    <motion.line
                      x1="120" y1="90" x2="290" y2="45" stroke="#668BFF" strokeOpacity="0.45" strokeWidth="1.6"
                      initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <motion.line
                      x1="120" y1="90" x2="290" y2="135" stroke="#35C6BD" strokeOpacity="0.45" strokeWidth="1.6"
                      initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: 0.6, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <motion.line
                      x1="290" y1="45" x2="480" y2="90" stroke="#A9B8FF" strokeOpacity="0.45" strokeWidth="1.6"
                      initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <motion.line
                      x1="290" y1="135" x2="480" y2="90" stroke="#668BFF" strokeOpacity="0.45" strokeWidth="1.6"
                      initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: 0.6, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <circle cx="120" cy="90" r="14" fill="#668BFF" />
                    <circle cx="290" cy="45" r="18" fill="#35C6BD" />
                    <circle cx="290" cy="135" r="12" fill="#A9B8FF" />
                    <circle cx="480" cy="90" r="15" fill="#668BFF" />
                  </svg>
                </div>
              )}

              {active === 'analytics' && (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsSample} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,180,220,0.14)" />
                      <XAxis dataKey="topic" tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                      <Tooltip contentStyle={{ background: '#0D1424', border: '1px solid rgba(160,180,220,0.28)' }} />
                      <Bar dataKey="papers" name="Illustrative Collection Count" fill="#35C6BD" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
