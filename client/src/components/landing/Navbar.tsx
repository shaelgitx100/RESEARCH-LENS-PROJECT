import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onSignIn: () => void;
  onGetStarted: () => void;
}

const navItems = [
  { label: 'Platform', href: '#platform' },
  { label: 'Features', href: '#showcase' },
  { label: 'Research Workflow', href: '#workflow' },
  { label: 'Data Sources', href: '#sources' },
  { label: 'About', href: '#responsible-ai' },
];

export function ResearchLensMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="7" stroke="#668BFF" strokeWidth="1.6" strokeOpacity="0.45" />
      <circle cx="15" cy="15" r="7.5" stroke="#A9B8FF" strokeWidth="1.8" />
      <circle cx="15" cy="15" r="2.8" fill="#35C6BD" />
      <path d="M20.5 20.5L26 26" stroke="#668BFF" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export default function Navbar({ onSignIn, onGetStarted }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHash, setActiveHash] = useState('#platform');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (href: string) => {
    setActiveHash(href);
    setMobileOpen(false);
  };

  return (
    <header className={`rl-nav${scrolled ? ' is-scrolled' : ''}`}>
      <div className="rl-container rl-nav-inner">
        <a href="#top" className="rl-brand" aria-label="ResearchLens home">
          <ResearchLensMark />
          <span>
            Research<span className="rl-brand-accent">Lens</span>
          </span>
        </a>

        <nav className="rl-nav-links" aria-label="Primary navigation">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`rl-nav-link${activeHash === item.href ? ' is-active' : ''}`}
              onClick={() => handleNavClick(item.href)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="rl-nav-actions">
          <button type="button" className="rl-btn rl-btn-ghost" onClick={onSignIn}>
            Sign In
          </button>
          <button type="button" className="rl-btn rl-btn-primary" onClick={onGetStarted}>
            Get Started
          </button>
        </div>

        <button
          type="button"
          className="rl-mobile-toggle"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className={`rl-mobile-drawer${mobileOpen ? ' is-open' : ''}`}>
        {navItems.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={`rl-nav-link${activeHash === item.href ? ' is-active' : ''}`}
            onClick={() => handleNavClick(item.href)}
          >
            {item.label}
          </a>
        ))}
        <div style={{ display: 'flex', gap: 10, paddingTop: 8 }}>
          <button type="button" className="rl-btn rl-btn-secondary" style={{ flex: 1 }} onClick={onSignIn}>
            Sign In
          </button>
          <button type="button" className="rl-btn rl-btn-primary" style={{ flex: 1 }} onClick={onGetStarted}>
            Get Started
          </button>
        </div>
      </div>
    </header>
  );
}
