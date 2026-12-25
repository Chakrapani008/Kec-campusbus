import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/kec_campusbus',
  jwtSecret: process.env.JWT_SECRET || 'kec_campusbus_dev_secret_only_override_in_env',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  persistentSessionDays: Math.max(1, Number(process.env.PERSISTENT_SESSION_DAYS) || 30),
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  osrmBaseUrl: (process.env.OSRM_BASE_URL || '').trim(),
  adminEmail: process.env.ADMIN_EMAIL || 'admin@kongu.edu',
  adminPassword: process.env.ADMIN_PASSWORD || 'KecAdmin@2026',
  adminName: process.env.ADMIN_NAME || 'KEC Transport Admin',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').trim(),
  gpsStaleThresholdMs: Number(process.env.GPS_STALE_MS) || 120 * 1000,
  gpsRetentionSeconds:
    Number(process.env.GPS_RETENTION_SECONDS) > 0
      ? Number(process.env.GPS_RETENTION_SECONDS)
      : 86400,
  gpsHistoryIntervalSeconds:
    process.env.GPS_HISTORY_INTERVAL_SECONDS !== undefined &&
    Number(process.env.GPS_HISTORY_INTERVAL_SECONDS) >= 0
      ? Number(process.env.GPS_HISTORY_INTERVAL_SECONDS)
      : 10,
  gpsMaxAccuracyMeters:
    Number(process.env.GPS_MAX_ACCURACY_METERS) > 0
      ? Number(process.env.GPS_MAX_ACCURACY_METERS)
      : 500,
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
      : Number(process.env.SMTP_PORT) === 465,
    user: (process.env.SMTP_USER || '').trim(),
    pass: process.env.SMTP_PASS || '',
    from: (process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim(),
  },
};

export function validateStartupEnvironment() {
  const warnings = [];
  if (
    env.nodeEnv === 'production' &&
    env.jwtSecret === 'kec_campusbus_dev_secret_only_override_in_env'
  ) {
    warnings.push('JWT_SECRET is using the default development fallback in production.');
  }
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    warnings.push(
      'SMTP email credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured; password reset emails cannot be delivered until configured.'
    );
  }
  if (env.smtp.port === 465 && !env.smtp.secure) {
    warnings.push('SMTP_PORT is 465 but SMTP_SECURE is false; SSL/TLS typically requires SMTP_SECURE=true.');
  }
  if (env.smtp.port === 587 && env.smtp.secure) {
    warnings.push('SMTP_PORT is 587 but SMTP_SECURE is true; STARTTLS requires SMTP_SECURE=false.');
  }
  if (env.nodeEnv === 'production' && env.gpsRetentionSeconds < 86400) {
    warnings.push(
      `GPS_RETENTION_SECONDS is set to ${env.gpsRetentionSeconds}s in production; expected 86400s (24 hours).`
    );
  }
  return warnings;
}

const MOBILE_APP_ORIGINS = new Set([
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
]);

const TUNNEL_HOST_SUFFIXES = [
  '.devtunnels.ms',
  '.githubpreview.dev',
  '.ngrok-free.app',
  '.ngrok-free.dev',
  '.ngrok.io',
  '.trycloudflare.com',
  '.loca.lt',
];

function isPrivateLanHostname(hostname) {
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  const match172 = hostname.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match172) {
    const second = Number(match172[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/** Validate browser/WebView Origin headers for local, port-forwarded, mobile APK, and configured clients. */
export function isOriginAllowed(origin) {
  if (!origin) return true;
  if (env.clientOrigins.includes('*') || env.clientOrigins.includes(origin)) return true;
  if (MOBILE_APP_ORIGINS.has(origin)) return true;

  try {
    const { hostname } = new URL(origin);
    if (env.nodeEnv !== 'production') {
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
        return true;
      }
      if (isPrivateLanHostname(hostname)) {
        return true;
      }
      if (TUNNEL_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

export function corsOriginDelegate(origin, callback) {
  callback(null, isOriginAllowed(origin));
}
