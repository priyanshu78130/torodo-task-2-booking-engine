# Bug log

Write one row per bug you fixed. A "bug" is one root cause; one complaint can point to two bugs,
and two complaints can point to the same bug.

| # | Complaint(s) | Symptom (what people saw) | Root cause (file, function, why it was wrong) | Fix | Test that proves it |
| --- | --- | --- | --- | --- | --- |
| 1 | C2 | The reported symptom was a missing Vijay Nagar 23:00-24:00 slot on Friday/Saturday. | The relevant rule is `src/slots.js`, `openHours`: it must honour the venue's `lateClose` days. | Already satisfied in baseline commit `5d7e696`: it selects `lateClose.closes` on configured days. | `test/my-rules.test.js`: "Vijay Nagar has a 23:00 slot on Friday" |
| 2 | C3 | The reported symptom was a Thursday 17:00 box-cricket booking charged Rs 800 rather than Rs 1,400. | The relevant rule is `src/pricing.js`, `priceFor`: peak starts at 17:00. | Already satisfied in baseline commit `5d7e696`: it uses `hour >= 17`. The separate displayed-price defect is logged below as C9. | `test/my-rules.test.js`: "the 17:00 box-cricket slot uses the peak price" |
| 3 | C5 | The reported symptom was rejection of valid `+91` Indian mobile numbers. | The relevant rule is `src/phone.js`, `normalisePhone`: remove permitted separators and country/trunk prefixes before validation. | Already satisfied in baseline commit `5d7e696`: it normalizes `+91`, `91`, `0`, spaces, and hyphens. | `test/my-rules.test.js`: "a +91 phone number with spaces is accepted" |
| 4 | C9 (found while checking C3's page display) | Prices such as Rs 1,400 appeared as `₹140,000`. | `public/format.js`, `formatRupees` formatted paise directly with US grouping instead of converting paise to rupees and applying Indian grouping. | Divide paise by 100 and format with `en-IN`, preserving non-zero paise. | `test/format.test.js`: "paise are shown as rupees" |

## The migration I added

No migration was added for C2, C3, or C5.

## Replay results

- Baseline commit `5d7e696`: 33 passed, 11 failed.
- After the C9 display fix: 36 passed, 8 failed.

## One thing I learned

Venue rules belong in the shared slot and pricing functions, so the grid and hold endpoints follow the same policy. Phone normalization must happen before validation and persistence; otherwise equivalent ways of writing a number bypass the hold limit. Presentation of paise is a separate concern: C9's formatter defect must not be mistaken for C3's 17:00 pricing rule.
