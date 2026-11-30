const layers = [
  {
    layer: 'FRONTEND',
    items: ['React', 'Vite', 'TypeScript'],
    note: 'Modular workspace UI, interactive visualizations, and responsive academic layouts.',
  },
  {
    layer: 'BACKEND',
    items: ['Node.js', 'Express.js', 'TypeScript'],
    note: 'REST API orchestration, PDF parsing, and scholarly provider aggregation.',
  },
  {
    layer: 'DATABASE',
    items: ['MongoDB Atlas', 'Mongoose'],
    note: 'Scoped persistence for workspaces, projects, papers, analyses, and reviews.',
  },
  {
    layer: 'AI INTEGRATION',
    items: ['Google Gemini API', 'AI-Assisted Paper Analysis'],
    note: 'Structured text and multimodal visual intelligence with model fallback.',
  },
  {
    layer: 'AUTHENTICATION',
    items: ['JWT', 'bcrypt'],
    note: 'Stateless token authentication, salted password hashing, and email reset codes.',
  },
  {
    layer: 'DEPLOYMENT & VCS',
    items: ['Vercel', 'GitHub'],
    note: 'Serverless API deployment and static frontend delivery.',
  },
];

export default function TechnologyArchitecture() {
  return (
    <section className="rl-section">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            TECHNOLOGY ARCHITECTURE
          </div>
          <h2 className="rl-h2">Built on a Modern Research Intelligence Architecture.</h2>
          <p className="rl-lead">
            A cohesive stack connecting the interactive frontend, Express API layer, MongoDB Atlas persistence,
            Google Gemini services, and scholarly metadata providers.
          </p>
        </div>

        <div className="rl-arch-grid">
          {layers.map((node) => (
            <article className="rl-arch-node" key={node.layer}>
              <span className="rl-num">{node.layer}</span>
              <div className="rl-chip-list">
                {node.items.map((tech) => (
                  <span className="rl-chip" key={tech} style={{ color: 'var(--rl-text)' }}>
                    {tech}
                  </span>
                ))}
              </div>
              <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                {node.note}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
