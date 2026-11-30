const challenges = [
  {
    num: '01',
    title: 'Information Overload',
    description: 'Thousands of publications make it difficult to identify the most relevant literature.',
  },
  {
    num: '02',
    title: 'Fragmented Literature Review',
    description: 'Research information is distributed across papers, databases, and disconnected workflows.',
  },
  {
    num: '03',
    title: 'Complex Research Comparison',
    description: 'Manually comparing methodologies, datasets, algorithms, and experimental results is time-consuming.',
  },
  {
    num: '04',
    title: 'Difficult Research Gap Identification',
    description: 'Understanding limitations and unexplored directions across multiple publications requires systematic investigation.',
  },
];

export default function ResearchChallenges() {
  return (
    <section className="rl-section rl-section-alt">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            THE RESEARCH CHALLENGE
          </div>
          <h2 className="rl-h2">Academic Research Is More Than Finding Papers.</h2>
          <p className="rl-lead">
            Understanding the research landscape requires more than searching for publications. Researchers must
            interpret evidence, compare methodologies, evaluate findings, and identify what remains unexplored.
          </p>
        </div>

        <div className="rl-grid-4">
          {challenges.map((item) => (
            <article className="rl-card" key={item.num}>
              <span className="rl-num">{item.num}</span>
              <h3 className="rl-h3">{item.title}</h3>
              <p className="rl-lead" style={{ fontSize: '0.94rem' }}>
                {item.description}
              </p>
            </article>
          ))}
        </div>

        <p
          style={{
            marginTop: 28,
            fontFamily: 'var(--rl-font-display)',
            fontSize: '1.08rem',
            color: 'var(--rl-highlight)',
          }}
        >
          ResearchLens brings these activities into one connected research intelligence workflow.
        </p>
      </div>
    </section>
  );
}
