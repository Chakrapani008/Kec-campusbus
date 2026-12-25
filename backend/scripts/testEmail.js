import { env } from '../config/env.js';
import { isSmtpConfigured, verifySmtpConnection, sendSmtpDiagnosticEmail } from '../services/emailService.js';

function getCliArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return '';
}

async function main() {
  console.log('[KEC CampusBus] Checking SMTP configuration...');
  console.log(
    `[KEC CampusBus] Host: ${env.smtp.host || '(missing)'} | Port: ${env.smtp.port} | Secure: ${env.smtp.secure}`
  );

  if (!isSmtpConfigured()) {
    console.error(
      '[KEC CampusBus] SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, and EMAIL_FROM in backend/.env.'
    );
    process.exit(1);
  }

  try {
    await verifySmtpConnection();
    console.log('[KEC CampusBus] SMTP connectivity and authentication verified.');
  } catch (err) {
    console.error('[KEC CampusBus] SMTP verification failed:', err?.message || 'Unknown error');
    process.exit(1);
  }

  const recipient = getCliArg('--to') || (process.env.TEST_EMAIL_TO || '').trim();
  if (!recipient) {
    console.log(
      '[KEC CampusBus] Verification complete. Pass --to <email> or set TEST_EMAIL_TO to send a test message.'
    );
    return;
  }

  try {
    const result = await sendSmtpDiagnosticEmail(recipient);
    console.log(
      `[KEC CampusBus] Test email delivered to ${recipient}. Message ID: ${result.messageId || 'n/a'}`
    );
  } catch (err) {
    console.error('[KEC CampusBus] Test email delivery failed:', err?.message || 'Unknown error');
    process.exit(1);
  }
}

main();
