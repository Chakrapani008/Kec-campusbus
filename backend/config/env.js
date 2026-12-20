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
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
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
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    user: (process.env.SMTP_USER || '').trim(),
    pass: process.env.SMTP_PASS || '',
    from: (process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim(),
  },
};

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
