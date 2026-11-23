import nodemailer from 'nodemailer';

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = (process.env.SMTP_SECURE || '').toLowerCase() === 'true';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error('Password reset SMTP is not configured.');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: user,
    to,
    subject: 'Reset your ResearchLens password',
    text: `Reset your password: ${resetUrl}`,
    html: `
      <p>Reset your ResearchLens password by opening the link below:</p>
      <p><a href="${resetUrl}">Reset password</a></p>
      <p>This link expires in 15 minutes.</p>
    `,
  });
}
