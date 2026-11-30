import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ResearchLensMark } from './Navbar';
import './landing.css';

interface TermsOfServicePageProps {
  onBack: () => void;
}

interface Clause {
  num: string;
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const clauses: Clause[] = [
  {
    num: '01',
    id: 'clause-1',
    title: 'Acceptance of Terms',
    paragraphs: [
      'By accessing or using ResearchLens, you agree to comply with these Terms of Service. If you do not agree with these Terms, you should refrain from using the platform.',
    ],
  },
  {
    num: '02',
    id: 'clause-2',
    title: 'Platform Services',
    paragraphs: ['ResearchLens provides AI-powered academic research functionalities, including:'],
    bullets: [
      'Academic paper discovery.',
      'AI-assisted research paper analysis.',
      'Literature comparison.',
      'Research gap exploration.',
      'Citation network visualization.',
      'Research analytics.',
    ],
  },
  {
    num: '03',
    id: 'clause-3',
    title: 'User Responsibilities',
    paragraphs: ['Users agree to:'],
    bullets: [
      'Provide accurate account information.',
      'Maintain the confidentiality of their login credentials.',
      'Use the platform for lawful academic and research purposes.',
      'Upload only materials they are authorized to use.',
      'Respect intellectual property rights and academic integrity standards.',
      'Avoid unauthorized access, misuse, or disruption of the platform.',
    ],
  },
  {
    num: '04',
    id: 'clause-4',
    title: 'User Content',
    paragraphs: [
      'Users retain ownership of research materials and other content they submit, subject to applicable third-party rights.',
      'By uploading content, users grant ResearchLens permission to process and store it as necessary to provide the requested platform services.',
      'Users are responsible for ensuring that submitted materials do not violate copyright, confidentiality, or other legal requirements.',
    ],
  },
  {
    num: '05',
    id: 'clause-5',
    title: 'AI-Generated Content Disclaimer',
    paragraphs: [
      'ResearchLens uses artificial intelligence to generate research summaries, comparisons, analytical insights, and potential research gap suggestions.',
      'AI-generated results may contain inaccuracies or incomplete information. Users are responsible for independently verifying research findings, references, citations, and other generated content before relying on it.',
      'ResearchLens does not replace independent academic judgment or scholarly verification.',
    ],
  },
  {
    num: '06',
    id: 'clause-6',
    title: 'Intellectual Property',
    paragraphs: [
      'The ResearchLens name, branding, software, interface, and original platform materials are protected by applicable intellectual property laws.',
      'Users may not reproduce, distribute, modify, or commercially exploit these materials without appropriate authorization.',
    ],
  },
  {
    num: '07',
    id: 'clause-7',
    title: 'Third-Party Services',
    paragraphs: [
      'ResearchLens may rely on external AI providers, hosting services, databases, and academic information sources. Their availability, content, and use are subject to their respective terms and policies.',
    ],
  },
  {
    num: '08',
    id: 'clause-8',
    title: 'Service Availability',
    paragraphs: [
      'We aim to maintain reliable platform access but do not guarantee uninterrupted or error-free operation. ResearchLens may modify, suspend, or discontinue features when necessary for maintenance, security, or operational reasons.',
    ],
  },
  {
    num: '09',
    id: 'clause-9',
    title: 'Limitation of Liability',
    paragraphs: [
      'To the extent permitted by applicable law, ResearchLens shall not be responsible for losses arising from reliance on inaccurate AI-generated information, service interruptions, or third-party service failures.',
    ],
  },
  {
    num: '10',
    id: 'clause-10',
    title: 'Changes to These Terms',
    paragraphs: [
      'ResearchLens reserves the right to update these Terms when necessary. Revised versions will be published on this page with an updated effective date.',
    ],
  },
];

export default function TermsOfServicePage({ onBack }: TermsOfServicePageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [activeClause, setActiveClause] = useState('clause-1');
  const year = new Date().getFullYear();

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('.rl-kt-clause'));
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          if (entry.target.id) setActiveClause(entry.target.id);
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const titleWords = ['Terms', 'of', 'Service'];

  return (
    <div ref={rootRef} className="rl-landing">
      <header className="rl-nav is-scrolled">
        <div className="rl-container rl-nav-inner">
          <button
            type="button"
            className="rl-brand rl-brand-animated"
            style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
            onClick={onBack}
            aria-label="Back to ResearchLens"
          >
            <ResearchLensMark size={26} />
            <span className="rl-brand-wordmark">
              research<span className="rl-brand-accent">lens</span>
            </span>
          </button>

          <button type="button" className="rl-btn rl-btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Home
          </button>
        </div>
      </header>

      <div className="rl-kt-progress-track" aria-hidden="true">
        <div className="rl-kt-progress" style={{ transform: `scaleX(${progress})` }} />
      </div>

      <main style={{ padding: '64px 0 88px' }}>
        <article className="rl-container" style={{ maxWidth: 800 }}>
          <div className="rl-kt-hero">
            <div className="rl-eyebrow" style={{ marginBottom: 14 }}>
              <span className="rl-eyebrow-dot" aria-hidden="true" />
              TERMS &amp; GOVERNANCE
            </div>
            <h1 className="rl-h1" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.1rem)' }}>
              {titleWords.map((word, idx) => (
                <span
                  key={word}
                  className="rl-kt-word"
                  style={{ '--w-idx': idx } as CSSProperties}
                >
                  {word}
                </span>
              ))}
            </h1>
            <p
              style={{
                fontFamily: 'var(--rl-font-mono)',
                fontSize: '0.84rem',
                color: 'var(--rl-text-muted)',
                marginTop: 12,
                marginBottom: 0,
              }}
            >
              ResearchLens · Effective Date: December 1, 2026
            </p>
            <div className="rl-kt-rule" aria-hidden="true" />
          </div>

          <nav className="rl-kt-index" aria-label="Terms of Service clauses">
            {clauses.map((c) => (
              <a
                key={c.id}
                href={`#${c.id}`}
                className={`rl-kt-pill${activeClause === c.id ? ' is-active' : ''}`}
                onClick={() => setActiveClause(c.id)}
              >
                {c.num} · {c.title}
              </a>
            ))}
          </nav>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {clauses.map((clause) => (
              <section id={clause.id} key={clause.id} className="rl-kt-clause">
                <div className="rl-kt-clause-head">
                  <span className="rl-kt-num">{clause.num}</span>
                  <h2 className="rl-h3" style={{ margin: 0 }}>
                    {clause.title}
                  </h2>
                </div>

                {clause.paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    className="rl-lead rl-kt-item"
                    style={{ '--i-idx': idx, marginTop: idx === 0 ? 0 : 10 } as CSSProperties}
                  >
                    {p}
                  </p>
                ))}

                {clause.bullets && (
                  <ul style={{ color: 'var(--rl-text-muted)', paddingLeft: 20, margin: '10px 0 0' }}>
                    {clause.bullets.map((b, idx) => (
                      <li
                        key={b}
                        className="rl-kt-item"
                        style={{ '--i-idx': idx + clause.paragraphs.length, marginBottom: 4 } as CSSProperties}
                      >
                        {b}
                      </li>
                    ))}
                  </ul>
                )}

                {clause.num === '02' && (
                  <p
                    className="rl-lead rl-kt-item"
                    style={{ '--i-idx': 8, marginTop: 10, fontSize: '0.92rem' } as CSSProperties}
                  >
                    Features and services may be updated or modified over time.
                  </p>
                )}
              </section>
            ))}
          </div>

          <div
            style={{
              marginTop: 32,
              paddingTop: 22,
              borderTop: '1px solid var(--rl-border)',
              fontFamily: 'var(--rl-font-mono)',
              fontSize: '0.82rem',
              color: 'var(--rl-text-muted)',
            }}
          >
            End of Terms of Service · &copy; {year} ResearchLens
          </div>
        </article>
      </main>
    </div>
  );
}
