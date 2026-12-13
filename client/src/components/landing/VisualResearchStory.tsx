import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from 'motion/react';
const visualLens = new URL('../../assets/research-visual-lens.jpeg', import.meta.url).href;
const visualLiterature = new URL('../../assets/research-visual-literature.jpeg', import.meta.url).href;
const visualIntelligence = new URL('../../assets/research-visual-intelligence.jpeg', import.meta.url).href;

gsap.registerPlugin(ScrollTrigger);

const visuals = [
  {
    image: visualLens,
    alt: 'A magnifying lens examining a research paper and its charts',
    label: 'VISUAL EVIDENCE',
    title: 'Look closer at the evidence.',
    detail: 'Bring figures, methods, and source details into focus.',
    insights: ['Figure-aware reading', 'Page-level evidence', 'Clearer interpretation'],
    className: 'is-lens',
  },
  {
    image: visualLiterature,
    alt: 'A visual collage of academic papers, abstracts, figures, and data',
    label: 'LITERATURE, CONNECTED',
    title: 'See the conversation across papers.',
    detail: 'Move from scattered publications to a connected view of the field.',
    insights: ['Related findings', 'Methods side by side', 'Themes across papers'],
    className: 'is-literature',
  },
  {
    image: visualIntelligence,
    alt: 'A luminous brain representing connected research intelligence',
    label: 'RESEARCH INTELLIGENCE',
    title: 'Turn discovery into direction.',
    detail: 'Find a clearer path from what is known to what comes next.',
    insights: ['Emerging patterns', 'Research opportunities', 'Evidence-led direction'],
    className: 'is-intelligence',
  },
];

function handleCardPointerMove(event: ReactPointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return;
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  const inner = event.currentTarget.querySelector<HTMLElement>('.rl-visual-story-inner');
  if (!inner) return;
  inner.style.setProperty('--rl-tilt-x', `${(0.5 - y) * 12}deg`);
  inner.style.setProperty('--rl-tilt-y', `${(x - 0.5) * 14}deg`);
  inner.style.setProperty('--rl-glare-x', `${x * 100}%`);
  inner.style.setProperty('--rl-glare-y', `${y * 100}%`);
}

function resetCardPointer(event: ReactPointerEvent<HTMLElement>) {
  const inner = event.currentTarget.querySelector<HTMLElement>('.rl-visual-story-inner');
  if (!inner) return;
  inner.style.setProperty('--rl-tilt-x', '0deg');
  inner.style.setProperty('--rl-tilt-y', '0deg');
  inner.style.setProperty('--rl-glare-x', '50%');
  inner.style.setProperty('--rl-glare-y', '50%');
}

export default function VisualResearchStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const expandedIndex = visuals.findIndex((visual) => visual.className === expandedCard);

  const toggleCard = (className: string) => {
    setExpandedCard((current) => current === className ? null : className);
  };

  const handleCardKeyDown = (event: KeyboardEvent<HTMLElement>, className: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleCard(className);
    }
  };

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || reduceMotion) return;

    const context = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('.rl-visual-story-card');
      cards.forEach((card, index) => {
        const direction = index === 1 ? 1 : -1;
        gsap.fromTo(
          card,
          {
            y: 82 + index * 18,
            rotateX: 13,
            rotateY: direction * 9,
            scale: 0.92,
            opacity: 0.52,
          },
          {
            y: 0,
            rotateX: 0,
            rotateY: 0,
            scale: 1,
            opacity: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: section,
              start: 'top 88%',
              end: 'center 48%',
              scrub: 0.7,
            },
          },
        );

        const image = card.querySelector<HTMLElement>('.rl-visual-story-image');
        if (image) {
          gsap.fromTo(
            image,
            { scale: 1.12, yPercent: 4 },
            {
              scale: 1,
              yPercent: -3,
              ease: 'none',
              scrollTrigger: {
                trigger: section,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 1,
              },
            },
          );
        }
      });
    }, section);

    return () => context.revert();
  }, [reduceMotion]);

  return (
    <section ref={sectionRef} className="rl-section rl-visual-story" aria-labelledby="rl-visual-story-title">
      <div className="rl-container">
        <div className="rl-section-head rl-visual-story-head">
          <div className="rl-eyebrow"><span className="rl-eyebrow-dot" aria-hidden="true" />A NEW LENS ON RESEARCH</div>
          <h2 id="rl-visual-story-title" className="rl-h2">Research has more than one dimension.</h2>
          <p className="rl-lead">Explore the ideas, evidence, and connections that move your work forward.</p>
        </div>
        <div className={`rl-visual-story-grid${expandedIndex >= 0 ? ` is-expanded-${expandedIndex + 1}` : ''}`}>
          {visuals.map((visual, index) => (
            <article
              key={visual.className}
              className={`rl-visual-story-card ${visual.className}${expandedCard === visual.className ? ' is-expanded' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`${visual.label}: ${visual.title}`}
              aria-expanded={expandedCard === visual.className}
              onClick={() => toggleCard(visual.className)}
              onKeyDown={(event) => handleCardKeyDown(event, visual.className)}
              onPointerMove={handleCardPointerMove}
              onPointerLeave={resetCardPointer}
            >
              <div className="rl-visual-story-inner">
                <div className="rl-visual-story-media">
                  <img
                    className="rl-visual-story-image"
                    src={visual.image}
                    alt={visual.alt}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                  <span className="rl-visual-story-index">0{index + 1}</span>
                </div>
                <div className="rl-visual-story-copy">
                  <span className="rl-mini-label">{visual.label}</span>
                  <h3>{visual.title}</h3>
                  <p>{visual.detail}</p>
                  <span className="rl-visual-story-toggle" aria-hidden="true">{expandedCard === visual.className ? 'Close details −' : 'Explore details +'}</span>
                  <div className={`rl-visual-story-details${expandedCard === visual.className ? ' is-open' : ''}`} aria-hidden={expandedCard !== visual.className}>
                    <div className="rl-visual-story-details-inner">
                      <p className="rl-visual-story-expanded-copy">A focused workspace for turning the research on this card into a more useful next step.</p>
                      <ul>{visual.insights.map((insight, insightIndex) => <li key={insight} style={{ '--insight-index': insightIndex } as CSSProperties}>{insight}</li>)}</ul>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
