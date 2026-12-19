import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import AcademicSources from './AcademicSources';
import AudienceSection from './AudienceSection';
import FAQSection from './FAQSection';
import FinalCTA from './FinalCTA';
import Footer from './Footer';
import HeroSection from './HeroSection';
import Navbar from './Navbar';
import PlatformOverview from './PlatformOverview';
import ResearchChallenges from './ResearchChallenges';
import ResearchTrends from './ResearchTrends';
import ResponsibleAISection from './ResponsibleAISection';
import TechnologyArchitecture from './TechnologyArchitecture';
import WorkflowSection from './WorkflowSection';
import ProductShowcase from './ProductShowcase';
import ReviewDashboard from './ReviewDashboard';
import VisualResearchStory from './VisualResearchStory';
import './landing.css';

gsap.registerPlugin(ScrollTrigger);

interface PublicLandingPageProps {
  onSignIn: () => void;
  onGetStarted: () => void;
  onPrivacyPolicy: () => void;
  onTermsOfService: () => void;
}

export default function PublicLandingPage({ onSignIn, onGetStarted, onPrivacyPolicy, onTermsOfService }: PublicLandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealTargets = Array.from(root.querySelectorAll<HTMLElement>('.rl-reveal'));

    if (reducedMotion) {
      revealTargets.forEach((el) => {
        el.classList.add('is-visible');
        gsap.set(el, { clearProps: 'all' });
      });
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    const handleAnchorClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;

      event.preventDefault();
      if (href === '#top') {
        lenis.scrollTo(0, { duration: 1.1 });
        return;
      }

      const targetEl = document.querySelector<HTMLElement>(href);
      if (targetEl) {
        lenis.scrollTo(targetEl, { offset: -64, duration: 1.1 });
        if (window.history?.replaceState) {
          window.history.replaceState(null, '', href);
        }
      }
    };
    root.addEventListener('click', handleAnchorClick);

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      if (progressRef.current) {
        gsap.fromTo(
          progressRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: root,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.2,
            },
          },
        );
      }

      mm.add(
        {
          isDesktop: '(min-width: 1024px)',
          isMobileOrTablet: '(max-width: 1023px)',
        },
        (context) => {
          const isDesktop = Boolean(context.conditions?.isDesktop);
          const yOffset = isDesktop ? 28 : 18;
          const duration = isDesktop ? 0.78 : 0.6;
          const staggerStep = isDesktop ? 0.08 : 0.05;

          revealTargets.forEach((sectionEl) => {
            sectionEl.classList.add('is-gsap-controlled');

            const markerHead = sectionEl.querySelector<HTMLElement>('.rl-section-head.marker-text-root');
            const headEls = markerHead
              ? [markerHead]
              : Array.from(
                  sectionEl.querySelectorAll<HTMLElement>(
                    '.rl-section-head .rl-eyebrow, .rl-section-head .rl-h2, .rl-section-head .rl-lead',
                  ),
                );

            if (headEls.length > 0) {
              gsap.set(sectionEl, { opacity: 1, y: 0 });
              gsap.fromTo(
                headEls,
                { opacity: 0, y: isDesktop ? 32 : 20 },
                {
                  opacity: 1,
                  y: 0,
                  duration,
                  stagger: markerHead ? 0 : 0.08,
                  ease: 'power3.out',
                  clearProps: 'transform,opacity',
                  scrollTrigger: {
                    trigger: sectionEl,
                    start: 'top 84%',
                    once: true,
                  },
                  onStart: () => sectionEl.classList.add('is-visible'),
                  onComplete: () => {
                    if (markerHead) {
                      window.dispatchEvent(new Event('researchlens:marker-remeasure'));
                    }
                  },
                },
              );
            } else {
              gsap.fromTo(
                sectionEl,
                { opacity: 0, y: yOffset },
                {
                  opacity: 1,
                  y: 0,
                  duration,
                  ease: 'power3.out',
                  clearProps: 'transform,opacity',
                  scrollTrigger: {
                    trigger: sectionEl,
                    start: 'top 84%',
                    once: true,
                  },
                  onStart: () => sectionEl.classList.add('is-visible'),
                },
              );
            }

            const cards = sectionEl.querySelectorAll<HTMLElement>('.rl-card, .rl-arch-node');
            if (cards.length > 0) {
              gsap.fromTo(
                cards,
                { opacity: 0, y: isDesktop ? 36 : 18, scale: isDesktop ? 0.96 : 0.98 },
                {
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  duration: isDesktop ? 0.74 : 0.55,
                  stagger: isDesktop ? 0.09 : 0.06,
                  ease: 'power4.out',
                  clearProps: 'transform,opacity',
                  scrollTrigger: {
                    trigger: sectionEl,
                    start: 'top 80%',
                    once: true,
                  },
                },
              );
            }

            const frames = sectionEl.querySelectorAll<HTMLElement>('.rl-showcase-frame, .rl-matrix-wrap');
            if (frames.length > 0) {
              gsap.fromTo(
                frames,
                isDesktop
                  ? { opacity: 0, y: 28, clipPath: 'inset(0 0 10% 0 round 14px)' }
                  : { opacity: 0, y: 18 },
                {
                  opacity: 1,
                  y: 0,
                  ...(isDesktop ? { clipPath: 'inset(0 0 0% 0 round 14px)' } : {}),
                  duration: isDesktop ? 0.85 : 0.6,
                  ease: 'expo.out',
                  clearProps: 'transform,opacity,clipPath',
                  scrollTrigger: {
                    trigger: sectionEl,
                    start: 'top 80%',
                    once: true,
                  },
                },
              );
            }
          });

          const footerCols = root.querySelectorAll<HTMLElement>('.rl-footer-col');
          if (footerCols.length > 0) {
            gsap.fromTo(
              footerCols,
              { opacity: 0, y: 18 },
              {
                opacity: 1,
                y: 0,
                duration: 0.65,
                stagger: staggerStep,
                ease: 'power3.out',
                clearProps: 'transform,opacity',
                scrollTrigger: {
                  trigger: '.rl-footer',
                  start: 'top 88%',
                  once: true,
                },
              },
            );
          }
        },
      );
    }, root);

    return () => {
      root.removeEventListener('click', handleAnchorClick);
      ctx.revert();
      mm.revert();
      gsap.ticker.remove(onTick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (reviewOpen) lenisRef.current?.stop();
    else lenisRef.current?.start();
  }, [reviewOpen]);

  return (
    <div ref={rootRef} className="rl-landing">
      <div className="rl-scroll-progress-track" aria-hidden="true">
        <div ref={progressRef} className="rl-scroll-progress" />
      </div>
      <Navbar onSignIn={onSignIn} onGetStarted={onGetStarted} />
      <main>
        <HeroSection onStartResearching={onGetStarted} onRateProject={() => setReviewOpen(true)} />
        <VisualResearchStory />
        <ResearchChallenges />
        <PlatformOverview />
        <ResearchTrends />
        <WorkflowSection />
        <ProductShowcase />
        <AcademicSources />
        <AudienceSection />
        <ResponsibleAISection />
        <TechnologyArchitecture />
        <FinalCTA onGetStarted={onGetStarted} />
        <FAQSection onGetStarted={onGetStarted} />
      </main>
      <Footer onSignIn={onSignIn} onCreateAccount={onGetStarted} onPrivacyPolicy={onPrivacyPolicy} onTermsOfService={onTermsOfService} />
      <ReviewDashboard open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
}
