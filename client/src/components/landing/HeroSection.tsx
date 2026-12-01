import { ArrowRight, BarChart2, GitBranch, Layers, Lightbulb, Sparkles } from 'lucide-react';

interface HeroSectionProps {
  onStartResearching: () => void;
}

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

          <div className="rl-bento-grid">
            {/* Bento Cell 1: Paper Analysis Brief */}
            <div className="rl-mini-card rl-bento-wide">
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

            {/* Bento Cell 2: Citation Lineage Circuit Hub (Video-inspired style) */}
            <div className="rl-mini-card rl-bento-wide rl-lineage-bento">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="rl-mini-label">
                  <GitBranch size={11} style={{ display: 'inline', marginRight: 5 }} />
                  CITATION LINEAGE · EVIDENCE CIRCUIT
                </span>
                <span style={{ fontFamily: 'var(--rl-font-mono)', fontSize: 10, color: '#35C6BD' }}>
                  LIVE GRAPH TOPOLOGY
                </span>
              </div>

              <div className="rl-circuit-stage" aria-label="Animated citation lineage bento hub">
                <svg
                  className="rl-circuit-svg"
                  viewBox="0 0 460 156"
                  fill="none"
                  preserveAspectRatio="xMidYMid meet"
                  aria-hidden="true"
                >
                  {/* Base PCB/Circuit Traces */}
                  <path d="M 105 32 L 154 32 Q 166 32 166 44 L 166 64 Q 166 74 176 74 L 198 74" className="rl-trace-base" />
                  <path d="M 105 124 L 154 124 Q 166 124 166 112 L 166 92 Q 166 82 176 82 L 198 82" className="rl-trace-base" />
                  <path d="M 140 78 L 198 78" className="rl-trace-base" />

                  <path d="M 262 74 L 284 74 Q 294 74 294 64 L 294 42 Q 294 30 306 30 L 352 30" className="rl-trace-base" />
                  <path d="M 262 78 L 352 78" className="rl-trace-base" />
                  <path d="M 262 82 L 284 82 Q 294 82 294 92 L 294 114 Q 294 126 306 126 L 352 126" className="rl-trace-base" />

                  {/* Animated Glowing Signal Pulses */}
                  <path d="M 105 32 L 154 32 Q 166 32 166 44 L 166 64 Q 166 74 176 74 L 198 74" className="rl-trace-pulse rl-pulse-1" />
                  <path d="M 105 124 L 154 124 Q 166 124 166 112 L 166 92 Q 166 82 176 82 L 198 82" className="rl-trace-pulse rl-pulse-2" />
                  <path d="M 140 78 L 198 78" className="rl-trace-pulse rl-pulse-3" />

                  <path d="M 262 74 L 284 74 Q 294 74 294 64 L 294 42 Q 294 30 306 30 L 352 30" className="rl-trace-pulse rl-pulse-2" />
                  <path d="M 262 78 L 352 78" className="rl-trace-pulse rl-pulse-1" />
                  <path d="M 262 82 L 284 82 Q 294 82 294 92 L 294 114 Q 294 126 306 126 L 352 126" className="rl-trace-pulse rl-pulse-3" />

                  <circle cx="140" cy="78" r="3" fill="#0D1424" stroke="#52627A" strokeWidth="1.5" />
                </svg>

                {/* Left Pills */}
                <div className="rl-circuit-col rl-col-left">
                  <span className="rl-circuit-pill rl-pill-amber">References</span>
                  <span className="rl-circuit-pill rl-pill-rose">Baselines</span>
                </div>

                {/* Central Glowing Hub */}
                <div className="rl-circuit-hub">
                  <BarChart2 size={24} color="#052e16" strokeWidth={2.4} />
                </div>

                {/* Right Pills */}
                <div className="rl-circuit-col rl-col-right">
                  <span className="rl-circuit-pill rl-pill-orange">Citing Works</span>
                  <span className="rl-circuit-pill rl-pill-emerald">Clusters</span>
                  <span className="rl-circuit-pill rl-pill-indigo">Lineage</span>
                </div>
              </div>
            </div>

            {/* Bento Cell 3: Multi-Dimension Matrix (replaces Research Velocity) */}
            <div className="rl-mini-card">
              <span className="rl-mini-label">
                <Layers size={11} style={{ display: 'inline', marginRight: 5 }} />
                SYNTHESIS MATRIX
              </span>
              <div className="rl-bento-metrics">
                <div>
                  <strong>6</strong>
                  <span>Modules</span>
                </div>
                <div>
                  <strong>100%</strong>
                  <span>Source-Linked</span>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--rl-text-muted)' }}>
                Methods, datasets &amp; figures mapped to citations.
              </p>
            </div>

            {/* Bento Cell 4: Candidate Gap Indicator */}
            <div className="rl-mini-card">
              <span className="rl-mini-label">
                <Lightbulb size={11} style={{ display: 'inline', marginRight: 5 }} />
                GAP SIGNAL
              </span>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--rl-text-muted)', lineHeight: 1.45 }}>
                Limited cross-lingual clinical validation flagged for researcher review.
              </p>
              <div>
                <span className="rl-chip">Candidate</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
