import {
  SiExpress,
  SiFramer,
  SiGoogle,
  SiGreensock,
  SiMongodb,
  SiNodedotjs,
  SiReact,
  SiTailwindcss,
  SiTypescript,
  SiVite,
} from 'react-icons/si';
import LogoLoop, { type LogoItem } from './LogoLoop';

const techLogos: LogoItem[] = [
  { node: <SiReact />, title: 'React', href: 'https://react.dev', hoverColor: '#61DAFB' },
  { node: <SiTypescript />, title: 'TypeScript', href: 'https://www.typescriptlang.org', hoverColor: '#3178C6' },
  { node: <SiTailwindcss />, title: 'Tailwind CSS', href: 'https://tailwindcss.com', hoverColor: '#06B6D4' },
  { node: <SiVite />, title: 'Vite', href: 'https://vite.dev', hoverColor: '#646CFF' },
  { node: <SiNodedotjs />, title: 'Node.js', href: 'https://nodejs.org', hoverColor: '#5FA04E' },
  { node: <SiExpress />, title: 'Express.js', href: 'https://expressjs.com', hoverColor: '#FFFFFF' },
  { node: <SiMongodb />, title: 'MongoDB', href: 'https://www.mongodb.com', hoverColor: '#47A248' },
  { node: <SiGoogle />, title: 'Google Gemini', href: 'https://ai.google.dev', hoverColor: '#8E75FF' },
  { node: <SiFramer />, title: 'Motion', href: 'https://motion.dev', hoverColor: '#BB4BFF' },
  { node: <SiGreensock />, title: 'GSAP', href: 'https://gsap.com', hoverColor: '#88CE02' },
  {
    node: (
      <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 17.5C7.2 17.5 9.4 13.8 11.4 9.8C13.1 6.4 14.9 4.5 18 4.5C19.2 4.5 20 5.3 20 6.5C20 7.7 19.2 8.5 18 8.5C16.2 8.5 15.1 9.8 13.7 12.6C11.6 16.8 8.9 20.5 4 20.5C2.9 20.5 2 19.6 2 18.5C2 17.9 2.9 17.5 4 17.5Z" />
      </svg>
    ),
    title: 'Lenis',
    href: 'https://lenis.darkroom.engineering',
    hoverColor: '#FFFFFF',
  },
];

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

        <div
          style={{
            marginTop: 32,
            padding: '22px 12px',
            borderRadius: 14,
            border: '1px solid var(--rl-border)',
            background: 'rgba(13, 20, 36, 0.72)',
          }}
        >
          <LogoLoop
            logos={techLogos}
            speed={80}
            direction="left"
            logoHeight={36}
            gap={56}
            hoverSpeed={0}
            scaleOnHover
            magnify={0.35}
            muted={0.3}
            labels="hover"
            ariaLabel="ResearchLens technology stack"
          />
        </div>
      </div>
    </section>
  );
}
