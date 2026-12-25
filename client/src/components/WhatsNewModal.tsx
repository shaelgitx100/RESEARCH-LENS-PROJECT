import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bug, Palette, Sparkles, X } from 'lucide-react';
import './whats-new.css';

type UpdateCategory = 'all' | 'feature' | 'fix' | 'ui';

interface ChangelogEntry {
  id: string;
  category: Exclude<UpdateCategory, 'all'>;
  date: string;
  title: string;
  description: string;
}

const LATEST_VERSION = '2026-12-26';
const STORAGE_KEY = 'researchlens-whats-new-seen';

const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: 'seasonal-navbar-engine',
    category: 'feature',
    date: 'Dec 26, 2026',
    title: 'Navbar Seasonal Effect Engine (5 Animated Seasons)',
    description:
      'Added live Canvas & SVG seasonal animations along the navbar for Winter, Spring, Summer (with dark-mode fireflies), Rainy, and Autumn — complete with bottom accumulation, animated miniature builds, clearing effects, auto-detection, manual switcher, and On/Off toggle.',
  },
  {
    id: 'ambient-sound-mixer',
    category: 'feature',
    date: 'Dec 26, 2026',
    title: 'Multi-Layer Natural Ambient Sound Mixer',
    description:
      'Built a zero-dependency Web Audio mixer with individual toggle switches so you can layer Wild Forest (bird chirping, owls & wildlife), Thunderstorm (rain & rolling thunder), Rain, Ocean Waves, Campfire, Night Crickets, Soft Wind, and Spring Breeze with a master volume slider.',
  },
  {
    id: 'notification-panel-redesign',
    category: 'ui',
    date: 'Dec 26, 2026',
    title: 'Frosted Notification Panel, Paper Clusters & Bell Swing',
    description:
      'Redesigned the notification panel with sleek frosted glass, visible gaps between individual paper tiles, platform & date pills grouped by source cluster, mobile responsiveness, and a damped 400ms top-pivoted pendulum bell swing on hover or new alerts.',
  },
  {
    id: 'visual-extraction-vercel-fix',
    category: 'fix',
    date: 'Dec 25, 2026',
    title: 'Fixed Blank Diagrams, Charts & Figures on Vercel',
    description:
      'Added range-enabled PDF streaming (2 MB chunks under Vercel’s 4.5 MB limit) and an automatic browser-side pdfjs-dist renderer + bounding-box cropper so extracted visuals, charts, and diagrams display reliably on both local and Vercel.',
  },
  {
    id: 'whats-new-portal-theme-size',
    category: 'fix',
    date: 'Dec 24, 2026',
    title: 'Frosted What’s New Modal, Tab Alignment & Theme Toggle',
    description:
      'Portaled the What’s New dialog outside the topbar to eliminate clipping, added frosted Gaussian blur styling, fixed filter tab alignment, and tuned the navbar theme toggle size and button spacing for local and Vercel.',
  },
  {
    id: 'animated-metric-icons',
    category: 'ui',
    date: 'Dec 2026',
    title: 'Animated Dashboard Metric Icons & Hover Effects',
    description:
      'All four Research Dashboard card icons (Papers collected, Research projects, Research gaps, Research questions) now feature custom staggered draw animations, subtle cyan glows, and tactile hover replays.',
  },
  {
    id: 'folder-hover-fix',
    category: 'fix',
    date: 'Dec 2026',
    title: 'Fixed Research Projects Icon Disappearing on Hover',
    description:
      'Resolved a CSS stroke-dashoffset conflict that temporarily collapsed the folder icon into a dot when hovering the Research projects card.',
  },
  {
    id: 'theme-toggle-and-particles',
    category: 'ui',
    date: 'Dec 2026',
    title: 'Cyber Dark / Light Theme Toggle & Hero Particles',
    description:
      'Added a circular sun/moon theme switcher in the navbar with floating moon and spinning sun animations, plus theme-matched rising glowing orbs in the Research dashboard header.',
  },
  {
    id: 'admin-moderation',
    category: 'feature',
    date: 'Dec 2026',
    title: 'Admin Moderation: Ban, Kick Out & Report Users',
    description:
      'Administrators can now immediately terminate active user sessions, permanently ban/unban accounts with reasons, and file severity-tagged moderation reports directly from the Admin Panel.',
  },
  {
    id: 'quiz-assessment-module',
    category: 'feature',
    date: 'Dec 2026',
    title: 'Quiz & Assessment Module (Fixed 80% Pass Mark)',
    description:
      'Generate 10 paper-grounded AI questions from any saved paper with single-select, multi-select, true/false, and reasoning types, retake history, answer review, animated glow borders, and options to clear or reset previous scores.',
  },
  {
    id: 'landing-faq-section',
    category: 'feature',
    date: 'Dec 2026',
    title: 'Interactive Landing Page FAQ & Ambient Active Glow',
    description:
      'Added the 8-question ResearchLens FAQ with live search, category navigation, typewriter heading animation, staggered scroll entrance, and ambient blue-violet glow on expanded items.',
  },
  {
    id: 'pdf-pipeline-hardening',
    category: 'fix',
    date: 'Dec 2026',
    title: 'PDF Upload, 80-Character Readiness & Extraction Job Fixes',
    description:
      'Hardened direct Vercel Blob uploads with lightweight magic-byte verification, abort cleanup, shared text readiness checks, a Retry Extraction action, and fixed job-state fallthrough during retries.',
  },
  {
    id: 'recent-releases-pdf-download',
    category: 'fix',
    date: 'Dec 2026',
    title: 'Improved Direct PDF Downloads in Recent Releases',
    description:
      'Expanded open-access mirror resolution across OpenAlex, Unpaywall, Semantic Scholar, and Europe PMC with browser-compatible headers and direct publisher URL rewrites.',
  },
  {
    id: 'ui-readability-polish',
    category: 'ui',
    date: 'Dec 2026',
    title: 'Wider Sidebar, Bolder Menu Icon & Larger Paper Names',
    description:
      'Increased navigation sidebar width and font sizes, made hamburger menu icons bolder, enlarged paper titles in Literature Library & Paper Analysis, and added click-outside close for the notification panel.',
  },
];

const CATEGORY_LABEL: Record<Exclude<UpdateCategory, 'all'>, string> = {
  feature: 'New Feature',
  fix: 'Bug Fix',
  ui: 'UI & Design',
};

interface WhatsNewButtonProps {
  theme?: string;
}

export default function WhatsNewButton({ theme = 'cyber' }: WhatsNewButtonProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<UpdateCategory>('all');
  const [hasUnread, setHasUnread] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== LATEST_VERSION;
    } catch {
      return true;
    }
  });

  const handleOpen = () => {
    setOpen(true);
    setHasUnread(false);
    try {
      localStorage.setItem(STORAGE_KEY, LATEST_VERSION);
    } catch {
      // Non-fatal if storage is blocked.
    }
  };

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const visibleEntries =
    filter === 'all'
      ? CHANGELOG_ENTRIES
      : CHANGELOG_ENTRIES.filter((entry) => entry.category === filter);

  const modalContent = open ? (
    <div
      className={`rl-wn-overlay rl-wn-theme-${theme}`}
      onMouseDown={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rl-wn-dialog-title"
    >
      <div className="rl-wn-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="rl-wn-header">
          <div>
            <div className="rl-wn-kicker">CHANGELOG &amp; FIXES</div>
            <h2 id="rl-wn-dialog-title" className="rl-wn-title">
              What&apos;s new in ResearchLens
            </h2>
            <p className="rl-wn-subtitle">
              Latest features, bug fixes, and visual upgrades recorded here.
            </p>
          </div>
          <button
            type="button"
            className="rl-wn-close"
            onClick={() => setOpen(false)}
            aria-label="Close what's new"
          >
            <X size={16} />
          </button>
        </div>

        <div className="rl-wn-tabs" role="tablist" aria-label="Filter updates">
          {([
            ['all', `All (${CHANGELOG_ENTRIES.length})`],
            ['feature', 'New Features'],
            ['fix', 'Bug Fixes'],
            ['ui', 'UI & Design'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`rl-wn-tab${filter === key ? ' is-active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="rl-wn-body">
          {visibleEntries.map((entry) => (
            <article className="rl-wn-item" key={entry.id}>
              <div className="rl-wn-item-head">
                <span className={`rl-wn-badge is-${entry.category}`}>
                  {entry.category === 'feature' && <Sparkles size={11} aria-hidden="true" />}
                  {entry.category === 'fix' && <Bug size={11} aria-hidden="true" />}
                  {entry.category === 'ui' && <Palette size={11} aria-hidden="true" />}
                  {CATEGORY_LABEL[entry.category]}
                </span>
                <span className="rl-wn-date">{entry.date}</span>
              </div>
              <h3>{entry.title}</h3>
              <p>{entry.description}</p>
            </article>
          ))}
        </div>

        <div className="rl-wn-footer">
          <span>ResearchLens release log · {LATEST_VERSION}</span>
          <button
            type="button"
            className="rl-wn-done"
            onClick={() => setOpen(false)}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className="rl-wn-trigger"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="What's new in ResearchLens"
      >
        <Sparkles size={14} aria-hidden="true" />
        <span className="rl-wn-trigger-label">what&apos;s new!</span>
        {hasUnread && <span className="rl-wn-dot" aria-hidden="true" />}
      </button>

      {modalContent && typeof document !== 'undefined'
        ? createPortal(modalContent, document.body)
        : null}
    </>
  );
}
