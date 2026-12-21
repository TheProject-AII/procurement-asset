import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";
import { deletePhoto, isPhotoStorageConfigured } from "../photoStorage.js";

export const vehiclesRouter = Router();

const canRead = allowRoles("admin", "procurement", "staff", "so");
const canWrite = allowRoles("admin", "procurement");
const canEdit = allowRoles("admin", "procurement", "so");
const canDelete = allowRoles("admin");

const dateRx = /^\d{4}-\d{2}-\d{2}$/;
const txt = (n: number) => z.string().trim().max(n).nullable().optional();
const dateField = z.string().regex(dateRx).nullable().optional();

const baseSchema = z.object({
  plate_number: z.string().trim().min(3).max(20),
  vin: z.string().trim().min(5).max(30),
  engine_number: z.string().trim().min(3).max(30),
  owner: txt(150),
  bpkb_holder: txt(150),
  bpkb_no: txt(50),
  vehicle_type: txt(30),
  model: txt(150),
  model_year: z.number().int().min(1980).max(2100).nullable().optional(),
  color: txt(40),
  pool_location: txt(60),
  status: z.enum(["Active", "Non-Active", "Lost", "Sold", "Disposed"]).optional(),
  stnk_expiry_5y: dateField,
  tax_expiry: dateField,
  notes: txt(500),
});
const patchSchema = baseSchema.partial();

const nn = (v?: string | null): string | null => (v == null || v === "" ? null : v);
const plateNorm = (p: string): string => p.replace(/\s+/g, " ").trim().toUpperCase();

async function companyId(name?: string | null): Promise<number | null> {
  const n = nn(name);
  if (!n) return null;
  await pool.query("INSERT IGNORE INTO companies (name) VALUES (?)", [n]);
  const [r] = await pool.query<RowDataPacket[]>("SELECT id FROM companies WHERE name = ?", [n]);
  return r.length > 0 ? Number(r[0].id) : null;
}

const SELECT_SQL = `SELECT v.id, v.plate_number, v.vin, v.engine_number, v.bpkb_no, v.vehicle_type,
       v.model, v.model_year, v.color, v.pool_location, v.status,
       DATE_FORMAT(v.stnk_expiry_5y, '%Y-%m-%d') AS stnk_expiry_5y,
       DATE_FORMAT(v.tax_expiry, '%Y-%m-%d') AS tax_expiry,
       v.notes, o.name AS owner, b.name AS bpkb_holder
  FROM vehicles v
  LEFT JOIN companies o ON o.id = v.owner_id
  LEFT JOIN companies b ON b.id = v.bpkb_holder_id`;

function isDup(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "ER_DUP_ENTRY";
}

vehiclesRouter.get("/", canRead, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(SELECT_SQL + " ORDER BY v.plate_number");
  res.json({ data: rows });
});

vehiclesRouter.get("/companies", canRead, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>("SELECT id, name FROM companies ORDER BY name");
  res.json({ data: rows });
});

vehiclesRouter.get("/:id", canRead, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(SELECT_SQL + " WHERE v.id = ?", [id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  res.json(rows[0]);
});

vehiclesRouter.post("/", canWrite, async (req, res) => {
  const parsed = baseSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const ownerId = await companyId(d.owner);
  const holderId = await companyId(d.bpkb_holder);
  try {
    const [r] = await pool.query<ResultSetHeader>(
      `INSERT INTO vehicles (plate_number, vin, engine_number, owner_id, bpkb_holder_id, bpkb_no,
         vehicle_type, model, model_year, color, pool_location, status, stnk_expiry_5y, tax_expiry, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        plateNorm(d.plate_number), d.vin, d.engine_number, ownerId, holderId, nn(d.bpkb_no),
        nn(d.vehicle_type), nn(d.model), d.model_year ?? null, nn(d.color), nn(d.pool_location),
        d.status ?? "Active", nn(d.stnk_expiry_5y), nn(d.tax_expiry), nn(d.notes),
      ],
    );
    res.status(201).json({ id: r.insertId });
  } catch (e) {
    if (isDup(e)) {
      res.status(409).json({ error: "Nopol sudah terdaftar" });
      return;
    }
    throw e;
  }
});

vehiclesRouter.patch("/:id", canEdit, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const parsed = patchSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  const put = (col: string, v: string | number | null) => {
    sets.push(col + " = ?");
    vals.push(v);
  };
  if (d.plate_number !== undefined) put("plate_number", plateNorm(d.plate_number));
  if (d.vin !== undefined) put("vin", d.vin);
  if (d.engine_number !== undefined) put("engine_number", d.engine_number);
  if (d.owner !== undefined) put("owner_id", await companyId(d.owner));
  if (d.bpkb_holder !== undefined) put("bpkb_holder_id", await companyId(d.bpkb_holder));
  if (d.bpkb_no !== undefined) put("bpkb_no", nn(d.bpkb_no));
  if (d.vehicle_type !== undefined) put("vehicle_type", nn(d.vehicle_type));
  if (d.model !== undefined) put("model", nn(d.model));
  if (d.model_year !== undefined) put("model_year", d.model_year);
  if (d.color !== undefined) put("color", nn(d.color));
  if (d.pool_location !== undefined) put("pool_location", nn(d.pool_location));
  if (d.status !== undefined) put("status", d.status);
  if (d.stnk_expiry_5y !== undefined) put("stnk_expiry_5y", nn(d.stnk_expiry_5y));
  if (d.tax_expiry !== undefined) put("tax_expiry", nn(d.tax_expiry));
  if (d.notes !== undefined) put("notes", nn(d.notes));
  if (sets.length === 0) {
    res.status(400).json({ error: "Tidak ada perubahan" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "UPDATE vehicles SET " + sets.join(", ") + " WHERE id = ?",
      [...vals, id],
    );
    if (r.affectedRows === 0) {
      res.status(404).json({ error: "Kendaraan tidak ditemukan" });
      return;
    }
    res.json({ ok: true });
  } catch (e) {
    if (isDup(e)) {
      res.status(409).json({ error: "Nopol sudah terdaftar" });
      return;
    }
    throw e;
  }
});

vehiclesRouter.delete("/:id", canDelete, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [files] = await pool.query<RowDataPacket[]>(
    `SELECT object_key FROM vehicle_photos WHERE vehicle_id = ?
     UNION ALL
     SELECT object_key FROM vehicle_documents WHERE vehicle_id = ?`,
    [id, id],
  );
  if (files.length > 0) {
    if (!isPhotoStorageConfigured()) {
      res.status(503).json({ error: "Penyimpanan berkas belum diatur" });
      return;
    }
    for (const f of files) await deletePhoto(f.object_key as string);
  }
  const [r] = await pool.query<ResultSetHeader>("DELETE FROM vehicles WHERE id = ?", [id]);
  if (r.affectedRows === 0) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});
