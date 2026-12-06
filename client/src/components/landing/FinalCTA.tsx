import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface FinalCTAProps {
  onGetStarted: () => void;
}

export default function FinalCTA({ onGetStarted }: FinalCTAProps) {
  const reducedMotion = useReducedMotion();

  return (
    <section
      className="rl-section rl-section-alt rl-final-cta"
      style={{
        background:
          'radial-gradient(ellipse 60% 60% at 50% 50%, rgba(102, 139, 255, 0.14), transparent 70%), var(--rl-bg-alt)',
      }}
    >
      <div className="rl-container rl-reveal" style={{ textAlign: 'center', maxWidth: 740 }}>
        <div className="rl-eyebrow" style={{ justifyContent: 'center', marginBottom: 14 }}>
          <span className="rl-eyebrow-dot" aria-hidden="true" />
          START YOUR RESEARCH WORKSPACE
        </div>
        <h2 className="rl-h2">Your Next Research Discovery Starts Here.</h2>
        <p className="rl-lead" style={{ marginTop: 14 }}>
          Move beyond reading individual papers. Explore the literature, connect the evidence, and discover new
          research possibilities with ResearchLens.
        </p>
        <div className="rl-hero-ctas" style={{ justifyContent: 'center', marginTop: 26 }}>
          <motion.button
            type="button"
            className="rl-btn rl-btn-primary"
            onClick={onGetStarted}
            whileHover={reducedMotion ? undefined : { scale: 1.02, y: -1 }}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            Get Started with ResearchLens <ArrowRight size={16} />
          </motion.button>
          <motion.a
            href="#platform"
            className="rl-btn rl-btn-secondary"
            whileHover={reducedMotion ? undefined : { scale: 1.015, y: -1 }}
            whileTap={reducedMotion ? undefined : { scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            Explore the Platform
          </motion.a>
        </div>
      </div>
    </section>
  );
}
