// YOUR tests. Add at least 5 tests here for rules that the provided tests do not cover.
// Give each test a name that says which rule it checks (see docs/booking-rules.md).
//
// Ideas: the 12-digit "91..." phone form; a hold placed exactly 60 minutes before
// the slot starts; the 23:00 slot at Vijay Nagar on a Friday (and that it does not
// exist on a Thursday); a phone whose hold limit frees up when one hold expires;
// releasing a hold twice; a released hold making the slot free again; the
// Christmas Day price of the Rau football pitch.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, slotAt } from './helpers/server.js';

let app;
before(async () => { app = await startServer('2026-12-17T10:00:00+05:30'); });
after(async () => { await app.close(); });

test('example: the health check answers', async () => {
  const res = await app.get('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
});

test('Vijay Nagar stays open to midnight on Saturday with an 11 pm slot', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-12-19');
  assert.equal(slotAt(res.body, '23:00').end, '24:00');
});

test('Vijay Nagar has no 23:00 slot on Thursday', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(res.body, '23:00'), undefined);
});

test('Thursday box cricket at 5 pm costs Rs 1,400', async () => {
  const res = await app.get('/api/slots?pitch=VN-C1&date=2026-12-17');
  assert.equal(slotAt(res.body, '17:00').pricePaise, 140000);
});

test('a +91 phone number with spaces as typed by the customer is accepted', async () => {
  const res = await app.post('/api/holds', {
    slotId: 'VN-C1-2026-12-17-18', name: 'Pooja', phone: '+91 98260 12345',
  });
  assert.equal(res.status, 201);
});

test('a hyphenated phone number is normalized for the hold limit', async () => {
  await app.post('/api/holds', { slotId: 'VN-C1-2026-12-17-19', name: 'Pooja', phone: '90000-12345' });
  await app.post('/api/holds', { slotId: 'VN-C1-2026-12-17-20', name: 'Pooja', phone: '09000012345' });
  const res = await app.post('/api/holds', {
    slotId: 'VN-C1-2026-12-17-21', name: 'Pooja', phone: '+91 90000 12345',
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'HOLD_LIMIT');
});

test('an expired hold still returns HOLD_EXPIRED after cleanup releases it', async () => {
  const first = await app.post('/api/holds', {
    slotId: 'VN-C1-2026-12-18-18', name: 'Expiry check', phone: '9666600001',
  });
  assert.equal(first.status, 201);

  app.setNow('2026-12-17T10:10:00+05:30');
  const second = await app.post('/api/holds', {
    slotId: 'VN-C1-2026-12-18-19', name: 'New customer', phone: '9666600002',
  });
  assert.equal(second.status, 201);

  const confirm = await app.post(`/api/holds/${first.body.holdId}/confirm`);
  assert.equal(confirm.status, 410);
  assert.equal(confirm.body.error.code, 'HOLD_EXPIRED');
});
