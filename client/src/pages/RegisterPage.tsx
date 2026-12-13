import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import SideTopographicBackground from '../components/SideTopographicBackground';
import EmailOtpVerification from '../components/EmailOtpVerification';

export default function RegisterPage() {
  const cardRef = useRef<HTMLElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingOtp, setPendingOtp] = useState<{
    email: string;
    maskedEmail: string;
    expiresAt: string;
    cooldownSeconds: number;
    message?: string;
  } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Could not create account.');
      if (data?.pendingVerification) {
        setPendingOtp({
          email: data.email || email.trim().toLowerCase(),
          maskedEmail: data.maskedEmail || email.trim(),
          expiresAt: data.expiresAt,
          cooldownSeconds: typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 60,
          message: data.message,
        });
        return;
      }
      localStorage.setItem('researchlens-auth', JSON.stringify(data));
      window.location.assign('/');
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <SideTopographicBackground cardRef={cardRef} />
      <section ref={cardRef} className="auth-card">
        <div className="section-kicker">START YOUR RESEARCH WORKSPACE</div>
        <h1>{pendingOtp ? 'Verify Your Email' : 'Create an account'}</h1>
        {pendingOtp ? (
          <EmailOtpVerification
            email={pendingOtp.email}
            maskedEmail={pendingOtp.maskedEmail}
            initialExpiresAt={pendingOtp.expiresAt}
            initialCooldownSeconds={pendingOtp.cooldownSeconds}
            initialMessage={pendingOtp.message}
            onVerified={(authData) => {
              localStorage.setItem('researchlens-auth', JSON.stringify(authData));
              window.location.assign('/');
            }}
            onBack={() => {
              setPendingOtp(null);
              setError('');
            }}
          />
        ) : (
          <>
            <p>Save papers, projects, and analysis in your private workspace.</p>
            <form onSubmit={submit}>
              <label className="form-label">
                Name
                <input required autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="form-label">
                Email
                <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label className="form-label">
                Password
                <input required type="password" minLength={10} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              {error && <div className="alert" role="alert">{error}</div>}
              <button className="button primary auth-submit" disabled={loading}>
                {loading ? 'Sending code…' : 'Create account'} <ArrowRight size={15} />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
