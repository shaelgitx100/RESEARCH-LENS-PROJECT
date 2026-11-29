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
