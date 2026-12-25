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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTransporter() {
  if (customTransporterOverride) {
    return customTransporterOverride;
  }
  if (!isSmtpConfigured()) {
    throw new Error('SMTP service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.');
  }

  const isSecure = env.smtp.port === 465 ? true : Boolean(env.smtp.secure);

  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: isSecure,
    requireTLS: !isSecure && env.smtp.port === 587,
    tls: {
      rejectUnauthorized: true,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

export async function verifySmtpConnection() {
  const transporter = createTransporter();
  if (typeof transporter.verify === 'function') {
    await transporter.verify();
  }
  return true;
}

export function buildPasswordResetEmailContent({ userName, resetToken, resetLink }) {
  const subject = 'KEC CampusBus – Password Reset Request';
  const safeName = userName || 'User';

  const text = [
    `Dear ${safeName},`,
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
    'Kongu Engineering College',
    'Transport Management System',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#FAFBF1;font-family:Arial,Helvetica,sans-serif;color:#111111;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;margin:0 auto;background:#FFFFFF;border:3px solid #111111;border-radius:12px;box-shadow:6px 8px 0 #111111;">
    <tr>
      <td style="background:#FFDF00;padding:18px 24px;border-bottom:3px solid #111111;border-radius:9px 9px 0 0;">
        <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#111111;">
          Kongu Engineering CampusBus
        </div>
        <div style="font-size:12px;font-weight:700;color:#111111;margin-top:4px;">
          Password Reset Request
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 14px;font-size:15px;font-weight:700;">Dear ${escapeHtml(safeName)},</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">
          We received a request to reset your KEC CampusBus password.
        </p>
        <p style="margin:0 0 8px;font-size:13px;font-weight:700;text-transform:uppercase;">
          Your password reset token is:
        </p>
        <div style="background:#FAFBF1;border:2.5px solid #111111;border-radius:8px;padding:12px 16px;font-family:monospace;font-size:15px;font-weight:800;letter-spacing:0.04em;word-break:break-all;margin-bottom:20px;">
          ${escapeHtml(resetToken)}
        </div>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">
          You can also reset your password using the button below:
        </p>
        <div style="margin:0 0 22px;">
          <a href="${escapeHtml(resetLink)}" style="display:inline-block;background:#FFDF00;color:#111111;text-decoration:none;font-weight:800;font-size:14px;padding:12px 22px;border:3px solid #111111;border-radius:8px;box-shadow:3px 4px 0 #111111;">
            Reset My Password
          </a>
        </div>
        <p style="margin:0 0 10px;font-size:13px;font-weight:700;">
          This token is valid for 30 minutes and can only be used once.
        </p>
        <p style="margin:0 0 18px;font-size:13px;color:#444444;">
          If you did not request a password reset, please ignore this email.
        </p>
        <div style="border-top:2px solid #111111;padding-top:14px;font-size:13px;line-height:1.45;">
          <strong>Regards,</strong><br />
          KEC CampusBus<br />
          Kongu Engineering College<br />
          Transport Management System
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export async function sendPasswordResetEmail({ toEmail, userName, resetToken }) {
  const baseUrl = env.frontendUrl.replace(/\/$/, '');
  const resetLink = `${baseUrl}/forgot-password?token=${encodeURIComponent(resetToken)}`;
  const { subject, text, html } = buildPasswordResetEmailContent({
    userName: userName || 'User',
    resetToken,
    resetLink,
  });

  const transporter = createTransporter();
  if (typeof transporter.verify === 'function') {
    await transporter.verify();
  }
  const rawFrom = env.smtp.from || env.smtp.user || 'no-reply@kongu.edu';
  const fromAddress = rawFrom.includes('<') ? rawFrom : `KEC CampusBus <${rawFrom}>`;

  const info = await transporter.sendMail({
    from: fromAddress,
    to: toEmail,
    subject,
    text,
    html,
  });

  return {
    messageId: info?.messageId || null,
    accepted: info?.accepted || [],
  };
}

export async function sendSmtpDiagnosticEmail(toEmail) {
  const transporter = createTransporter();
  if (typeof transporter.verify === 'function') {
    await transporter.verify();
  }
  const rawFrom = env.smtp.from || env.smtp.user;
  const fromAddress = rawFrom.includes('<') ? rawFrom : `KEC CampusBus <${rawFrom}>`;
  const info = await transporter.sendMail({
    from: fromAddress,
    to: toEmail,
    subject: 'KEC CampusBus – SMTP Configuration Test',
    text: 'Your KEC CampusBus SMTP email configuration is verified and working properly.',
    html: '<p>Your <strong>KEC CampusBus</strong> SMTP email configuration is verified and working properly.</p>',
  });

  return {
    messageId: info?.messageId || null,
    accepted: info?.accepted || [],
  };
}
