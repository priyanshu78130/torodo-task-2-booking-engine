// The front-desk day sheet, check-in and desk payments. Rules: docs/desk-rules.md.
import { ApiError } from './http.js';
import { istMs, istParts, isValidDate, weekdayOf } from './ist.js';
import { getVenue, openHoursOf } from './venues.js';

const bad = (status, code, message) => { throw new ApiError(status, code, message); };

/** Rule D2: what the desk may see about one booking (a row of the bookings table). */
export function bookingView(row) {
  return { id: row.id, ref: row.ref, slotId: row.slot_id, start: `${String(row.hour).padStart(2, '0')}:00`,
    name: row.customer_name, phoneLast4: row.phone.slice(-4), source: row.source, amountPaise: row.amount_paise,
    paidPaise: row.paid_paise, duePaise: row.amount_paise - row.paid_paise, checkin: row.checkin ?? null };
}

/** Rules D1 and D3: GET /api/desk/day?venue=VN&date=2026-12-19 */
export function daySheet(db, venueId, date) {
  const venue = getVenue(venueId);
  if (!venue) bad(404, 'NO_SUCH_VENUE', 'That venue does not exist.');
  if (!isValidDate(date)) bad(400, 'INVALID_INPUT', 'Choose a real date in YYYY-MM-DD format.');
  const pitches = venue.pitches;
  const openHours = openHoursOf(venue, date);
  const rows = openHours.map((hour) => ({ start: `${String(hour).padStart(2, '0')}:00`, end: `${String(hour + 1).padStart(2, '0')}:00`,
    cells: pitches.map((pitch) => {
      const booking = db.prepare("SELECT * FROM bookings WHERE slot_id = ? AND status = 'booked'").get(`${pitch.id}-${date}-${String(hour).padStart(2, '0')}`);
      return booking ? bookingView(booking) : null;
    }) }));
  const bookings = rows.flatMap((r) => r.cells.filter(Boolean));
  const totals = { bookings: bookings.length, arrived: bookings.filter((b) => b.checkin === 'arrived').length,
    noShow: bookings.filter((b) => b.checkin === 'no_show').length,
    amountPaise: bookings.reduce((n, b) => n + b.amountPaise, 0), paidPaise: bookings.reduce((n, b) => n + b.paidPaise, 0), duePaise: 0 };
  totals.duePaise = totals.amountPaise - totals.paidPaise;
  return { venue: { id: venue.id, name: venue.name }, date, weekday: weekdayOf(date), closed: !openHours.length,
    pitches, rows, totals };
}

/** Rule D4: POST /api/desk/bookings/:id/checkin  { "status": "arrived" | "no_show" | null } */
export function setCheckin(db, id, body, now) {
  if (!body || ![null, 'arrived', 'no_show'].includes(body.status)) bad(400, 'INVALID_INPUT', 'Choose arrived, no-show, or undo.');
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(id));
  if (!row) bad(404, 'NO_SUCH_BOOKING', 'That booking does not exist.');
  if (row.status === 'cancelled') bad(409, 'CANCELLED', 'This booking is cancelled.');
  const today = istParts(now).date;
  if (today > row.date) bad(422, 'DAY_CLOSED', 'This booking day has ended.');
  const start = istMs(row.date, row.hour);
  if (body.status === 'arrived' && now < start - 30 * 60_000) bad(422, 'TOO_EARLY', 'Players can be marked arrived from 30 minutes before the slot.');
  if (body.status === 'no_show' && now < start + 15 * 60_000) bad(422, 'TOO_EARLY', 'Players can be marked no-show from 15 minutes after the slot starts.');
  db.prepare('UPDATE bookings SET checkin = ?, checkin_at = ? WHERE id = ?').run(body.status, body.status === null ? null : now, row.id);
  return bookingView(db.prepare('SELECT * FROM bookings WHERE id = ?').get(row.id));
}

/** Rule D5: POST /api/desk/bookings/:id/payments  { "amountPaise": 50000, "method": "cash" | "upi" } */
export function addPayment(db, id, body, now) {
  if (!body || !Number.isInteger(body.amountPaise) || body.amountPaise <= 0 || !['cash', 'upi'].includes(body.method))
    bad(400, 'INVALID_INPUT', 'Enter a positive whole number of paise and choose cash or UPI.');
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(id));
  if (!row) bad(404, 'NO_SUCH_BOOKING', 'That booking does not exist.');
  if (row.status === 'cancelled') bad(409, 'CANCELLED', 'This booking is cancelled.');
  if (row.paid_paise + body.amountPaise > row.amount_paise) bad(422, 'OVERPAY', 'That payment is more than the amount due.');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO desk_payments (booking_id, amount_paise, method, created_at) VALUES (?, ?, ?, ?)').run(row.id, body.amountPaise, body.method, now);
    db.prepare('UPDATE bookings SET paid_paise = paid_paise + ? WHERE id = ?').run(body.amountPaise, row.id);
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  return bookingView(db.prepare('SELECT * FROM bookings WHERE id = ?').get(row.id));
}
