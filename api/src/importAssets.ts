import "dotenv/config";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { pool } from "./db.js";
import { nextAssetCode } from "./assetCodeService.js";
import type { Ref } from "./assetCodeService.js";
import type { RowDataPacket } from "mysql2/promise";

interface CsvRow {
  source_row: string;
  legacy_asset_id: string;
  entity: string;
  category_code: string;
  category_suggested: string;
  division: string;
  location: string;
  asset_name: string;
  user_pic: string;
  purchase_date: string;
  purchase_price_idr: string;
  useful_life_years: string;
  status: string;
  asset_condition: string;
  remarks: string;
}

const CSV_PATH = "data/asset_import_bersih.csv";
const STATUSES = ["Active", "Repair", "Borrowed", "Disposed", "Lost"];
const CONDITIONS = ["Excellent", "Good", "Fair", "Damaged"];

// "" -> null, selain itu di-trim
const nn = (s: string) => (s.trim() === "" ? null : s.trim());

// Baca tabel master jadi map: kunci (huruf kecil) -> { id, code }
async function loadRefs(
  table: string,
  keyCol: string,
): Promise<Map<string, Ref>> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, ${keyCol} AS k FROM ${table}`,
  );
  return new Map(
    rows.map((r) => [
      String(r.k).toLowerCase(),
      { id: r.id as number, code: String(r.k) },
    ]),
  );
}

async function main() {
  const rows = parse(readFileSync(CSV_PATH), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as CsvRow[];
  console.log(`Baris di CSV: ${rows.length}`);

  const [cnt] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM assets",
  );
  if (Number(cnt[0].n) > 0) {
    throw new Error("Tabel assets belum kosong. Kosongkan dulu sebelum impor.");
  }

  const entities = await loadRefs("entities", "code");
  const categories = await loadRefs("categories", "code");
  const divisions = await loadRefs("divisions", "code");
  const locations = await loadRefs("locations", "name");

  // Validasi semua baris dulu, sebelum ada yang masuk database
  const errors: string[] = [];
  for (const r of rows) {
    const cat = r.category_suggested || r.category_code;
    const where = `baris Excel ${r.source_row}`;
    if (!entities.has(r.entity.toLowerCase()))
      errors.push(`${where}: entity '${r.entity}' tidak ada`);
    if (!categories.has(cat.toLowerCase()))
      errors.push(`${where}: kategori '${cat}' tidak ada`);
    if (!divisions.has(r.division.toLowerCase()))
      errors.push(`${where}: divisi '${r.division}' tidak ada`);
    if (!locations.has(r.location.toLowerCase()))
      errors.push(`${where}: lokasi '${r.location}' tidak ada`);
    if (r.status && !STATUSES.includes(r.status))
      errors.push(`${where}: status '${r.status}' tidak valid`);
    if (r.asset_condition && !CONDITIONS.includes(r.asset_condition))
      errors.push(`${where}: kondisi '${r.asset_condition}' tidak valid`);
  }
  if (errors.length > 0) {
    console.error("Validasi gagal, tidak ada data yang dimasukkan:");
    errors.forEach((e) => console.error(" - " + e));
    process.exitCode = 1;
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const perGroup = new Map<string, number>();

    for (const r of rows) {
      const catKey = (r.category_suggested || r.category_code).toLowerCase();
      if (r.category_suggested) {
        console.log(
          `Baris ${r.source_row}: kategori ${r.category_code} -> ${r.category_suggested} (${r.asset_name})`,
        );
      }
      const entity = entities.get(r.entity.toLowerCase())!;
      const category = categories.get(catKey)!;
      const division = divisions.get(r.division.toLowerCase())!;
      const location = locations.get(r.location.toLowerCase())!;

      const code = await nextAssetCode(conn, entity, category);

      await conn.execute(
        `INSERT INTO assets
           (asset_code, legacy_asset_id, entity_id, category_id, division_id, location_id,
            asset_name, user_pic, purchase_date, purchase_price, useful_life_years,
            status, asset_condition, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          nn(r.legacy_asset_id),
          entity.id,
          category.id,
          division.id,
          location.id,
          r.asset_name,
          nn(r.user_pic),
          nn(r.purchase_date),
          r.purchase_price_idr ? Number(r.purchase_price_idr) : null,
          Number(r.useful_life_years) || 4,
          r.status || "Active",
          r.asset_condition || "Good",
          nn(r.remarks),
        ],
      );

      const g = `${entity.code}-${category.code}`;
      perGroup.set(g, (perGroup.get(g) ?? 0) + 1);
    }

    await conn.commit();
    console.log(`Selesai: ${rows.length} aset dimasukkan.`);
    for (const [g, n] of [...perGroup].sort()) console.log(`  ${g}: ${n}`);
  } catch (err) {
    await conn.rollback();
    console.error("Gagal, semua perubahan dibatalkan.");
    throw err;
  } finally {
    conn.release();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
