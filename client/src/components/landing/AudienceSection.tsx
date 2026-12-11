const audiences = [
  {
    role: 'STUDENTS',
    description: 'Understand academic papers, explore research topics, and develop literature review skills.',
  },
  {
    role: 'RESEARCHERS',
    description: 'Compare previous studies, examine methodologies, and investigate potential research opportunities.',
  },
  {
    role: 'ACADEMICS',
    description: 'Explore scholarly relationships, evaluate research trends, and organize literature.',
  },
  {
    role: 'RESEARCH TEAMS',
    description: 'Centralize paper analysis, compare findings, and develop evidence-driven research directions.',
  },
];

export default function AudienceSection() {
  return (
    <section className="rl-section rl-section-alt rl-audience-section">
      <div className="rl-container rl-reveal rl-audience-content">
        <div className="rl-section-head rl-audience-heading">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            BUILT FOR RESEARCHERS
          </div>
          <h2 className="rl-h2">Designed for Every Stage of Academic Research.</h2>
        </div>

        <div className="rl-grid-4">
          {audiences.map((item) => (
            <article className="rl-card rl-audience-card" key={item.role}>
              <span className="rl-num">{item.role}</span>
              <p className="rl-lead" style={{ fontSize: '0.95rem', color: 'var(--rl-text)' }}>
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
