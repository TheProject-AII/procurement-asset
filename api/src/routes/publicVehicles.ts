import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import rateLimit from "express-rate-limit";
import { pool } from "../db.js";

// Rute PUBLIK (tanpa login). Hanya data minimal kendaraan, tanpa VIN/mesin/BPKB/tanggal.
export const publicVehiclesRouter = Router();

publicVehiclesRouter.use(
  rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

publicVehiclesRouter.get("/:plate", async (req, res) => {
  const plate = String(req.params.plate).toUpperCase();
  if (!/^[A-Z0-9]{3,12}$/.test(plate)) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT v.plate_number, v.model, v.model_year, v.color, o.name AS owner
         FROM vehicles v
         LEFT JOIN companies o ON o.id = v.owner_id
        WHERE REPLACE(v.plate_number, ' ', '') = ?`,
      [plate],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Kendaraan tidak ditemukan" });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat data kendaraan" });
  }
});
