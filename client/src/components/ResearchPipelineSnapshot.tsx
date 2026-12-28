import {
  ArrowRight,
  BarChart3,
  FileSearch,
  FileText,
  Library,
  Lightbulb,
} from 'lucide-react';
import AnimatedCount from './AnimatedCount';
import './research-pipeline.css';

interface PipelineProps {
  savedCount: number;
  analyzedCount: number;
  gapsCount: number;
  projectsCount: number;
  questionsCount: number;
  onNavigate: (page: string) => void;
}

export default function ResearchPipelineSnapshot({
  savedCount,
  analyzedCount,
  gapsCount,
  projectsCount,
  questionsCount,
  onNavigate,
}: PipelineProps) {
  const stages = [
    {
      id: 'saved',
      label: 'Saved Papers',
      sub: 'Library collected',
      value: savedCount,
      page: 'Literature library',
      Icon: Library,
      accent: '#22d3ee',
    },
    {
      id: 'analyzed',
      label: 'AI Analyzed',
      sub: 'Structured insights',
      value: analyzedCount,
      page: 'Paper analysis',
      Icon: FileSearch,
      accent: '#60a5fa',
    },
    {
      id: 'gaps',
      label: 'Gaps Found',
      sub: 'Open opportunities',
      value: gapsCount,
      page: 'Research gaps',
      Icon: Lightbulb,
      accent: '#fbbf24',
    },
    {
      id: 'notebook',
      label: 'Notebook Active',
      sub: 'Drafting projects',
      value: projectsCount,
      page: 'Research notebook',
      Icon: FileText,
      accent: '#a78bfa',
    },
    {
      id: 'mastery',
      label: 'Quiz & Questions',
      sub: 'Recall & progress',
      value: questionsCount,
      page: 'Learning Progress',
      Icon: BarChart3,
      accent: '#34d399',
    },
  ];

  const activeStages = stages.filter((s) => s.value > 0).length;
  const pct = Math.round((activeStages / stages.length) * 100);

  return (
    <section className="rp-shell" aria-label="Research pipeline snapshot">
      <div className="rp-head">
        <div>
          <div className="rp-kicker">
            <span className="rp-live-dot" aria-hidden="true" />
            LIVE WORKFLOW PIPELINE
          </div>
          <h3>Research Pipeline Snapshot</h3>
        </div>
        <div className="rp-score-pill">
          <span>{activeStages}/{stages.length} stages active</span>
          <strong>{pct}%</strong>
        </div>
      </div>

      <div className="rp-track-wrap">
        {/* Continuous animated flow beam behind nodes on desktop */}
        <div className="rp-flow-rail" aria-hidden="true">
          <span className="rp-flow-beam" />
        </div>

        <div className="rp-stages">
          {stages.map((stage, idx) => {
            const isActive = stage.value > 0;
            const Icon = stage.Icon;
            return (
              <button
                key={stage.id}
                type="button"
                className={`rp-node${isActive ? ' is-active' : ''}`}
                style={{
                  '--rp-accent': stage.accent,
                  '--rp-i': idx,
                } as React.CSSProperties}
                onClick={() => onNavigate(stage.page)}
              >
                <div className="rp-node-top">
                  <span className="rp-icon-ring">
                    {isActive && <span className="rp-pulse-ring" aria-hidden="true" />}
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="rp-step-num">0{idx + 1}</span>
                </div>

                <div className="rp-node-value">
                  <AnimatedCount value={stage.value} />
                </div>

                <div className="rp-node-copy">
                  <strong>{stage.label}</strong>
                  <small>{stage.sub}</small>
                </div>

                <span className="rp-node-action">
                  Open <ArrowRight size={11} aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rp-progress-row">
        <div className="rp-progress-track">
          <div className="rp-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <small>Click any stage to jump straight into that workspace</small>
      </div>
    </section>
  );
}
