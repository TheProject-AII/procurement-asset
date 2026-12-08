import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";

// Kode lama (misalnya dari stiker lama) -> kode terbaru lewat riwayat penggantian kode.
// Kode yang masih dipakai sebuah aset diutamakan (tidak dialihkan), karena nomor lama
// bisa dipakai ulang oleh aset lain setelah kode dibuat ulang.
// Riwayat diikuti lewat id aset, jadi selalu mengarah ke kode aset saat ini.
// Mengembalikan null kalau kode itu masih aktif atau tidak pernah diganti.
export async function resolveCurrentCode(code: string): Promise<string | null> {
  const [live] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM assets WHERE asset_code = ? LIMIT 1",
    [code],
  );
  if (live.length > 0) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.asset_code
       FROM asset_code_history h
       JOIN assets a ON a.id = h.asset_id
      WHERE h.old_code = ?
      ORDER BY h.id DESC
      LIMIT 1`,
    [code],
  );
  return rows.length > 0 ? (rows[0].asset_code as string) : null;
}
