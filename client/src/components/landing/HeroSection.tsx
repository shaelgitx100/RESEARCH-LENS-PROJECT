import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, BarChart2, GitBranch, Layers, Lightbulb, Sparkles, Star } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

interface HeroSectionProps {
  onStartResearching: () => void;
  onRateProject: () => void;
}

export default function HeroSection({ onStartResearching, onRateProject }: HeroSectionProps) {
  const heroRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const el = heroRef.current;
    if (!el || reducedMotion) return;

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add('(min-width: 1024px)', () => {
        gsap.to('.rl-hero-bg-layer', {
          yPercent: 18,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });

        gsap.to('.rl-hero-mid-layer', {
          yPercent: 10,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });

        gsap.to('.rl-hero-fg-layer', {
          yPercent: -8,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      });

      const floatPills = el.querySelectorAll<HTMLElement>('.rl-hero-float-pill');
      floatPills.forEach((pill, index) => {
        gsap.to(pill, {
          y: index % 2 === 0 ? -8 : 8,
          x: index % 2 === 0 ? 4 : -4,
          duration: 3.1 + index * 0.65,
          delay: index * 0.35,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      });
    }, el);

    return () => {
      ctx.revert();
      mm.revert();
    };
  }, [reducedMotion]);

  return (
    <section id="top" ref={heroRef} className="rl-hero">
      <div className="rl-hero-bg-layer" aria-hidden="true">
        <div className="rl-hero-orb rl-hero-orb-1" />
        <div className="rl-hero-orb rl-hero-orb-2" />
        <div className="rl-hero-grid-pattern" />
      </div>

      <div className="rl-hero-mid-layer" aria-hidden="true">
        <svg className="rl-hero-constellation" viewBox="0 0 1200 620" fill="none" preserveAspectRatio="xMidYMid slice">
          <defs>
            <filter id="rl-constellation-node-glow" x="-250%" y="-250%" width="600%" height="600%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <path id="rl-constellation-path-1" d="M 110 140 L 320 95 L 540 190 L 790 110 L 1060 175" stroke="rgba(102, 139, 255, 0.22)" strokeWidth="1" />
          <path id="rl-constellation-path-2" d="M 220 460 L 470 390 L 720 470 L 980 350" stroke="rgba(53, 198, 189, 0.2)" strokeWidth="1" />
          {!reducedMotion && <g className="rl-constellation-travelers" aria-hidden="true">
            <circle r="4.2" fill="#b8c5ff" filter="url(#rl-constellation-node-glow)"><animateMotion dur="9s" repeatCount="indefinite"><mpath href="#rl-constellation-path-1" /></animateMotion></circle>
            <circle r="2.8" fill="#7edcff" filter="url(#rl-constellation-node-glow)"><animateMotion dur="9s" begin="-4.5s" repeatCount="indefinite"><mpath href="#rl-constellation-path-1" /></animateMotion></circle>
            <circle r="4" fill="#8cefe4" filter="url(#rl-constellation-node-glow)"><animateMotion dur="8s" repeatCount="indefinite"><mpath href="#rl-constellation-path-2" /></animateMotion></circle>
            <circle r="2.7" fill="#9ab8ff" filter="url(#rl-constellation-node-glow)"><animateMotion dur="8s" begin="-4s" repeatCount="indefinite"><mpath href="#rl-constellation-path-2" /></animateMotion></circle>
          </g>}
          <circle cx="320" cy="95" r="3" fill="rgba(169, 184, 255, 0.35)" />
          <circle cx="540" cy="190" r="3.5" fill="rgba(53, 198, 189, 0.4)" />
          <circle cx="790" cy="110" r="3" fill="rgba(102, 139, 255, 0.4)" />
          <circle cx="470" cy="390" r="3" fill="rgba(53, 198, 189, 0.35)" />
          <circle cx="980" cy="350" r="3.5" fill="rgba(169, 184, 255, 0.35)" />
        </svg>
      </div>

      <div className="rl-container rl-hero-grid" style={{ position: 'relative', zIndex: 2 }}>
        <div className="rl-hero-copy">
          <motion.div
            className="rl-eyebrow"
            initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT_EXPO }}
          >
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            AI-POWERED ACADEMIC RESEARCH INTELLIGENCE
          </motion.div>

          <h1 className="rl-h1">
            <span className="rl-h1-line-mask">
              <motion.span
                style={{ display: 'block' }}
                initial={reducedMotion ? false : { y: '108%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{ duration: 0.78, delay: 0.16, ease: EASE_OUT_EXPO }}
              >
                See Beyond the Literature.
              </motion.span>
            </span>
            <span className="rl-h1-line-mask">
              <motion.span
                className="rl-h1-highlight"
                style={{ display: 'block' }}
                initial={reducedMotion ? false : { y: '108%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{ duration: 0.84, delay: 0.28, ease: EASE_OUT_EXPO }}
              >
                Discover What Research Hasn&apos;t Answered.
              </motion.span>
            </span>
          </h1>

          <motion.p
            className="rl-lead"
            initial={reducedMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.4, ease: EASE_OUT_EXPO }}
          >
            Transform scholarly publications into structured research intelligence. Analyze papers, compare
            methodologies, uncover research gaps, and explore the connections shaping academic discovery.
          </motion.p>

          <motion.div
            className="rl-hero-ctas"
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.5, ease: EASE_OUT_EXPO }}
          >
            <motion.button
              type="button"
              className="rl-btn rl-btn-primary"
              onClick={onStartResearching}
              whileHover={reducedMotion ? undefined : { scale: 1.025, y: -2 }}
              whileTap={reducedMotion ? undefined : { scale: 0.975 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            >
              Start Researching <ArrowRight size={16} />
            </motion.button>
            <motion.a
              href="#platform"
              className="rl-btn rl-btn-secondary"
              whileHover={reducedMotion ? undefined : { scale: 1.02, y: -1 }}
              whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            >
              Explore the Platform
            </motion.a>
            <motion.button
              type="button"
              className="rl-btn rl-btn-rate"
              onClick={onRateProject}
              whileHover={reducedMotion ? undefined : { scale: 1.025, y: -2 }}
              whileTap={reducedMotion ? undefined : { scale: 0.975 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            >
              <Star className="rl-rate-star" size={15} fill="currentColor" aria-hidden="true"/> Rate My Project
            </motion.button>
          </motion.div>

          <motion.div
            className="rl-credibility"
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6, ease: EASE_OUT_EXPO }}
          >
            One workspace. Multiple dimensions of academic research.
          </motion.div>
        </div>

        <div className="rl-hero-fg-layer">
          <div className="rl-hero-float-pill rl-float-top" aria-hidden="true">
            <span className="rl-eyebrow-dot" />
            <span>Citation Lineage Active</span>
          </div>
          <div className="rl-hero-float-pill rl-float-bottom" aria-hidden="true">
            <Sparkles size={12} color="#35C6BD" />
            <span>Evidence-Linked Gaps</span>
          </div>

          <motion.div
            className="rl-hero-visual"
            aria-label="ResearchLens workspace interface preview"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 26 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.24, ease: EASE_OUT_EXPO }}
          >
            <div className="rl-visual-topbar">
              <span>RESEARCHLENS · WORKSPACE INTELLIGENCE</span>
              <span className="rl-visual-badge">ILLUSTRATIVE PREVIEW</span>
            </div>

            <div className="rl-bento-grid">
              {/* Bento Cell 1: Paper Analysis Brief */}
              <motion.div
                className="rl-mini-card rl-bento-wide"
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.4, ease: EASE_OUT_EXPO }}
                whileHover={reducedMotion ? undefined : { y: -3 }}
              >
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
              </motion.div>

              {/* Bento Cell 2: Citation Lineage Circuit Hub (Video-inspired style) */}
              <motion.div
                className="rl-mini-card rl-bento-wide rl-lineage-bento"
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.48, ease: EASE_OUT_EXPO }}
                whileHover={reducedMotion ? undefined : { y: -3 }}
              >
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
              </motion.div>

              {/* Bento Cell 3: Multi-Dimension Matrix (replaces Research Velocity) */}
              <motion.div
                className="rl-mini-card"
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.56, ease: EASE_OUT_EXPO }}
                whileHover={reducedMotion ? undefined : { y: -3 }}
              >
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
              </motion.div>

              {/* Bento Cell 4: Candidate Gap Indicator */}
              <motion.div
                className="rl-mini-card"
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.64, ease: EASE_OUT_EXPO }}
                whileHover={reducedMotion ? undefined : { y: -3 }}
              >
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
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
