import { Mark, MarkerText } from '../ui/kokonut-marker-text';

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
        <MarkerText as="div" className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            THE RESEARCH CHALLENGE
          </div>
          <h2 className="rl-h2 research-challenges-marked-title">
            Academic Research Is <Mark color="#facc15">More Than Finding Papers</Mark>.
          </h2>
          <p className="rl-lead research-challenges-marked-lead">
            Understanding the research landscape requires more than searching for publications. Researchers must{' '}
            <Mark type="circle" color="#ef4444" strokeWidth={2.2}>interpret evidence</Mark>,{' '}
            <Mark type="underline" color="#facc15" strokeWidth={2}>compare methodologies</Mark>, evaluate findings, and{' '}
            <Mark type="circle" color="#ef4444" strokeWidth={2.2}>identify what remains unexplored</Mark>.
          </p>
        </MarkerText>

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
