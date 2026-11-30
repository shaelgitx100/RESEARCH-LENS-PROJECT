import { ResearchLensMark } from './Navbar';

interface FooterProps {
  onSignIn: () => void;
  onCreateAccount: () => void;
}

export default function Footer({ onSignIn, onCreateAccount }: FooterProps) {
  const year = new Date().getFullYear();

  return (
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
            <span className="rl-footer-link" style={{ cursor: 'default' }}>Privacy Policy</span>
            <span className="rl-footer-link" style={{ cursor: 'default' }}>Terms of Service</span>
            <span className="rl-footer-link" style={{ cursor: 'default' }}>Contact</span>
          </div>
        </div>

        <div className="rl-footer-bottom">
          <span>&copy; {year} ResearchLens. All rights reserved.</span>
          <span>From academic literature to research intelligence.</span>
        </div>
      </div>
    </footer>
  );
}
