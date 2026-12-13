import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { AppError } from '../Utils/AppError.js';

interface SendResetCodeOptions {
  to: string;
  code: string;
  recipientName?: string;
}

function createGmailTransporter() {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
  }
  const user = (process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').trim();

  if (!user || !pass) return null;

  const host = (process.env.SMTP_HOST || '').trim();
  if (host) {
    return nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

/**
 * Send a real-time 6-digit password reset verification code via Gmail SMTP
 * (or fallback webhook if configured).
 */
export async function sendPasswordResetCode({ to, code, recipientName }: SendResetCodeOptions): Promise<void> {
  const transporter = createGmailTransporter();

  if (transporter) {
    const fromAddress = (process.env.EMAIL_FROM || process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
    const greeting = recipientName ? `Hi ${recipientName},` : 'Hello,';

    await transporter.sendMail({
      from: fromAddress ? `"ResearchLens" <${fromAddress}>` : undefined,
      to,
      subject: `${code} is your ResearchLens password reset code`,
      text: [
        greeting,
        '',
        `Your ResearchLens password reset verification code is: ${code}`,
        '',
        'This code expires in 15 minutes. Enter it on the Reset Password screen to choose a new password.',
        '',
        'If you did not request a password reset, you can safely ignore this email.',
      ].join('\n'),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px 24px; background: #0f1715; color: #e5ede9; border-radius: 12px; border: 1px solid #243530;">
          <div style="font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: #6ee7b7; font-weight: 700; margin-bottom: 8px;">ResearchLens Security</div>
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #ffffff;">Password Reset Verification Code</h2>
          <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.55; color: #cbd5d0;">
            ${greeting}<br/>Use the 6-digit verification code below to reset your ResearchLens password.
          </p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; background: #162420; border: 1px solid #2d473f; border-radius: 10px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 0.25em; color: #34d399; font-family: monospace;">${code}</span>
          </div>
          <p style="margin: 0 0 10px; font-size: 13px; color: #9fb0a8;">
            This code will expire in <strong>15 minutes</strong>.
          </p>
          <p style="margin: 0; font-size: 12px; color: #788a82;">
            If you did not request this password reset, you can safely ignore this email.
          </p>
        </div>
      `,
    });
    return;
  }

  const webhook = process.env.PASSWORD_RESET_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        to,
        subject: `${code} is your ResearchLens password reset code`,
        text: `Your ResearchLens password reset verification code is: ${code} (valid for 15 minutes).`,
        code,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new AppError(503, `Password reset delivery failed (${response.status}).`);
    return;
  }

  throw new AppError(
    503,
    'Gmail delivery is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.',
  );
}

interface SendRegistrationOtpOptions {
  to: string;
  code: string;
  recipientName?: string;
  expiryMinutes?: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildRegistrationOtpHtml(code: string, recipientName?: string, expiryMinutes = 10): string {
  const safeName = recipientName ? escapeHtml(recipientName.trim()) : '';
  const greeting = safeName ? `Hi ${safeName},` : 'Hello,';
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 32px 26px; background: #0c1412; color: #e6efeb; border-radius: 14px; border: 1px solid #22352f;">
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 14px;">
        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #1cc8d8;"></span>
        <span style="font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #6ee7b7; font-weight: 700;">ResearchLens · Email Verification</span>
      </div>
      <h2 style="margin: 0 0 12px; font-size: 22px; color: #ffffff;">Verify Your ResearchLens Account</h2>
      <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.6; color: #c7d5cf;">
        ${greeting}<br/>
        An account registration was initiated for this email address. Enter the 6-digit verification code below to complete your sign-up and activate your ResearchLens workspace.
      </p>
      <div style="margin: 22px 0; padding: 18px 14px; text-align: center; background: #13221e; border: 1px solid #2a473e; border-radius: 12px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: #8cb3a4; margin-bottom: 8px;">Verification Code</div>
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 0.28em; color: #6ee7b7; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(code)}</span>
      </div>
      <p style="margin: 0 0 10px; font-size: 13px; color: #a7bab1;">
        This code expires in <strong>${expiryMinutes} minutes</strong> and can only be used once.
      </p>
      <p style="margin: 0; font-size: 12px; color: #758880;">
        If you did not create a ResearchLens account, you can safely ignore this email—no account will be activated without verification.
      </p>
    </div>
  `;
}

/**
 * Send a 6-digit email verification OTP for pending ResearchLens registration.
 * Uses Resend (RESEND_API_KEY) first, falling back to Gmail/SMTP or webhook.
 */
export async function sendRegistrationOtpEmail({
  to,
  code,
  recipientName,
  expiryMinutes = 10,
}: SendRegistrationOtpOptions): Promise<void> {
  if (!process.env.RESEND_API_KEY && !process.env.GMAIL_USER && !process.env.SMTP_USER) {
    loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
  }

  const subject = 'Verify Your ResearchLens Account';
  const greeting = recipientName ? `Hi ${recipientName.trim()},` : 'Hello,';
  const text = [
    greeting,
    '',
    `Your ResearchLens verification code is: ${code}`,
    '',
    `This code expires in ${expiryMinutes} minutes and can only be used once.`,
    'If you did not initiate this registration, please ignore this email.',
  ].join('\n');
  const html = buildRegistrationOtpHtml(code, recipientName, expiryMinutes);

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const from = (process.env.EMAIL_FROM || 'ResearchLens <onboarding@resend.dev>').trim();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new AppError(503, `Email delivery failed (${response.status})${errBody ? `: ${errBody.slice(0, 140)}` : ''}`);
    }
    return;
  }

  const transporter = createGmailTransporter();
  if (transporter) {
    const fromAddress = (process.env.EMAIL_FROM || process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
    await transporter.sendMail({
      from: fromAddress ? `"ResearchLens" <${fromAddress}>` : undefined,
      to,
      subject,
      text,
      html,
    });
    return;
  }

  const webhook = process.env.PASSWORD_RESET_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to, subject, text, code }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new AppError(503, `Verification email delivery failed (${response.status}).`);
    return;
  }

  throw new AppError(
    503,
    'Email delivery is not configured. Set RESEND_API_KEY (recommended) or GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.',
  );
}
