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

export function ResearchLensMark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="rl-brand-mark"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="rl-brand-sq rl-sq-1" />
      <span className="rl-brand-sq rl-sq-2" />
      <span className="rl-brand-sq rl-sq-3" />
      <span className="rl-brand-sq rl-sq-4" />
    </span>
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
        <a href="#top" className="rl-brand rl-brand-animated" aria-label="ResearchLens home">
          <ResearchLensMark size={28} />
          <span className="rl-brand-wordmark">
            research<span className="rl-brand-accent">lens</span>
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
