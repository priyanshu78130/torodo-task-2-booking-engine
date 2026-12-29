// Prints every sample row, summarizes the date/place styles, and writes rows
// that cannot be normalized to output/unread-rows.csv.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { csvCell, parseCsv } from '../src/csv.js';
import { isCancelled, normalisePhone, parseDate, parsePitch, parseRecurrence, parseTimeRange } from '../src/register/parse.js';

const source = process.argv[2] || 'data/register-sample.csv';
const rows = parseCsv(readFileSync(source, 'utf8'));
const dateStyle = (value) => {
  const s = value.trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) return 'ISO YYYY-MM-DD';
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(s)) return 'numeric day-first (slash or hyphen)';
  if (/^\d{1,2}[ -]+[A-Za-z]+(?:[ -]+\d{2,4})?$/.test(s)) return 'day + month name';
  if (/^[A-Za-z]+[ -]+\d{1,2}(?:[ , -]+\d{2,4})?$/.test(s)) return 'month name + day';
  return 'unrecognized';
};
const dateFormats = new Map();
const places = new Map();
const unread = [];
for (const row of rows) {
  const fmt = dateStyle(row.date);
  dateFormats.set(fmt, (dateFormats.get(fmt) || 0) + 1);
  const place = row.venue.trim();
  places.set(place, (places.get(place) || 0) + 1);
  const date = parseDate(row.date);
  const recurrence = parseRecurrence(row.notes);
  const error = isCancelled(row.notes) ? null
    : (!date || recurrence === 'BAD') ? 'BAD_DATE'
      : !parseTimeRange(row.time) ? 'BAD_TIME'
        : !parsePitch(row.venue, row.court) ? 'UNKNOWN_PITCH'
          : !normalisePhone(row.phone) ? 'NEEDS_PHONE' : null;
  if (error) unread.push({ ...row, reason: error });
  console.log(JSON.stringify({ ...row, normalizedDate: date, normalizedPitch: parsePitch(row.venue, row.court), result: error || (isCancelled(row.notes) ? 'CANCELLED (readable)' : 'readable') }));
}
console.log(`total rows ${rows.length}`);
console.log('date formats:');
for (const [name, count] of dateFormats) console.log(`${name}: ${count}`);
console.log('venue/place spellings:');
for (const [name, count] of places) console.log(`${name}: ${count}`);
mkdirSync('output', { recursive: true });
const headers = [...Object.keys(rows[0]), 'reason'];
writeFileSync('output/unread-rows.csv', [headers.map(csvCell).join(','), ...unread.map((r) => headers.map((h) => csvCell(r[h])).join(','))].join('\n') + '\n');
console.log(`unread rows ${unread.length}; wrote output/unread-rows.csv`);
