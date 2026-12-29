// Imports the desk register into the bookings table. Rules: docs/register-import-rules.md.
import { clock } from '../clock.js';
import { parseCsv } from '../csv.js';
import { weekdayOf, daysBetween } from '../ist.js';
import { priceFor } from '../tariff.js';
import { getPitch, makeSlotId, openHoursOf } from '../venues.js';
import { isCancelled, normalisePhone, parseDate, parsePaid, parsePitch, parseRecurrence, parseTimeRange } from './parse.js';

export const GO_LIVE = '2026-12-15';
export const OUTCOMES = ['IMPORTED', 'DUPLICATE', 'CONFLICT_ONLINE', 'CONFLICT_REGISTER', 'PAST', 'CLOSED',
  'CANCELLED', 'BAD_DATE', 'BAD_TIME', 'UNKNOWN_PITCH', 'NEEDS_PHONE'];

/** Booking reference for a slot imported from a register row: RG-0412-20261219-18 (rule 4.5). */
export function refFor(rowNo, slotId) {
  const m = /^(.+)-(\d{4})-(\d{2})-(\d{2})-(\d{2})$/.exec(slotId);
  return `RG-${String(rowNo).padStart(4, '0')}-${m[2]}${m[3]}${m[4]}-${m[5]}`;
}

/** '2026-12-31' plus 1 day -> '2027-01-01'. */
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Imports the register CSV text and returns the report: one entry per line of
 * output/import-report.csv, sorted by row number (rule 6):
 *   { rowNo: 901, slotId: 'VN-C1-2026-12-19-18', outcome: 'IMPORTED', bookingRef: 'RG-0901-20261219-18', note: '' }
 * A row-level outcome (CANCELLED, BAD_DATE, ...) has slotId '' and bookingRef ''.
 *
 * Plan (sections 4 and 5 of the rules):
 *   1. parseCsv(csvText) gives one object per row, keyed by the column names.
 *   2. Start a transaction (all-or-nothing). Load every live booking already in the
 *      database (website bookings, and register bookings from an earlier run).
 *   3. Go through the rows in the order of rule 4.1 (not the file order!).
 *   4. Row checks (rule 4.2), then each slot of the row in date and hour order (rule 4.3).
 *   5. Insert IMPORTED slots with the tariff price and the money already paid (rule 4.4).
 *   6. Commit, then return the report sorted by row number.
 */
export function importRegister(db, csvText) {
  const rows = parseCsv(csvText).map((r) => ({ ...r, rowNo: Number(r.row_no) }));
  const report = [];
  const addReport = (rowNo, slotId, outcome, bookingRef = '') => report.push({ rowNo, slotId, outcome, bookingRef, note: '' });
  db.exec('BEGIN IMMEDIATE');
  try {
    const existingRows = db.prepare("SELECT * FROM bookings WHERE status = 'booked'").all();
    const bySlot = new Map(existingRows.map((b) => [b.slot_id, b]));
    const insert = db.prepare(`INSERT INTO bookings
      (ref, slot_id, pitch_id, date, hour, customer_name, phone, amount_paise, paid_paise, source, register_row, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'register', ?, ?)`);
    rows.sort((a, b) => String(a.entered_at).localeCompare(String(b.entered_at)) || a.rowNo - b.rowNo);
    for (const r of rows) {
      const date = parseDate(r.date);
      const recurrence = parseRecurrence(r.notes);
      const hours = parseTimeRange(r.time);
      const pitchId = parsePitch(r.venue, r.court);
      const phone = normalisePhone(r.phone);
      const rowError = isCancelled(r.notes) ? 'CANCELLED'
        : (!date || recurrence === 'BAD') ? 'BAD_DATE'
          : !hours ? 'BAD_TIME'
            : !pitchId ? 'UNKNOWN_PITCH'
              : !phone ? 'NEEDS_PHONE' : null;
      if (rowError) { addReport(r.rowNo, '', rowError); continue; }

      const dates = [date];
      if (recurrence) {
        dates.length = 0;
        if (recurrence.until < date) { addReport(r.rowNo, '', 'BAD_DATE'); continue; }
        for (let d = date; d <= recurrence.until; d = addDays(d, 1)) if (recurrence.days.includes(weekdayOf(d))) dates.push(d);
        if (!dates.length) { addReport(r.rowNo, '', 'BAD_DATE'); continue; }
      }
      const paid = parsePaid(r.paid);
      let remainingAdvance = recurrence ? 0 : paid.paise;
      for (const slotDate of dates.sort()) {
        for (const hour of hours) {
          const slotId = makeSlotId(pitchId, slotDate, hour);
          const ref = refFor(r.rowNo, slotId);
          if (slotDate < GO_LIVE) { addReport(r.rowNo, slotId, 'PAST'); continue; }
          const venue = getPitch(pitchId)?.venue;
          if (!openHoursOf(venue, slotDate).includes(hour)) { addReport(r.rowNo, slotId, 'CLOSED'); continue; }
          const current = bySlot.get(slotId);
          if (current?.source === 'register' && current.register_row === r.rowNo && current.ref === ref) {
            addReport(r.rowNo, slotId, 'IMPORTED', current.ref); continue;
          }
          if (current?.phone === phone) { addReport(r.rowNo, slotId, 'DUPLICATE', current.ref); continue; }
          if (current?.source === 'online') { addReport(r.rowNo, slotId, 'CONFLICT_ONLINE', current.ref); continue; }
          if (current) { addReport(r.rowNo, slotId, 'CONFLICT_REGISTER', current.ref); continue; }
          const amount = priceFor(pitchId, slotDate, hour);
          const paidPaise = recurrence ? 0 : paid.kind === 'full' ? amount : Math.min(amount, remainingAdvance);
          if (!recurrence && paid.kind === 'advance') remainingAdvance -= paidPaise;
          const result = insert.run(ref, slotId, pitchId, slotDate, hour, (r.customer ?? '').trim() || '(no name)', phone,
            amount, paidPaise, r.rowNo, clock.now());
          const booking = { id: Number(result.lastInsertRowid), ref, slot_id: slotId, phone, source: 'register', register_row: r.rowNo };
          bySlot.set(slotId, booking);
          addReport(r.rowNo, slotId, 'IMPORTED', ref);
        }
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return report.sort((a, b) => a.rowNo - b.rowNo);
}
