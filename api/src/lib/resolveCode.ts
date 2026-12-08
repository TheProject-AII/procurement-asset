import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";

// Kode lama (misalnya dari stiker lama) -> kode terbaru lewat riwayat penggantian kode.
// Mengembalikan null kalau kode itu tidak pernah diganti.
export async function resolveCurrentCode(code: string): Promise<string | null> {
  let cur = code;
  for (let i = 0; i < 10; i++) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT new_code FROM asset_code_history WHERE old_code = ? ORDER BY id DESC LIMIT 1",
      [cur],
    );
    if (rows.length === 0) break;
    cur = rows[0].new_code as string;
  }
  return cur === code ? null : cur;
}