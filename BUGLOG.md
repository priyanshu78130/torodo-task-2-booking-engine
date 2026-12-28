# Bug log

Write one row per bug you fixed. A "bug" is one root cause; one complaint can point to two bugs,
and two complaints can point to the same bug.

| # | Complaint(s) | Symptom (what people saw) | Root cause (file, function, why it was wrong) | Fix | Test that proves it |
| --- | --- | --- | --- | --- | --- |
| 1 | C2 | Vijay Nagar's Saturday grid ended at 23:00, so customers could not book 23:00-24:00. | `src/slots.js`, `openHours` ignored the venue's Friday/Saturday `lateClose` data. | Use `lateClose.closes` when the slot date is one of its configured days. | `test/my-rules.test.js`: "Vijay Nagar has a 23:00 slot on Friday" |
| 2 | C3 | A Thursday 17:00 box-cricket booking was priced at Rs 800 instead of Rs 1,400. | `src/pricing.js`, `priceFor` used `hour > 17`, excluding the 17:00 peak boundary. | Start the peak band at `hour >= 17`. | `test/my-rules.test.js`: "the 17:00 box-cricket slot uses the peak price" |
| 3 | C5 | Valid Indian numbers written with `+91`, spaces, or hyphens were rejected. | `src/phone.js`, `normalisePhone` only removed literal spaces and did not remove accepted country/trunk prefixes. | Normalize spaces/hyphens and the documented `+91`, `91`, and `0` prefixes before validation. | `test/my-rules.test.js`: "a +91 phone number with spaces is accepted" |

## The migration I added

File name, what it creates, and why a check in JavaScript alone could not stop double bookings.

## Replay results

- `npm test` before these three fixes: 14 failures.
- `npm test` after these three fixes: 11 failures.

## One thing I learned

Venue rules belong in the shared slot and pricing functions, so the grid and hold endpoints follow the same policy. Phone normalization must happen before validation and persistence; otherwise equivalent ways of writing a number bypass the hold limit.
