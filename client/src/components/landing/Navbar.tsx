import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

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
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);

      const sectionIds = navItems.map((item) => item.href.slice(1));
      const viewportMid = window.innerHeight * 0.35;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= viewportMid) {
          setActiveHash(`#${sectionIds[i]}`);
          break;
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (href: string) => {
    setActiveHash(href);
    setMobileOpen(false);
  };

  return (
    <motion.header
      className={`rl-nav${scrolled ? ' is-scrolled' : ''}`}
      initial={reducedMotion ? false : { opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
    >
      <div className="rl-container rl-nav-inner">
        <motion.a
          href="#top"
          className="rl-brand rl-brand-animated"
          aria-label="ResearchLens home"
          initial={reducedMotion ? false : { opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
        >
          <ResearchLensMark size={28} />
          <span className="rl-brand-wordmark">
            research<span className="rl-brand-accent">lens</span>
          </span>
        </motion.a>

        <nav className="rl-nav-links" aria-label="Primary navigation">
          {navItems.map((item, idx) => (
            <motion.a
              key={item.href}
              href={item.href}
              className={`rl-nav-link${activeHash === item.href ? ' is-active' : ''}`}
              onClick={() => handleNavClick(item.href)}
              initial={reducedMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14 + idx * 0.05, ease: EASE_OUT_EXPO }}
            >
              {item.label}
            </motion.a>
          ))}
        </nav>

        <motion.div
          className="rl-nav-actions"
          initial={reducedMotion ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.38, ease: EASE_OUT_EXPO }}
        >
          <motion.button
            type="button"
            className="rl-btn rl-btn-ghost"
            onClick={onSignIn}
            whileHover={reducedMotion ? undefined : { scale: 1.02 }}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.18 }}
          >
            Sign In
          </motion.button>
          <motion.button
            type="button"
            className="rl-btn rl-btn-primary"
            onClick={onGetStarted}
            whileHover={reducedMotion ? undefined : { scale: 1.025, y: -1 }}
            whileTap={reducedMotion ? undefined : { scale: 0.975 }}
            transition={{ duration: 0.18 }}
          >
            Get Started
          </motion.button>
        </motion.div>

        <button
          type="button"
          className="rl-mobile-toggle"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={21} strokeWidth={2.5} /> : <Menu size={22} strokeWidth={2.75} />}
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
    </motion.header>
  );
}
