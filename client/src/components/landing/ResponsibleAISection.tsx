import { Check } from 'lucide-react';

const principles = [
  {
    title: 'Structured Research Evidence',
    detail: 'Outputs organize paper objectives, methodologies, datasets, and findings into traceable fields.',
  },
  {
    title: 'Traceable Academic Sources',
    detail: 'Claims and extracted insights retain references to source publications, quotations, and page numbers.',
  },
  {
    title: 'Facts vs. AI Interpretations',
    detail: 'Extracted metadata and verbatim quotations are separated from AI-assisted synthesis.',
  },
  {
    title: 'Researcher Verification',
    detail: 'Researchers remain the final authority to verify citations, statistics, and scholarly conclusions.',
  },
  {
    title: 'Transparent Analytical Limitations',
    detail: 'Missing source text, low-resolution figures, and confidence limits are surfaced explicitly.',
  },
  {
    title: 'Responsible AI-Assisted Research',
    detail: 'Supports academic investigation without replacing original research or scholarly judgment.',
  },
];

export default function ResponsibleAISection() {
  return (
    <section id="responsible-ai" className="rl-section rl-section-light">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            TRUST, EVIDENCE &amp; RESPONSIBLE AI
          </div>
          <h2 className="rl-h2">AI-Assisted Research. Human-Led Discovery.</h2>
          <p className="rl-lead">
            ResearchLens supports academic investigation and does not replace original research, scholarly judgment, or
            independent source verification.
          </p>
        </div>

        <div className="rl-grid-3">
          {principles.map((item) => (
            <article className="rl-card" key={item.title}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Check size={17} color="#496FE5" aria-hidden="true" />
                <h3 className="rl-h3">{item.title}</h3>
              </div>
              <p className="rl-lead" style={{ fontSize: '0.92rem' }}>
                {item.detail}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
