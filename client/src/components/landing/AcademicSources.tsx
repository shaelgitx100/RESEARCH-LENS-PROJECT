const providers = [
  {
    name: 'OpenAlex',
    status: 'Integrated',
    description: 'Broad open scholarly catalog for works, authors, institutions, concepts, and citation metadata.',
  },
  {
    name: 'Crossref',
    status: 'Integrated',
    description: 'DOI registration authority providing bibliographic metadata and publication records.',
  },
  {
    name: 'Semantic Scholar',
    status: 'Integrated',
    description: 'Scholarly graph and citation insights where API coverage and rate limits permit.',
  },
  {
    name: 'arXiv',
    status: 'Integrated',
    description: 'Open-access preprints across computer science, physics, mathematics, and quantitative fields.',
  },
  {
    name: 'CORE',
    status: 'Integrated (API Key Optional)',
    description: 'Aggregated open-access research papers from repositories and journals worldwide.',
  },
  {
    name: 'PubMed',
    status: 'Integrated',
    description: 'Biomedical and life sciences literature indexed through NCBI records.',
  },
];

export default function AcademicSources() {
  return (
    <section id="sources" className="rl-section">
      <div className="rl-container rl-reveal">
        <div className="rl-section-head">
          <div className="rl-eyebrow">
            <span className="rl-eyebrow-dot" aria-hidden="true" />
            ACADEMIC DATA SOURCES
          </div>
          <h2 className="rl-h2">Connected to the Academic Research Ecosystem.</h2>
          <p className="rl-lead">
            ResearchLens integrates with established scholarly metadata providers. Publication metadata, full-text
            availability, and citation counts depend on each respective provider.
          </p>
        </div>

        <div className="rl-grid-3">
          {providers.map((provider) => (
            <article className="rl-card" key={provider.name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 className="rl-h3">{provider.name}</h3>
                <span className="rl-chip">{provider.status}</span>
              </div>
              <p className="rl-lead" style={{ fontSize: '0.92rem' }}>
                {provider.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
