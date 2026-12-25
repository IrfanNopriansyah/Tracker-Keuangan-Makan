-- Migrasi: ubah split_mode 'bertiga' menjadi 'semua' agar mendukung jumlah orang dinamis (2, 3, 4, dst.)
BEGIN;

ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_split_mode_check;

UPDATE expenses
SET split_mode = 'semua'
WHERE split_mode = 'bertiga';

ALTER TABLE expenses
  ALTER COLUMN split_mode SET DEFAULT 'sendiri';

ALTER TABLE expenses
  ADD CONSTRAINT expenses_split_mode_check
  CHECK (split_mode IN ('sendiri', 'semua', 'fleksibel'));

COMMIT;
