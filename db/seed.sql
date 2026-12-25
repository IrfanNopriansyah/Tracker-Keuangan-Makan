-- Data Contoh (Seed): Website Tracking Pengeluaran Makan
-- Jalankan setelah db/schema.sql

-- 1. Tiga orang (aman dijalankan ulang, hanya mengisi jika kosong)
INSERT INTO people (id, nama, urutan)
VALUES
  (1, 'Orang 1', 1),
  (2, 'Orang 2', 2),
  (3, 'Orang 3', 3)
ON CONFLICT (id) DO NOTHING;

SELECT setval('people_id_seq', COALESCE((SELECT MAX(id) FROM people), 1), true);

-- 2. Daftar Menu (Set Price)
INSERT INTO menus (id, nama, harga, kategori, warung, aktif)
VALUES
  (1, 'Bubur Ayam', 12000, 'Sarapan', 'Bubur Kang Asep', TRUE),
  (2, 'Nasi Uduk Komplit', 15000, 'Sarapan', 'Warung Bu Siti', TRUE),
  (3, 'Nasi Padang Rendang', 25000, 'Makan Siang', 'RM Sederhana', TRUE),
  (4, 'Ayam Geprek + Nasi', 18000, 'Makan Siang', 'Geprek Mantap', TRUE),
  (5, 'Es Teh Manis', 5000, NULL, 'Warung Pojok', TRUE),
  (6, 'Mie Goreng Telur', 16000, 'Makan Malam', 'Warkop Berkah', TRUE),
  (7, 'Nasi Goreng Kampung', 17000, 'Makan Malam', 'Pak Joko', TRUE),
  (8, 'Gorengan Paket', 10000, 'Cemilan', 'Depan Kos', TRUE),
  (9, 'Kopi Susu Gula Aren', 18000, 'Cemilan', 'Kopi Kita', TRUE),
  (10, 'Sate Ayam (lama)', 20000, 'Makan Malam', 'Sate Madura', FALSE)
ON CONFLICT (id) DO NOTHING;

SELECT setval('menus_id_seq', COALESCE((SELECT MAX(id) FROM menus), 1), true);

-- 3. Contoh Transaksi (menggunakan tanggal zona waktu Asia/Jakarta)
DO $$
DECLARE
  today_jkt DATE := (NOW() AT TIME ZONE 'Asia/Jakarta')::DATE;
  yesterday_jkt DATE := today_jkt - INTERVAL '1 day';
  exp_id INTEGER;
BEGIN
  IF (SELECT COUNT(*) FROM expenses) = 0 THEN
    -- Kemarin: Sarapan sendiri (Orang 1)
    INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode)
    VALUES (yesterday_jkt, 'Sarapan', 1, 'Bubur Ayam', 12000, 1, 'sendiri')
    RETURNING id INTO exp_id;
    INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES (exp_id, 1, 12000);

    -- Kemarin: Makan Siang fleksibel bagi rata (Orang 1 & Orang 2)
    INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode)
    VALUES (yesterday_jkt, 'Makan Siang', 4, 'Ayam Geprek + Nasi', 18000, 2, 'fleksibel')
    RETURNING id INTO exp_id;
    INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES
      (exp_id, 1, 18000),
      (exp_id, 2, 18000);

    -- Kemarin: Cemilan bertiga (contoh sisa pembagian: Rp10.000 / 3 = 3334 + 3333 + 3333)
    INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode)
    VALUES (yesterday_jkt, 'Cemilan', 8, 'Gorengan Paket', 10000, 1, 'bertiga')
    RETURNING id INTO exp_id;
    INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES
      (exp_id, 1, 3334),
      (exp_id, 2, 3333),
      (exp_id, 3, 3333);

    -- Hari ini: Sarapan bertiga
    INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode)
    VALUES (today_jkt, 'Sarapan', 2, 'Nasi Uduk Komplit', 15000, 3, 'bertiga')
    RETURNING id INTO exp_id;
    INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES
      (exp_id, 1, 15000),
      (exp_id, 2, 15000),
      (exp_id, 3, 15000);

    -- Hari ini: Cemilan fleksibel custom nominal
    INSERT INTO expenses (tanggal, kategori, menu_id, nama_item, harga_satuan, jumlah, split_mode)
    VALUES (today_jkt, 'Cemilan', 9, 'Kopi Susu Gula Aren', 18000, 2, 'fleksibel')
    RETURNING id INTO exp_id;
    INSERT INTO expense_shares (expense_id, person_id, nominal) VALUES
      (exp_id, 2, 20000),
      (exp_id, 3, 16000);
  END IF;
END $$;
