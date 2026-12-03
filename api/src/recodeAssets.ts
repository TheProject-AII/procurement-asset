import "dotenv/config";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "./db.js";
import { nextAssetCode } from "./assetCodeService.js";

const apply = process.argv.includes("--apply");

interface Row extends RowDataPacket {
  id: number;
  asset_code: string;
  purchase_date: string;
  entity_id: number;
  category_id: number;
  ent_code: string;
  cat_code: string;
}

async function main() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query<Row[]>(
      `SELECT a.id, a.asset_code, DATE_FORMAT(a.purchase_date, '%Y-%m-%d') AS purchase_date,
              a.entity_id, a.category_id, e.code AS ent_code, c.code AS cat_code
         FROM assets a
         JOIN entities e ON e.id = a.entity_id
         JOIN categories c ON c.id = a.category_id
        WHERE a.purchase_date IS NOT NULL
        ORDER BY a.purchase_date, a.id`,
    );
    await conn.beginTransaction();
    await conn.query(
      "UPDATE assets SET asset_code = CONCAT('TMP-', id) WHERE purchase_date IS NOT NULL",
    );
    const mapping: string[] = [];
    for (const r of rows) {
      const [y, m] = r.purchase_date.split("-").map(Number);
      const code = await nextAssetCode(
        conn,
        { id: r.entity_id, code: r.ent_code },
        { id: r.category_id, code: r.cat_code },
        new Date(y, m - 1, 1),
      );
      await conn.query(
        "UPDATE assets SET asset_code = ?, code_provisional = 0 WHERE id = ?",
        [code, r.id],
      );
      mapping.push(r.asset_code + " -> " + code + "  (beli " + r.purchase_date + ")");
    }
    console.log("Total dikodekan ulang: " + rows.length);
    console.log(mapping.slice(0, 8).join("\n"));
    console.log("...");
    console.log(mapping.slice(-4).join("\n"));
    if (apply) {
      await conn.commit();
      console.log("APPLIED (commit)");
    } else {
      await conn.rollback();
      console.log("DRY-RUN (rollback), tambah --apply untuk menyimpan");
    }
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

main();