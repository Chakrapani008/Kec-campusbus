export const IST_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const istDisplayDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const istTime12hFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istHourMinuteFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Return YYYY-MM-DD in Asia/Kolkata timezone. */
export function toIstDateString(date = new Date()) {
  return istDateFormatter.format(new Date(date));
}

/** Return formatted display date (e.g. "20 Dec 2026") in Asia/Kolkata timezone. */
export function formatIstDate(date) {
  if (!date) return '—';
  return istDisplayDateFormatter.format(new Date(date));
}

/** Return 12-hour IST time with AM/PM (e.g. "06:42 AM") or em dash when null. */
export function formatIstTime12h(date) {
  if (!date) return '—';
  return istTime12hFormatter.format(new Date(date));
}

/** Infer current shift in Asia/Kolkata ("morning" before 12:30 PM, otherwise "evening"). */
export function getCurrentIstShift(date = new Date()) {
  const parts = istHourMinuteFormatter.format(new Date(date)).split(':');
  const hour = Number(parts[0] || 0);
  const minute = Number(parts[1] || 0);
  return hour * 60 + minute < 12 * 60 + 30 ? 'morning' : 'evening';
}
