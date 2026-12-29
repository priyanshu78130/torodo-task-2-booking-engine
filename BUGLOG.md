# Task 2: Booking Engine Bug Fixes

## Test run counts

- Baseline before this work: `npm test` — 45 total, 45 passed, 0 failed.
- Final after adding the C2, C3, and C5 regression coverage: `npm test` — 45 total, 45 passed, 0 failed.
- The starting checkout already contained the C2, C3, and C5 behavior in `src/slots.js`, `src/pricing.js`, and `src/phone.js`. The three complaint commits therefore add targeted tests; they do not claim new source-code fixes. No previously passing tests regressed.

## Bug log

Write one row per bug you fixed. A "bug" is one root cause; one complaint can point to two bugs,
and two complaints can point to the same bug.

| # | Complaint(s) | Symptom (what people saw) | Root cause (file, function, why it was wrong) | Fix | Test that proves it |
| --- | --- | --- | --- | --- | --- |
| 1 | C2 | On Saturday 28 Nov, the board promised opening until midnight, but the booking grid omitted the final 23:00-24:00 slot. | `src/slots.js`, `openHours` must use the venue's `lateClose.closes` for the configured Friday/Saturday days. Using the ordinary 23:00 close would omit the last slot. | The starter implementation already selects the late close on those days; no code change was needed. Added a direct Saturday regression test to guard the reported case. | `test/my-rules.test.js`: "Vijay Nagar stays open to midnight on Saturday with an 11 pm slot" |
| 2 | C3 | On Thursday, a Vijay Nagar box-cricket game starting at 17:00 was charged Rs 800 instead of the peak Rs 1,400 (140,000 paise). | `src/pricing.js`, `priceFor` must switch from off-peak to peak at 17:00. A threshold of 18:00 or later incorrectly prices 5 pm at 80,000 paise. | The starter implementation already applies peak pricing when `hour >= 17`; no code change was needed. Added a regression assertion for Thursday 17:00. The separate displayed-price defect is logged below as C9. | `test/my-rules.test.js`: "Thursday box cricket at 5 pm costs Rs 1,400" |
| 3 | C5 | Pooja's valid number in the `+91 98260 12345` format was rejected, while the same number worked after removing `+91`. | `src/phone.js`, `normalisePhone` must remove spaces and hyphens, strip the permitted `+91`/`91`/`0` prefix, then validate and store the remaining 10 digits. | The starter implementation already normalizes the country prefix and spaces; no code change was needed. Added a hold request using the same `+91` plus spaced format from the complaint. | `test/my-rules.test.js`: "a +91 phone number with spaces as typed by the customer is accepted" |
| 4 | C9 (found while checking C3's page display) | Prices such as Rs 1,400 appeared as `₹140,000`. | `public/format.js`, `formatRupees` formatted paise directly with US grouping instead of converting paise to rupees and applying Indian grouping. | Divide paise by 100 and format with `en-IN`, preserving non-zero paise. | `test/format.test.js`: "paise are shown as rupees" |
| 5 | C1 | More than one group could receive a booking for the same slot. | The database allowed multiple active/confirmed holds for one `slot_id`; JavaScript checks alone race across concurrent requests. | Add a partial unique index on active/confirmed holds and translate its conflict to `SLOT_TAKEN`. | `test/holds.test.js`: "twenty people press Hold on the same slot at the same moment: exactly one wins" |
| 6 | C4 | Listed weekday special dates did not receive their surcharge. | `src/pricing.js` compared a date string to special-date objects. | Compare each special date object's `date` field. | `test/pricing.test.js`: "a special date on a weekday adds Rs 200" |
| 7 | C6, C7 | Expired holds still blocked slots and could still be confirmed; after cleanup, confirm could report `HOLD_RELEASED` for an expired hold. | Expiry was not considered when showing holds, creating new holds, or confirming. Cleanup marks expired holds `released`, so checking that status before `expires_at` returned the wrong error. | Release expired active holds before reuse, hide them from the grid, and check expiry before the released status when confirming. Confirmed holds still return their existing booking first. | `test/holds.test.js`: "when a hold expires, the slot is free again"; `test/my-rules.test.js`: "an expired hold still returns HOLD_EXPIRED after cleanup releases it" |
| 8 | C8 | Retrying Confirm made a new booking reference. | `confirmHold` always generated a new booking instead of returning its existing booking. | Return the booking already attached to a confirmed hold; add a unique booking-per-hold index. | `test/holds.test.js`: "confirming twice returns the same booking (safe to retry)" |
| 9 | C10 | The server's computer time zone changed whether a slot was treated as too soon. | `src/slots.js`, `slotStartMs` parsed an offset-free date in the host time zone. | Convert slot dates with the existing IST helper. | `test/holds.test.js`: "a slot that starts in less than 60 minutes cannot be held" |

## The migration I added

`002_prevent_double_bookings.sql` adds a unique active/confirmed hold per slot and a unique booking per hold. JavaScript pre-checks can race when requests arrive together, while these database constraints cannot.

## Replay results

- Baseline commit `5d7e696`: 33 passed, 11 failed.
- After the remaining rule fixes and replay edge-case fix: 45 passed, 0 failed.

## One thing I learned

Venue rules belong in the shared slot and pricing functions, so the grid and hold endpoints follow the same policy. Phone normalization must happen before validation and persistence; otherwise equivalent ways of writing a number bypass the hold limit. Expiration is a separate state rule from manual release: a cleanup pass must not change the error returned by a later confirm. Presentation of paise is also separate from C3's 17:00 pricing rule.
