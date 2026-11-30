import { useState } from 'react';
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

const volumeData = [
  { year: '2019', publications: 140, openAccess: 78 },
  { year: '2020', publications: 210, openAccess: 128 },
  { year: '2021', publications: 310, openAccess: 205 },
  { year: '2022', publications: 445, openAccess: 312 },
  { year: '2023', publications: 620, openAccess: 455 },
  { year: '2024', publications: 810, openAccess: 615 },
];

const methodEvolutionData = [
  { year: '2020', RuleBased: 42, FineTunedLM: 51, MultimodalRAG: 7 },
  { year: '2021', RuleBased: 28, FineTunedLM: 61, MultimodalRAG: 11 },
  { year: '2022', RuleBased: 16, FineTunedLM: 62, MultimodalRAG: 22 },
  { year: '2023', RuleBased: 9, FineTunedLM: 48, MultimodalRAG: 43 },
  { year: '2024', RuleBased: 5, FineTunedLM: 34, MultimodalRAG: 61 },
];

const datasetUsageData = [
  { dataset: 'OpenAlex', studies: 68 },
  { dataset: 'PubMed', studies: 54 },
  { dataset: 'arXiv', studies: 49 },
  { dataset: 'Semantic Scholar', studies: 44 },
  { dataset: 'Crossref', studies: 39 },
];

export default function ResearchTrends() {
  const [view, setView] = useState<TrendView>('volume');

  return (
    <section className="rl-section rl-section-alt">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            RESEARCH TRENDS INTELLIGENCE
          </div>
          <h2 className="rl-h2">Understand How Research Evolves.</h2>
          <p className="rl-lead">
            Explore the development of research topics, methodologies, technologies, and scientific interests across
            academic publications.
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
                Publication Trends Over Time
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
            <span className="rl-visual-badge">ILLUSTRATIVE SAMPLE DATA · MARKETING PREVIEW</span>
          </div>

          <div style={{ width: '100%', height: 320 }}>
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
          </div>
        </div>
      </div>
    </section>
  );
}
