import { useEffect, useRef } from 'react';
import AcademicSources from './AcademicSources';
import AudienceSection from './AudienceSection';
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
import './landing.css';

interface PublicLandingPageProps {
  onSignIn: () => void;
  onGetStarted: () => void;
  onPrivacyPolicy: () => void;
  onTermsOfService: () => void;
}

export default function PublicLandingPage({ onSignIn, onGetStarted, onPrivacyPolicy, onTermsOfService }: PublicLandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('.rl-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -40px 0px', threshold: 0.06 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="rl-landing">
      <Navbar onSignIn={onSignIn} onGetStarted={onGetStarted} />
      <main>
        <HeroSection onStartResearching={onGetStarted} />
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
      </main>
      <Footer onSignIn={onSignIn} onCreateAccount={onGetStarted} onPrivacyPolicy={onPrivacyPolicy} onTermsOfService={onTermsOfService} />
    </div>
  );
}
