import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";

const canCheck = allowRoles("admin", "procurement", "so");

// Cek kendaraan (stok opname): /api/vehicles/:id/opname
export const vehicleOpnameRouter = Router();

const bodySchema = z.object({
  changed: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
  note: z.string().trim().max(500).nullable().optional(),
});

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

vehicleOpnameRouter.post("/:id/opname", canCheck, async (req, res) => {
  const id = parseId(String(req.params.id));
  if (id === null) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const parsed = bodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>("SELECT id FROM vehicles WHERE id = ?", [id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  const me = res.locals.user as { id: number };
  const changed = parsed.data.changed.join(",").slice(0, 500);
  const note = parsed.data.note ? parsed.data.note : null;
  await pool.query(
    "INSERT INTO vehicle_opname (vehicle_id, user_id, changed_fields, note) VALUES (?, ?, ?, ?)",
    [id, me.id, changed === "" ? null : changed, note],
  );
  res.status(201).json({ ok: true });
});

vehicleOpnameRouter.get("/:id/opname", canCheck, async (req, res) => {
  const id = parseId(String(req.params.id));
  if (id === null) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT o.id, o.checked_at, u.name AS by_name, o.changed_fields, o.note
       FROM vehicle_opname o
       LEFT JOIN users u ON u.id = o.user_id
      WHERE o.vehicle_id = ?
      ORDER BY o.id DESC
      LIMIT 100`,
    [id],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      checked_at: r.checked_at as string,
      by_name: r.by_name as string | null,
      changed_fields: r.changed_fields as string | null,
      note: r.note as string | null,
    })),
  });
});

// Cari kendaraan dari nopol hasil scan QR (spasi diabaikan).
vehicleOpnameRouter.get("/plate/:plate", canCheck, async (req, res) => {
  const plate = String(req.params.plate).replace(/\s+/g, "").toUpperCase();
  if (plate.length < 3 || plate.length > 20) {
    res.status(400).json({ error: "Nopol tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT v.id, v.plate_number, v.vin, v.model, v.model_year, v.color,
            v.vehicle_type, v.pool_location, v.status,
            (SELECT MAX(o.checked_at) FROM vehicle_opname o WHERE o.vehicle_id = v.id) AS last_checked
       FROM vehicles v
      WHERE REPLACE(UPPER(v.plate_number), ' ', '') = ?
      LIMIT 1`,
    [plate],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  const r = rows[0];
  res.json({
    id: Number(r.id),
    plate_number: r.plate_number as string,
    vin: r.vin as string,
    model: r.model as string | null,
    model_year: r.model_year === null ? null : Number(r.model_year),
    color: r.color as string | null,
    vehicle_type: r.vehicle_type as string | null,
    pool_location: r.pool_location as string | null,
    status: r.status as string,
    last_checked: r.last_checked as string | null,
  });
});
// Laporan SO kendaraan: /api/opname-report/vehicles/...
export const vehicleOpnameReportRouter = Router();

vehicleOpnameReportRouter.use(allowRoles("admin", "procurement", "so"));

const dateRx = /^\d{4}-\d{2}-\d{2}$/;

const filterSchema = z.object({
  from: z.string().regex(dateRx).optional(),
  to: z.string().regex(dateRx).optional(),
  location: z.string().trim().max(100).optional(),
  state: z.enum(["checked", "unchecked", "all"]).optional(),
});

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function period(q: { from?: string; to?: string }) {
  const d = new Date();
  const from = q.from ?? d.getFullYear() + "-01-01";
  const to = q.to ?? d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  return { from, to };
}

const NO_LOC = "(Tanpa lokasi)";
const LOC_SQL = `COALESCE(NULLIF(v.pool_location, ''), '${NO_LOC}')`;
const BASE_WHERE = "v.status NOT IN ('Disposed','Lost','Sold')";
const CHECKED_SQL =
  "EXISTS (SELECT 1 FROM vehicle_opname o WHERE o.vehicle_id = v.id AND o.checked_at >= ? AND o.checked_at < DATE_ADD(?, INTERVAL 1 DAY))";

vehicleOpnameReportRouter.get("/summary", async (req, res) => {
  const parsed = filterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", issues: parsed.error.issues });
    return;
  }
  const { from, to } = period(parsed.data);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${LOC_SQL} AS name, COUNT(*) AS total,
            SUM(CASE WHEN ${CHECKED_SQL} THEN 1 ELSE 0 END) AS checked
       FROM vehicles v
      WHERE ${BASE_WHERE}
      GROUP BY name
      ORDER BY name`,
    [from, to],
  );
  const byLoc = rows.map((r) => ({
    name: r.name as string,
    total: Number(r.total),
    checked: Number(r.checked),
  }));
  const total = byLoc.reduce((s, r) => s + r.total, 0);
  const checked = byLoc.reduce((s, r) => s + r.checked, 0);
  res.json({ from, to, total, checked, unchecked: total - checked, by_location: byLoc });
});

vehicleOpnameReportRouter.get("/list", async (req, res) => {
  const parsed = filterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", issues: parsed.error.issues });
    return;
  }
  const q = parsed.data;
  const { from, to } = period(q);
  let where = BASE_WHERE;
  const wp: string[] = [];
  if (q.location) {
    where += ` AND ${LOC_SQL} = ?`;
    wp.push(q.location);
  }
  if (q.state === "checked") where += " AND o.id IS NOT NULL";
  if (q.state === "unchecked") where += " AND o.id IS NULL";
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT v.id, v.plate_number, v.model, v.model_year, v.status,
            ${LOC_SQL} AS location,
            o.checked_at, u.name AS by_name, o.changed_fields, o.note
       FROM vehicles v
       LEFT JOIN vehicle_opname o ON o.id = (
              SELECT MAX(o2.id) FROM vehicle_opname o2
               WHERE o2.vehicle_id = v.id
                 AND o2.checked_at >= ?
                 AND o2.checked_at < DATE_ADD(?, INTERVAL 1 DAY))
       LEFT JOIN users u ON u.id = o.user_id
      WHERE ${where}
      ORDER BY location, v.plate_number
      LIMIT 5000`,
    [from, to, ...wp],
  );
  res.json({
    from,
    to,
    data: rows.map((r) => ({
      id: Number(r.id),
      plate_number: r.plate_number as string,
      model: r.model as string | null,
      model_year: r.model_year === null ? null : Number(r.model_year),
      status: r.status as string,
      location: r.location as string,
      checked_at: r.checked_at as string | null,
      by_name: r.by_name as string | null,
      changed_fields: r.changed_fields as string | null,
      note: r.note as string | null,
    })),
  });
});