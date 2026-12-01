import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Compass, FileSearch, GitBranch, Lightbulb, SlidersHorizontal } from 'lucide-react';

const stages = [
  {
    num: '01',
    title: 'Discover',
    tagline: 'Targeted scholarly search across open academic indexes',
    description: 'Search and collect relevant academic publications.',
    input: 'Research keywords, DOI, or topic query',
    output: 'Curated, metadata-verified paper collection',
    highlights: ['OpenAlex, Crossref, arXiv & PubMed', 'DOI & identifier resolution', 'Saved project collections'],
    icon: Compass,
  },
  {
    num: '02',
    title: 'Analyze',
    tagline: 'Structured extraction & multimodal Visual Intelligence',
    description: 'Extract structured insights from research papers using AI-assisted analysis.',
    input: 'Uploaded PDFs & saved full-text records',
    output: 'Objectives, methods, datasets, figures & evidence quotes',
    highlights: ['Verbatim source quotations', 'Figure, chart & table extraction', 'Explicit confidence & limits'],
    icon: FileSearch,
  },
  {
    num: '03',
    title: 'Compare',
    tagline: 'Systematic cross-study evaluation matrix',
    description: 'Evaluate multiple studies through systematic literature comparison.',
    input: 'Selected workspace papers (2–6 studies)',
    output: 'Side-by-side matrix of methods, metrics & limitations',
    highlights: ['Methodological alignment', 'Reported metric comparison', 'Shared & conflicting findings'],
    icon: SlidersHorizontal,
  },
  {
    num: '04',
    title: 'Identify',
    tagline: 'Evidence-linked candidate research opportunities',
    description: 'Explore potential research gaps, limitations, and future directions.',
    input: 'Cross-study findings & reported limitations',
    output: 'Candidate research gaps & answerable questions',
    highlights: ['Methodological & dataset gaps', 'Supporting paper citations', 'Researcher verification required'],
    icon: Lightbulb,
  },
  {
    num: '05',
    title: 'Visualize',
    tagline: 'Interactive citation networks & temporal analytics',
    description: 'Understand research relationships, patterns, and trends through analytics and citation networks.',
    input: 'Citation metadata & temporal publication data',
    output: 'Interactive citation graphs & research trend charts',
    highlights: ['Citation lineage & clusters', 'Topic & method velocity', 'Exportable research briefs'],
    icon: GitBranch,
  },
];

export default function WorkflowSection() {
  const trackRef = useRef<HTMLElement>(null);
  const mobileCardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [inView, setInView] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setInView(true);
    }

    const onScroll = () => {
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      if (rect.top < viewportH * 0.85) setInView(true);

      // Desktop sticky scroll-driven switching (>1040px)
      if (window.innerWidth > 1040 && !reducedMotion) {
        const scrollable = el.offsetHeight - viewportH;
        if (scrollable > 40) {
          const passed = Math.min(scrollable, Math.max(0, -rect.top));
          const ratio = passed / scrollable;
          setScrollProgress(ratio);
          const nextIdx = Math.min(stages.length - 1, Math.floor(ratio * stages.length * 0.999));
          setActiveIndex(nextIdx);
        }
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Mobile/tablet: switch active stage card as each card scrolls into center focus
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (window.innerWidth > 1040) return;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = Number((entry.target as HTMLElement).dataset.stageIndex);
          if (!Number.isNaN(idx)) {
            setActiveIndex(idx);
            setScrollProgress(idx / (stages.length - 1));
          }
        });
      },
      { rootMargin: '-36% 0px -36% 0px', threshold: 0.1 },
    );

    mobileCardRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, []);

  const jumpToStage = (idx: number) => {
    setActiveIndex(idx);
    setScrollProgress(idx / (stages.length - 1));
    const el = trackRef.current;
    if (!el || window.innerWidth <= 1040) return;
    const scrollable = el.offsetHeight - window.innerHeight;
    if (scrollable <= 40) return;
    const targetTop = el.getBoundingClientRect().top + window.scrollY + (idx / (stages.length - 1)) * scrollable * 0.92;
    window.scrollTo({
      top: targetTop,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  const current = stages[activeIndex];
  const CurrentIcon = current.icon;

  return (
    <section id="workflow" ref={trackRef} className={`rl-section rl-wf-section${inView ? ' is-inview' : ''}`}>
      <div className="rl-wf-sticky">
        <div className="rl-container">
          <div className="rl-wf-header-row">
            <div className="rl-section-head" style={{ marginBottom: 0 }}>
              <div className="rl-eyebrow">
                <span className="rl-eyebrow-dot" aria-hidden="true" />
                HOW RESEARCHLENS WORKS
              </div>
              <h2 className="rl-h2">From Research Questions to Research Intelligence.</h2>
              <p className="rl-lead">
                Scroll through the five-stage workflow to watch each phase transition from discovery to visual
                intelligence.
              </p>
            </div>
            <div className="rl-wf-scroll-hint">
              <span>STAGE {current.num} / 05</span>
              <div className="rl-wf-mini-bar" aria-hidden="true">
                <div style={{ transform: `scaleX(${Math.max(0.08, scrollProgress)})` }} />
              </div>
            </div>
          </div>

          <div className="rl-wf-timeline" role="tablist" aria-label="ResearchLens five-stage workflow">
            <div className="rl-wf-rail" aria-hidden="true">
              <div className="rl-wf-rail-fill" style={{ '--wf-progress': scrollProgress } as CSSProperties} />
            </div>

            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = idx === activeIndex;
              const isPassed = idx <= activeIndex;

              return (
                <button
                  key={stage.num}
                  ref={(node) => {
                    mobileCardRefs.current[idx] = node;
                  }}
                  data-stage-index={idx}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`rl-wf-stage${isActive ? ' is-active' : ''}${isPassed ? ' is-passed' : ''}`}
                  style={{ '--stage-idx': idx } as CSSProperties}
                  onClick={() => jumpToStage(idx)}
                >
                  <div className="rl-wf-node-row">
                    <span className="rl-wf-node" aria-hidden="true">
                      <span className="rl-wf-node-core" />
                    </span>
                    <span className="rl-wf-step-num">{stage.num}</span>
                  </div>

                  <div className="rl-wf-card">
                    <div className="rl-wf-card-top">
                      <Icon size={16} color={isActive ? '#35C6BD' : '#A9B8FF'} aria-hidden="true" />
                      <h3 className="rl-h3">{stage.title}</h3>
                    </div>
                    <p className="rl-lead" style={{ fontSize: '0.86rem' }}>
                      {stage.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div key={current.num} className="rl-wf-spotlight" role="tabpanel" aria-live="polite">
            <div className="rl-wf-spotlight-main">
              <div className="rl-wf-spotlight-head">
                <span className="rl-wf-spotlight-icon">
                  <CurrentIcon size={20} color="#35C6BD" aria-hidden="true" />
                </span>
                <div>
                  <div className="rl-num">STAGE {current.num} · {current.title.toUpperCase()}</div>
                  <h3 className="rl-h3" style={{ fontSize: '1.25rem', marginTop: 2 }}>{current.tagline}</h3>
                </div>
              </div>
              <div className="rl-chip-list">
                {current.highlights.map((h) => (
                  <span className="rl-chip" key={h}>{h}</span>
                ))}
              </div>
            </div>

            <div className="rl-wf-detail-flow">
              <div className="rl-wf-io">
                <span>INPUT</span>
                <strong>{current.input}</strong>
              </div>
              <ArrowRight size={17} color="#668BFF" className="rl-wf-arrow" aria-hidden="true" />
              <div className="rl-wf-io">
                <span>OUTPUT</span>
                <strong style={{ color: 'var(--rl-accent-2)' }}>{current.output}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
