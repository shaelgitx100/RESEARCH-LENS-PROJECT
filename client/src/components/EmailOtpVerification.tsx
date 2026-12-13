import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MailCheck, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

export interface EmailOtpAuthResult {
  token: string;
  user: any;
  message?: string;
}

interface EmailOtpVerificationProps {
  email: string;
  maskedEmail: string;
  initialExpiresAt: string;
  initialCooldownSeconds?: number;
  initialMessage?: string;
  onVerified: (auth: EmailOtpAuthResult) => void;
  onBack: () => void;
}

function formatSeconds(total: number): string {
  const clamped = Math.max(0, Math.floor(total));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function readJsonSafe(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text || `Request failed (${res.status})` };
  }
}

export default function EmailOtpVerification({
  email,
  maskedEmail,
  initialExpiresAt,
  initialCooldownSeconds = 60,
  initialMessage = '',
  onVerified,
  onBack,
}: EmailOtpVerificationProps) {
  const reduceMotion = useReducedMotion();
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [expiresAtMs, setExpiresAtMs] = useState<number>(() => new Date(initialExpiresAt).getTime());
  const [expiryRemaining, setExpiryRemaining] = useState<number>(() =>
    Math.max(0, Math.ceil((new Date(initialExpiresAt).getTime() - Date.now()) / 1000)),
  );
  const [resendCooldown, setResendCooldown] = useState<number>(Math.max(0, Math.ceil(initialCooldownSeconds)));
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(initialMessage);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastSubmittedCodeRef = useRef<string>('');

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    const tick = () => {
      setExpiryRemaining(Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000)));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAtMs]);

  const submitCode = async (code: string) => {
    if (!/^\d{6}$/.test(code) || busy || verifiedSuccess) return;
    if (lastSubmittedCodeRef.current === code) return;
    lastSubmittedCodeRef.current = code;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = await readJsonSafe(response);
      if (!response.ok) {
        lastSubmittedCodeRef.current = '';
        throw new Error(data?.error || 'Could not verify code.');
      }
      setVerifiedSuccess(true);
      setMessage(data?.message || 'Email verified! Signing you in…');
      await new Promise((resolve) => window.setTimeout(resolve, 420));
      onVerified(data as EmailOtpAuthResult);
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      lastSubmittedCodeRef.current = '';
      return;
    }

    // Handle multi-digit paste or autofill into a single cell
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      for (let i = 0; i < pasted.length; i += 1) {
        next[i] = pasted[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, pasted.length);
      inputRefs.current[focusIdx]?.focus();
      const joined = next.join('');
      if (joined.length === 6) void submitCode(joined);
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    lastSubmittedCodeRef.current = '';
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6) {
      void submitCode(joined);
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
        lastSubmittedCodeRef.current = '';
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        lastSubmittedCodeRef.current = '';
        inputRefs.current[index - 1]?.focus();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setDigits(next);
    lastSubmittedCodeRef.current = '';
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    if (pasted.length === 6) {
      void submitCode(pasted);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending || busy) return;
    setResending(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await readJsonSafe(response);
      if (!response.ok) {
        if (typeof data?.retryAfterSeconds === 'number') {
          setResendCooldown(data.retryAfterSeconds);
        }
        throw new Error(data?.error || 'Could not resend verification code.');
      }
      if (data?.expiresAt) {
        const nextExp = new Date(data.expiresAt).getTime();
        setExpiresAtMs(nextExp);
        setExpiryRemaining(Math.max(0, Math.ceil((nextExp - Date.now()) / 1000)));
      }
      setResendCooldown(typeof data?.cooldownSeconds === 'number' ? data.cooldownSeconds : 60);
      setDigits(['', '', '', '', '', '']);
      lastSubmittedCodeRef.current = '';
      setMessage(data?.message || 'A new 6-digit verification code has been sent.');
      inputRefs.current[0]?.focus();
    } catch (err: any) {
      setError(err?.message || 'Could not resend code.');
    } finally {
      setResending(false);
    }
  };

  const fullCode = digits.join('');

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(28, 200, 216, 0.12)',
            border: '1px solid rgba(28, 200, 216, 0.28)',
            color: '#6ee7b7',
          }}
        >
          {verifiedSuccess ? <CheckCircle2 size={20} /> : <MailCheck size={20} />}
        </div>
        <div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>Verification code sent to</div>
          <strong style={{ fontSize: 14 }}>{maskedEmail || email}</strong>
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
        We&apos;ve sent a 6-digit verification code to your email address. Enter it below to activate your account.
      </p>

      <div
        role="group"
        aria-label="6-digit verification code"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
          gap: 8,
          marginTop: 4,
        }}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            aria-label={`Verification code digit ${index + 1}`}
            value={digit}
            disabled={busy || verifiedSuccess}
            onChange={(e) => handleDigitChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            style={{
              height: 48,
              textAlign: 'center',
              fontSize: 20,
              fontWeight: 700,
              borderRadius: 10,
              border: digit ? '1px solid rgba(110, 231, 183, 0.65)' : '1px solid rgba(255, 255, 255, 0.14)',
              background: 'rgba(255, 255, 255, 0.04)',
              color: 'inherit',
              outline: 'none',
            }}
          />
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 12,
          color: expiryRemaining <= 60 ? '#fbbf24' : 'var(--muted)',
        }}
      >
        <span>
          {expiryRemaining > 0 ? `Code expires in ${formatSeconds(expiryRemaining)}` : 'Code expired — request a new one'}
        </span>
        <span>
          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Ready to resend'}
        </span>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}

      <motion.button
        type="button"
        className="button primary auth-submit"
        disabled={busy || verifiedSuccess || fullCode.length !== 6}
        onClick={() => void submitCode(fullCode)}
        whileHover={busy || verifiedSuccess || reduceMotion ? undefined : { y: -1, scale: 1.01 }}
        whileTap={busy || verifiedSuccess || reduceMotion ? undefined : { y: 1, scale: 0.99 }}
      >
        {verifiedSuccess ? 'Email Verified!' : busy ? 'Verifying…' : 'Verify Email'}
      </motion.button>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="auth-switch"
          disabled={resendCooldown > 0 || resending || busy || verifiedSuccess}
          onClick={() => void handleResend()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 0 }}
        >
          <RefreshCw size={13} />
          {resending
            ? 'Sending new code…'
            : resendCooldown > 0
              ? `Resend code (${resendCooldown}s)`
              : 'Resend verification code'}
        </button>

        <button
          type="button"
          className="auth-switch"
          disabled={busy || verifiedSuccess}
          onClick={onBack}
          style={{ marginTop: 0 }}
        >
          Change email
        </button>
      </div>
    </div>
  );
}
