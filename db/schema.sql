-- Skema Database: Website Tracking Pengeluaran Makan
-- Target: PostgreSQL (Neon / Lokal)

CREATE TABLE IF NOT EXISTS people (
  id SERIAL PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menus (
  id SERIAL PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  harga INTEGER NOT NULL CHECK (harga >= 0),
  kategori VARCHAR(30) NULL CHECK (kategori IS NULL OR kategori IN ('Sarapan', 'Makan Siang', 'Makan Malam', 'Cemilan')),
  warung VARCHAR(150) NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL,
  kategori VARCHAR(30) NOT NULL CHECK (kategori IN ('Sarapan', 'Makan Siang', 'Makan Malam', 'Cemilan')),
  menu_id INTEGER NULL REFERENCES menus(id) ON DELETE SET NULL,
  nama_item VARCHAR(150) NOT NULL,
  harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
  jumlah INTEGER NOT NULL CHECK (jumlah >= 1),
  split_mode VARCHAR(20) NOT NULL DEFAULT 'sendiri' CHECK (split_mode IN ('sendiri', 'bertiga', 'fleksibel')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expense_shares (
  expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  nominal INTEGER NOT NULL CHECK (nominal >= 0),
  PRIMARY KEY (expense_id, person_id)
);

-- Menyimpan pembatasan percobaan password salah (aman untuk serverless stateless)
CREATE TABLE IF NOT EXISTS login_attempts (
  ip VARCHAR(100) PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk mempercepat query harian, filter menu, dan rekap
CREATE INDEX IF NOT EXISTS idx_expenses_tanggal ON expenses(tanggal);
CREATE INDEX IF NOT EXISTS idx_expenses_kategori ON expenses(kategori);
CREATE INDEX IF NOT EXISTS idx_expenses_menu_id ON expenses(menu_id);
CREATE INDEX IF NOT EXISTS idx_menus_aktif ON menus(aktif);
CREATE INDEX IF NOT EXISTS idx_menus_nama_lower ON menus(LOWER(nama));
CREATE INDEX IF NOT EXISTS idx_expense_shares_person_id ON expense_shares(person_id);
