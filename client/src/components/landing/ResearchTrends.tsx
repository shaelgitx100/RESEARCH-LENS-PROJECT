import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type TrendView = 'volume' | 'methods' | 'datasets';

const datasetUsageData = [
  { dataset: 'OpenAlex', studies: 68 },
  { dataset: 'PubMed', studies: 54 },
  { dataset: 'arXiv', studies: 49 },
  { dataset: 'Semantic Scholar', studies: 44 },
  { dataset: 'Crossref', studies: 39 },
];

export default function ResearchTrends() {
  const [view, setView] = useState<TrendView>('volume');
  const reducedMotion = useReducedMotion();
  const currentYear = Math.max(2026, new Date().getFullYear());

  // Automatically rolls forward each calendar year so the trend horizon stays current over time.
  const volumeData = useMemo(() => {
    const offsets = [
      { d: -5, publications: 145, openAccess: 82 },
      { d: -4, publications: 220, openAccess: 135 },
      { d: -3, publications: 325, openAccess: 215 },
      { d: -2, publications: 470, openAccess: 332 },
      { d: -1, publications: 655, openAccess: 485 },
      { d: 0, publications: 860, openAccess: 660 },
    ];
    return offsets.map((row) => ({
      year: String(currentYear + row.d),
      publications: row.publications,
      openAccess: row.openAccess,
    }));
  }, [currentYear]);

  const methodEvolutionData = useMemo(() => {
    const offsets = [
      { d: -4, RuleBased: 38, FineTunedLM: 54, MultimodalRAG: 8 },
      { d: -3, RuleBased: 24, FineTunedLM: 60, MultimodalRAG: 16 },
      { d: -2, RuleBased: 14, FineTunedLM: 56, MultimodalRAG: 30 },
      { d: -1, RuleBased: 8, FineTunedLM: 41, MultimodalRAG: 51 },
      { d: 0, RuleBased: 4, FineTunedLM: 29, MultimodalRAG: 67 },
    ];
    return offsets.map((row) => ({
      year: String(currentYear + row.d),
      RuleBased: row.RuleBased,
      FineTunedLM: row.FineTunedLM,
      MultimodalRAG: row.MultimodalRAG,
    }));
  }, [currentYear]);

  return (
    <section className="rl-section rl-section-alt">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            RESEARCH TRENDS INTELLIGENCE · {currentYear}
          </div>
          <h2 className="rl-h2">Understand How Research Evolves.</h2>
          <p className="rl-lead">
            Explore the development of research topics, methodologies, technologies, and scientific interests across
            academic publications through {currentYear} and beyond.
          </p>
        </div>

        <div className="rl-showcase-frame">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div className="rl-tabs" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`rl-tab-btn${view === 'volume' ? ' is-active' : ''}`}
                onClick={() => setView('volume')}
              >
                Publication Trends ({currentYear - 5}–{currentYear})
              </button>
              <button
                type="button"
                className={`rl-tab-btn${view === 'methods' ? ' is-active' : ''}`}
                onClick={() => setView('methods')}
              >
                Methodological Evolution
              </button>
              <button
                type="button"
                className={`rl-tab-btn${view === 'datasets' ? ' is-active' : ''}`}
                onClick={() => setView('datasets')}
              >
                Dataset &amp; Source Activity
              </button>
            </div>
            <span className="rl-visual-badge">
              ILLUSTRATIVE SAMPLE DATA · AUTO-UPDATED TO {currentYear}
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              style={{ width: '100%', height: 320 }}
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {view === 'volume' && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={volumeData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,180,220,0.14)" />
                    <XAxis dataKey="year" tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: '#0D1424', border: '1px solid rgba(160,180,220,0.28)' }} />
                    <Legend />
                    <Area type="monotone" dataKey="publications" name="Total Publications" stroke="#668BFF" fill="rgba(102,139,255,0.22)" strokeWidth={2} />
                    <Area type="monotone" dataKey="openAccess" name="Open Access" stroke="#35C6BD" fill="rgba(53,198,189,0.18)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              )}

              {view === 'methods' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={methodEvolutionData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,180,220,0.14)" />
                    <XAxis dataKey="year" tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: '#0D1424', border: '1px solid rgba(160,180,220,0.28)' }} />
                    <Legend />
                    <Bar dataKey="RuleBased" name="Rule-Based" fill="#657086" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="FineTunedLM" name="Fine-Tuned LMs" fill="#668BFF" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="MultimodalRAG" name="Multimodal + RAG" fill="#35C6BD" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}

              {view === 'datasets' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={datasetUsageData} layout="vertical" margin={{ top: 10, right: 24, left: 24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,180,220,0.14)" />
                    <XAxis type="number" tick={{ fill: '#9AA8BC', fontSize: 12 }} />
                    <YAxis type="category" dataKey="dataset" tick={{ fill: '#F3F5FA', fontSize: 12 }} width={120} />
                    <Tooltip contentStyle={{ background: '#0D1424', border: '1px solid rgba(160,180,220,0.28)' }} />
                    <Bar dataKey="studies" name="Sample Study Mentions" fill="#668BFF" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
