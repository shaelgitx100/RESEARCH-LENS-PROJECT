import { useEffect, useState } from 'react';
import { ArrowUp, ArrowUpRight, Check, Copy, X } from 'lucide-react';
import { ResearchLensMark } from './Navbar';

interface FooterProps {
  onSignIn: () => void;
  onCreateAccount: () => void;
  onPrivacyPolicy: () => void;
  onTermsOfService: () => void;
}

function GmailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#0A66C2"
        d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
      />
    </svg>
  );
}

function PinterestIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#E60023"
        d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12.017 24c6.624 0 11.99-5.367 11.99-11.988C24.007 5.367 18.641 0 12.017 0z"
      />
    </svg>
  );
}

export default function Footer({ onSignIn, onCreateAccount, onPrivacyPolicy, onTermsOfService }: FooterProps) {
  const year = new Date().getFullYear();
  const [contactOpen, setContactOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (!contactOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContactOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contactOpen]);

  const copyEmail = async () => {
    await navigator.clipboard.writeText('mdshael10016@gmail.com');
    setCopiedEmail(true);
    window.setTimeout(() => setCopiedEmail(false), 1800);
  };

  return (
    <>
      <footer className="rl-footer">
        <div className="rl-container">
          <div className="rl-footer-grid">
            <div className="rl-footer-col">
              <a href="#top" className="rl-brand rl-brand-animated">
                <ResearchLensMark size={24} />
                <span className="rl-brand-wordmark">
                  research<span className="rl-brand-accent">lens</span>
                </span>
              </a>
              <p className="rl-lead" style={{ fontSize: '0.88rem', maxWidth: 320 }}>
                An AI-powered academic research intelligence platform connecting scholarly literature, structured analysis,
                and research discovery.
              </p>
            </div>

            <div className="rl-footer-col">
              <div className="rl-footer-title">Navigation</div>
              <a href="#platform" className="rl-footer-link">Platform</a>
              <a href="#showcase" className="rl-footer-link">Features</a>
              <a href="#workflow" className="rl-footer-link">Research Workflow</a>
              <a href="#sources" className="rl-footer-link">Data Sources</a>
              <a href="#responsible-ai" className="rl-footer-link">About</a>
            </div>

            <div className="rl-footer-col">
              <div className="rl-footer-title">Account</div>
              <button type="button" className="rl-footer-link" onClick={onSignIn}>
                Sign In
              </button>
              <button type="button" className="rl-footer-link" onClick={onCreateAccount}>
                Create Account
              </button>
            </div>

            <div className="rl-footer-col">
              <div className="rl-footer-title">Information</div>
              <button type="button" className="rl-footer-link" onClick={onPrivacyPolicy}>
                Privacy Policy
              </button>
              <button type="button" className="rl-footer-link" onClick={onTermsOfService}>
                Terms of Service
              </button>
              <button type="button" className="rl-footer-link" onClick={() => setContactOpen(true)}>
                Contact
              </button>
            </div>
          </div>

          <div className="rl-footer-bottom">
            <span>&copy; {year} ResearchLens. All rights reserved.</span>
            <span>From academic literature to research intelligence.</span>
            <a href="#top" className="rl-footer-top-link" aria-label="Back to top">
              Back to top <ArrowUp size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>

      {contactOpen && (
        <div
          className="rl-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rl-contact-title"
          onMouseDown={() => setContactOpen(false)}
        >
          <div className="rl-modal-card" onMouseDown={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <div className="rl-eyebrow" style={{ marginBottom: 6 }}>
                  <span className="rl-eyebrow-dot" aria-hidden="true" />
                  CONTACT RESEARCHLENS
                </div>
                <h2 id="rl-contact-title" className="rl-h3">
                  Connect with us
                </h2>
              </div>
              <button
                type="button"
                className="rl-btn rl-btn-ghost"
                style={{ padding: 6 }}
                aria-label="Close contact dialog"
                onClick={() => setContactOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="rl-contact-item">
              <a href="mailto:mdshael10016@gmail.com" className="rl-contact-left" style={{ color: 'inherit', textDecoration: 'none', flex: 1 }}>
                <span className="rl-contact-icon">
                  <GmailIcon />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--rl-text-muted)' }}>Our Official Email</div>
                  <strong style={{ fontSize: '0.9rem', wordBreak: 'break-all' }}>mdshael10016@gmail.com</strong>
                </div>
              </a>
              <button
                type="button"
                className="rl-btn rl-btn-secondary"
                style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                onClick={() => void copyEmail()}
                aria-label="Copy official email"
              >
                {copiedEmail ? <Check size={14} /> : <Copy size={14} />}
                {copiedEmail ? 'Copied' : 'Copy'}
              </button>
            </div>

            <a
              href="https://www.linkedin.com/in/md-nasiruddin-shael-b2a238398/"
              target="_blank"
              rel="noopener noreferrer"
              className="rl-contact-item"
            >
              <span className="rl-contact-left">
                <span className="rl-contact-icon">
                  <LinkedInIcon />
                </span>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--rl-text-muted)' }}>LinkedIn</div>
                  <strong style={{ fontSize: '0.9rem' }}>Md Nasiruddin Shael</strong>
                </div>
              </span>
              <ArrowUpRight size={16} color="var(--rl-text-muted)" />
            </a>

            <a
              href="https://www.pinterest.com/Nasir_Shael101/"
              target="_blank"
              rel="noopener noreferrer"
              className="rl-contact-item"
            >
              <span className="rl-contact-left">
                <span className="rl-contact-icon">
                  <PinterestIcon />
                </span>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--rl-text-muted)' }}>Pinterest</div>
                  <strong style={{ fontSize: '0.9rem' }}>@Nasir_Shael101</strong>
                </div>
              </span>
              <ArrowUpRight size={16} color="var(--rl-text-muted)" />
            </a>
          </div>
        </div>
      )}
    </>
  );
}
