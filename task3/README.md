# Task 3: Data Import and Front-Desk Day Sheet

1. From `task3/`, run the reader with `npm run read-register -- data/register-sample.csv`; it prints all 42 rows and writes unparseable rows with a `reason` column to `output/unread-rows.csv`.
2. The sample contains 42 rows: 28 are readable booking rows and two more are readable cancellations, while 12 cannot be normalized; repeated bookings expand the readable rows into 30 clean booking slots saved in SQLite.
3. From `task3/`, start the sample import with `npm run import -- data/register-sample.csv --fresh`; this creates the SQLite database at `khelbaadi-desk.db` and report files under `output/`.
4. Running `npm run import -- data/register-sample.csv` again keeps the database row count unchanged and returns the same report, so the import is idempotent.
5. Start the web page with `npm run demo` from `task3/`; it loads day sheet data directly from `khelbaadi-desk.db`.
6. For a sample screenshot, open `http://localhost:3000/desk.html?venue=VN&date=2026-12-19` and select Vijay Nagar (`VN`) and `2026-12-19`.
7. The sample dates use numeric day-first (24), day plus month name (12), month name plus day (2), and ISO (4) formats, and the venue spellings are VN (22), Vijay Nagar (1), RAU (12), Rau (1), PL (4), Palasia (1), and Bhawarkua (1).
