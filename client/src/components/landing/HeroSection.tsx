import { ArrowRight, GitBranch, Lightbulb, Sparkles } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';

interface HeroSectionProps {
  onStartResearching: () => void;
}

const heroTrendPreview = [
  { year: '2020', count: 18 },
  { year: '2021', count: 29 },
  { year: '2022', count: 44 },
  { year: '2023', count: 63 },
  { year: '2024', count: 84 },
];

export default function HeroSection({ onStartResearching }: HeroSectionProps) {
  return (
    <section id="top" className="rl-hero">
      <div className="rl-container rl-hero-grid">
        <div className="rl-hero-copy">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            AI-POWERED ACADEMIC RESEARCH INTELLIGENCE
          </div>

          <h1 className="rl-h1">
            See Beyond the Literature.
            <br />
            Discover What Research Hasn&apos;t Answered.
          </h1>

          <p className="rl-lead">
            Transform scholarly publications into structured research intelligence. Analyze papers, compare
            methodologies, uncover research gaps, and explore the connections shaping academic discovery.
          </p>

          <div className="rl-hero-ctas">
            <button type="button" className="rl-btn rl-btn-primary" onClick={onStartResearching}>
              Start Researching <ArrowRight size={16} />
            </button>
            <a href="#platform" className="rl-btn rl-btn-secondary">
              Explore the Platform
            </a>
          </div>

          <div className="rl-credibility">One workspace. Multiple dimensions of academic research.</div>
        </div>

        <div className="rl-hero-visual" aria-label="ResearchLens workspace interface preview">
          <div className="rl-visual-topbar">
            <span>RESEARCHLENS · WORKSPACE INTELLIGENCE</span>
            <span className="rl-visual-badge">ILLUSTRATIVE PREVIEW</span>
          </div>

          <div className="rl-hero-panels">
            <div className="rl-mini-card is-wide">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="rl-mini-label">
                  <Sparkles size={11} style={{ display: 'inline', marginRight: 5 }} />
                  PAPER ANALYSIS BRIEF
                </span>
                <span style={{ fontFamily: 'var(--rl-font-mono)', fontSize: 10, color: 'var(--rl-text-muted)' }}>
                  TRACEABLE EVIDENCE
                </span>
              </div>
              <strong style={{ fontSize: '0.94rem' }}>
                Domain-Adaptive Retrieval for Clinical Literature Synthesis
              </strong>
              <div className="rl-chip-list">
                <span className="rl-chip">Method: Hybrid Dense-Sparse</span>
                <span className="rl-chip">Dataset: PubMedQA / BioASQ</span>
                <span className="rl-chip">Figures: 4 Extracted</span>
              </div>
            </div>

            <div className="rl-mini-card">
              <span className="rl-mini-label">
                <GitBranch size={11} style={{ display: 'inline', marginRight: 5 }} />
                CITATION LINEAGE
              </span>
              <svg viewBox="0 0 210 92" width="100%" height="92" aria-label="Illustrative citation network preview">
                <line x1="34" y1="46" x2="105" y2="26" stroke="#668BFF" strokeOpacity="0.45" strokeWidth="1.4" />
                <line x1="34" y1="46" x2="105" y2="68" stroke="#35C6BD" strokeOpacity="0.45" strokeWidth="1.4" />
                <line x1="105" y1="26" x2="176" y2="46" stroke="#A9B8FF" strokeOpacity="0.45" strokeWidth="1.4" />
                <line x1="105" y1="68" x2="176" y2="46" stroke="#668BFF" strokeOpacity="0.45" strokeWidth="1.4" />
                <circle cx="34" cy="46" r="7" fill="#668BFF" className="rl-node-pulse" />
                <circle cx="105" cy="26" r="9" fill="#35C6BD" />
                <circle cx="105" cy="68" r="6" fill="#A9B8FF" />
                <circle cx="176" cy="46" r="8" fill="#668BFF" className="rl-node-pulse" />
              </svg>
            </div>

            <div className="rl-mini-card">
              <span className="rl-mini-label">RESEARCH VELOCITY (SAMPLE)</span>
              <div style={{ width: '100%', height: 92 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={heroTrendPreview} margin={{ top: 6, right: 4, left: -26, bottom: 0 }}>
                    <XAxis dataKey="year" tick={{ fill: '#9AA8BC', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#9AA8BC', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Area type="monotone" dataKey="count" stroke="#35C6BD" fill="rgba(53,198,189,0.22)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rl-mini-card is-wide" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <span className="rl-mini-label">
                  <Lightbulb size={11} style={{ display: 'inline', marginRight: 5 }} />
                  CANDIDATE GAP INDICATOR
                </span>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--rl-text-muted)' }}>
                  Limited cross-lingual validation across non-English clinical cohorts (requires researcher verification).
                </p>
              </div>
              <span className="rl-chip">Candidate</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
