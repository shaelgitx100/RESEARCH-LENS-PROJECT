import { ArrowRight } from 'lucide-react';

interface FinalCTAProps {
  onGetStarted: () => void;
}

export default function FinalCTA({ onGetStarted }: FinalCTAProps) {
  return (
    <section
      className="rl-section rl-section-alt"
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
          <button type="button" className="rl-btn rl-btn-primary" onClick={onGetStarted}>
            Get Started with ResearchLens <ArrowRight size={16} />
          </button>
          <a href="#platform" className="rl-btn rl-btn-secondary">
            Explore the Platform
          </a>
        </div>
      </div>
    </section>
  );
}
