import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import rateLimit from "express-rate-limit";
import { pool } from "../db.js";
import { resolveCurrentCode } from "../lib/resolveCode.js";
import { isValidAssetCode } from "../lib/assetCode.js";

// Rute PUBLIK (tanpa login). Hanya data minimal, tanpa PIC/harga/catatan.
export const publicAssetsRouter = Router();

publicAssetsRouter.use(
  rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

publicAssetsRouter.get("/assets/:code", async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  if (!isValidAssetCode(code)) {
    res.status(404).json({ error: "Aset tidak ditemukan" });
    return;
  }
  try {
    const lookup = (await resolveCurrentCode(code)) ?? code;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.asset_code, a.asset_name, a.serial_number, a.status,
              e.code AS entity, c.name AS category, l.name AS location
       FROM assets a
       JOIN entities e ON e.id = a.entity_id
       JOIN categories c ON c.id = a.category_id
       LEFT JOIN locations l ON l.id = a.location_id
       WHERE a.asset_code = ?`,
      [lookup],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Aset tidak ditemukan" });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat data aset" });
  }
});
