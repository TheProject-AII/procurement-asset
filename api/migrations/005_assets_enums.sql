-- Kondisi: Poor diganti Damaged. Dibuat dua tahap supaya baris lama tidak error
ALTER TABLE assets MODIFY asset_condition
  ENUM('Excellent','Good','Fair','Poor','Damaged') NOT NULL DEFAULT 'Good';

UPDATE assets SET asset_condition = 'Damaged' WHERE asset_condition = 'Poor';

ALTER TABLE assets MODIFY asset_condition
  ENUM('Excellent','Good','Fair','Damaged') NOT NULL DEFAULT 'Good';

-- Status: tambah Borrowed (Disposed tetap dipertahankan, dipakai dashboard)
ALTER TABLE assets MODIFY status
  ENUM('Active','Repair','Borrowed','Disposed','Lost') NOT NULL DEFAULT 'Active';

-- Kode aset: kategori sekarang bisa 2 atau 3 huruf, jadi dibuat VARCHAR
ALTER TABLE assets MODIFY asset_code VARCHAR(20) NOT NULL;