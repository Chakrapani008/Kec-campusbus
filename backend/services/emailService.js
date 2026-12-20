import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let customTransporterOverride = null;

/** Allow tests to inject an isolated transport stub without touching production code paths. */
export function setEmailTransporterOverride(transporter) {
  customTransporterOverride = transporter;
}

export function isSmtpConfigured() {
  if (customTransporterOverride) return true;
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function createTransporter() {
  if (customTransporterOverride) {
    return customTransporterOverride;
  }
  if (!isSmtpConfigured()) {
    throw new Error('SMTP service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.');
  }
  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

export function buildPasswordResetEmailContent({ userName, resetToken, resetLink }) {
  const subject = 'KEC CampusBus – Password Reset Request';
  const text = [
    `Dear ${userName},`,
    '',
    'We received a request to reset your KEC CampusBus password.',
    '',
    'Your password reset token is:',
    '',
    resetToken,
    '',
    'You can also reset your password using the link below:',
    '',
    resetLink,
    '',
    'This token is valid for 30 minutes and can only be used once.',
    '',
    'If you did not request a password reset, please ignore this email.',
    '',
    'Regards,',
    'KEC CampusBus',
    'Transport Management System',
  ].join('\n');

  return { subject, text };
}

export async function sendPasswordResetEmail({ toEmail, userName, resetToken }) {
  const baseUrl = env.frontendUrl.replace(/\/$/, '');
  const resetLink = `${baseUrl}/forgot-password?token=${encodeURIComponent(resetToken)}`;
  const { subject, text } = buildPasswordResetEmailContent({
    userName: userName || 'User',
    resetToken,
    resetLink,
  });

  const transporter = createTransporter();
  const fromAddress = env.smtp.from || env.smtp.user || 'no-reply@kongu.edu';

  const info = await transporter.sendMail({
    from: fromAddress,
    to: toEmail,
    subject,
    text,
  });

  return {
    messageId: info?.messageId || null,
    accepted: info?.accepted || [],
  };
}
