const stages = [
  {
    num: '01',
    title: 'Discover',
    description: 'Search and collect relevant academic publications.',
  },
  {
    num: '02',
    title: 'Analyze',
    description: 'Extract structured insights from research papers using AI-assisted analysis.',
  },
  {
    num: '03',
    title: 'Compare',
    description: 'Evaluate multiple studies through systematic literature comparison.',
  },
  {
    num: '04',
    title: 'Identify',
    description: 'Explore potential research gaps, limitations, and future directions.',
  },
  {
    num: '05',
    title: 'Visualize',
    description: 'Understand research relationships, patterns, and trends through analytics and citation networks.',
  },
];

export default function WorkflowSection() {
  return (
    <section id="workflow" className="rl-section">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            HOW RESEARCHLENS WORKS
          </div>
          <h2 className="rl-h2">From Research Questions to Research Intelligence.</h2>
        </div>

        <div className="rl-timeline">
          {stages.map((stage) => (
            <article className="rl-stage" key={stage.num}>
              <span className="rl-stage-num">{stage.num}</span>
              <h3 className="rl-h3">{stage.title}</h3>
              <p className="rl-lead" style={{ fontSize: '0.9rem' }}>
                {stage.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
