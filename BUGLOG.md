# Task 2: Booking Engine Bug Fixes

## Bug log

Write one row per bug you fixed. A "bug" is one root cause; one complaint can point to two bugs,
and two complaints can point to the same bug.

| # | Complaint(s) | Symptom (what people saw) | Root cause (file, function, why it was wrong) | Fix | Test that proves it |
| --- | --- | --- | --- | --- | --- |
| 1 | C2 | The reported symptom was a missing Vijay Nagar 23:00-24:00 slot on Friday/Saturday. | The relevant rule is `src/slots.js`, `openHours`: it must honour the venue's `lateClose` days. | Already satisfied in baseline commit `5d7e696`: it selects `lateClose.closes` on configured days. | `test/my-rules.test.js`: "Vijay Nagar has a 23:00 slot on Friday" |
| 2 | C3 | The reported symptom was a Thursday 17:00 box-cricket booking charged Rs 800 rather than Rs 1,400. | The relevant rule is `src/pricing.js`, `priceFor`: peak starts at 17:00. | Already satisfied in baseline commit `5d7e696`: it uses `hour >= 17`. The separate displayed-price defect is logged below as C9. | `test/my-rules.test.js`: "the 17:00 box-cricket slot uses the peak price" |
| 3 | C5 | The reported symptom was rejection of valid `+91` Indian mobile numbers. | The relevant rule is `src/phone.js`, `normalisePhone`: remove permitted separators and country/trunk prefixes before validation. | Already satisfied in baseline commit `5d7e696`: it normalizes `+91`, `91`, `0`, spaces, and hyphens. | `test/my-rules.test.js`: "a +91 phone number with spaces is accepted" |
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
