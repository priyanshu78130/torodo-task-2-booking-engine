// Reading the messy cells of the desk register. Rules: docs/register-import-rules.md, section 3.
// Every function returns null (or false) when the text cannot be read. None of them throw.
// The examples in test/parse.test.js show exactly what each function must return.
export { normalisePhone } from '../phone.js';

/**
 * Rule 3.1. Returns 'YYYY-MM-DD' or null.
 * '19/12/2026', '19/12/26', '19-12-2026', '2026-12-19', '19 Dec', 'Dec 19', '19-Dec-26' -> '2026-12-19'
 * The day always comes first in number dates. No year: December is 2026, January is 2027.
 */
export function parseDate(text) {
  if (typeof text !== 'string') return null;
  const s = text.trim();
  const months = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
    jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
  const make = (y, m, d) => {
    if (y < 100) y += 2000;
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dt = new Date(`${iso}T00:00:00Z`);
    return Number.isFinite(dt.getTime()) && dt.toISOString().slice(0, 10) === iso ? iso : null;
  };
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return make(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(s))) return make(+m[3], +m[2], +m[1]);
  const monthPattern = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const dayFirst = new RegExp(`^(\\d{1,2})[ -]+${monthPattern}(?:[ -]+(\\d{2}|\\d{4}))?$`, 'i');
  const monthFirst = new RegExp(`^${monthPattern}[ -]+(\\d{1,2})(?:[ , -]+(\\d{2}|\\d{4}))?$`, 'i');
  if ((m = dayFirst.exec(s))) {
    const mon = months[m[2].toLowerCase()]; const year = m[3] ? +m[3] : (mon === 12 ? 2026 : mon === 1 ? 2027 : NaN);
    return Number.isFinite(year) ? make(year, mon, +m[1]) : null;
  }
  if ((m = monthFirst.exec(s))) {
    const mon = months[m[1].toLowerCase()]; const year = m[3] ? +m[3] : (mon === 12 ? 2026 : mon === 1 ? 2027 : NaN);
    return Number.isFinite(year) ? make(year, mon, +m[2]) : null;
  }
  return null;
}

/**
 * Rule 3.2. Returns the start hours of the one-hour slots, or null.
 * '6-7 pm' -> [18], '7 to 9 PM' -> [19, 20], '11pm-12am' -> [23], '18:00-20:00' -> [18, 19],
 * '7-8' -> [7] (no am/pm means the 24-hour clock), '6 pm' -> [18] (one hour).
 */
export function parseTimeRange(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim().toLowerCase().replace(/\bnoon\b/g, 'pm');
  const sideRe = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/;
  const parseSide = (v, mer, isEnd) => {
    const m = sideRe.exec(v.trim());
    if (!m || (m[2] && m[2] !== '00')) return null;
    let h = +m[1];
    if (mer) { if (h < 1 || h > 12) return null; h = h % 12 + (mer === 'pm' ? 12 : 0); if (isEnd && h === 0) h = 24; }
    else if (h > 24) return null;
    return h;
  };
  let sides = s.split(/\s*(?:-|–|—|\bto\b)\s*/);
  if (sides.length > 2 || !sides[0]) return null;
  let startText = sides[0], endText = sides[1] ?? null;
  const a = sideRe.exec(startText.trim());
  if (!a) return null;
  if (!endText) {
    const h = parseSide(startText, a[3], false);
    return h === null || h >= 24 ? null : [h];
  }
  const b = sideRe.exec(endText.trim());
  if (!b) return null;
  let am = a[3], bm = b[3];
  let start, end;
  if (!am && !bm) { start = parseSide(startText, null, false); end = parseSide(endText, null, true); }
  else if (am && bm) { start = parseSide(startText, am, false); end = parseSide(endText, bm, true); }
  else if (bm) {
    end = parseSide(endText, bm, true);
    start = parseSide(startText, bm, false);
    if (start !== null && start >= end) start = parseSide(startText, bm === 'pm' ? 'am' : 'pm', false);
  } else {
    start = parseSide(startText, am, false);
    end = parseSide(endText, am, true);
  }
  if (start === null || end === null || start >= end || end > 24 || end - start > 3) return null;
  return Array.from({ length: end - start }, (_, i) => start + i);
}

/** Rule 3.3. ('Vijay Nagar', 'box-1') -> 'VN-C1'. Null for an unknown venue or court. */
export function parsePitch(venueText, courtText) {
  const norm = (x) => String(x ?? '').toLowerCase().replace(/[\s._-]/g, '');
  const venue = norm(venueText), court = norm(courtText);
  if (['vn', 'vijaynagar'].includes(venue)) {
    if (['box1', 'b1', 'c1', 'cricket1', 'cricketbox1'].includes(court)) return 'VN-C1';
    if (['box2', 'b2', 'c2', 'cricket2', 'cricketbox2'].includes(court)) return 'VN-C2';
  }
  if (venue === 'rau') {
    if (['cricket', 'box', 'c1', 'cricketbox', 'boxcricket'].includes(court)) return 'RAU-C1';
    if (['football', 'fb', 'futsal', '5s', '5aside', 'f1'].includes(court)) return 'RAU-F1';
  }
  if (['pl', 'palasia'].includes(venue) && ['', 'rooftop', 'terrace', 'football', 'f1', 'fb'].includes(court)) return 'PL-F1';
  return null;
}

/** Rule 3.5. True for 'cancelled', 'CXL', 'shifted to 24 Dec'. False for 'shifted from 19th'. */
export function isCancelled(notes) {
  return /\bcancel\w*\b|\bcxl\b|\bshifted\s+to\b/i.test(String(notes ?? ''));
}

/**
 * Rule 3.6. 'every Tue & Thu till 28 Jan' -> { days: ['Tue', 'Thu'], until: '2027-01-28' }.
 * null when the note has no every/weekly phrase; the text 'BAD' when it has one that cannot be read.
 */
export function parseRecurrence(notes) {
  const s = String(notes ?? '');
  if (!/\b(?:every|weekly)\b/i.test(s)) return null;
  const m = /\b(?:every|weekly)\s+(.+?)\s+\btill\s+(.+?)(?=$|[.;])/i.exec(s);
  if (!m) return 'BAD';
  const names = { mon: 'Mon', tue: 'Tue', tues: 'Tue', wed: 'Wed', thu: 'Thu', thur: 'Thu', thurs: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const pieces = m[1].trim().split(/[\s,&/]+|\band\b/i).filter(Boolean);
  const days = pieces.map((p) => names[p.toLowerCase()]);
  const until = parseDate(m[2].trim());
  return days.length && days.every(Boolean) && until ? { days: [...new Set(days)], until } : 'BAD';
}

/**
 * Rule 3.7. Returns { kind: 'full' | 'advance' | 'none', paise }.
 * 'Y', 'paid', 'PAID (UPI)' -> full; 'adv 500', '₹300 adv' -> advance (50000 / 30000 paise); anything else -> none.
 */
export function parsePaid(text) {
  const s = String(text ?? '').trim().toLowerCase();
  const adv = /(?:\badv(?:ance)?\b\s*(?:rs\.?\s*)?₹?\s*([\d,]+)|₹\s*([\d,]+)\s*\badv(?:ance)?\b)/i.exec(s);
  if (adv) return { kind: 'advance', paise: Number((adv[1] ?? adv[2]).replaceAll(',', '')) * 100 };
  if (/^(?:y\w*|yes|paid|full|done)\b/i.test(s)) return { kind: 'full', paise: 0 };
  return { kind: 'none', paise: 0 };
}
