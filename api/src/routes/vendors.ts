import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";

export const vendorsRouter = Router();

const CATEGORIES = [
  "IT / Hardware",
  "Furniture",
  "Office / ATK",
  "Elektronik",
  "Kendaraan",
  "Jasa / Servis",
  "Konstruksi / Bangunan",
  "Lainnya",
] as const;

const COLS = [
  "name",
  "category",
  "contact_name",
  "phone",
  "email",
  "website",
  "address",
  "city",
  "npwp",
  "is_pkp",
  "payment_term_days",
  "bank_name",
  "bank_account_no",
  "bank_account_name",
  "status",
  "notes",
] as const;

const text = (max: number) => z.string().trim().max(max).nullable().optional();

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.enum(CATEGORIES),
  contact_name: text(100),
  phone: text(30),
  email: text(190).refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), {
    message: "Email tidak valid",
  }),
  website: text(190),
  address: text(500),
  city: text(100),
  npwp: text(30),
  is_pkp: z.boolean().optional(),
  payment_term_days: z.number().int().min(0).max(365).nullable().optional(),
  bank_name: text(100),
  bank_account_no: text(50),
  bank_account_name: text(150),
  status: z.enum(["Active", "Inactive"]).optional(),
  notes: text(1000),
});

const updateSchema = createSchema.partial();

// Hanya kolom yang dikirim; string kosong jadi NULL
function toRow(d: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const k of COLS) {
    const v = d[k];
    if (v === undefined) continue;
    row[k] = k === "is_pkp" ? (v ? 1 : 0) : v === "" ? null : v;
  }
  return row;
}

vendorsRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, code, name, category, contact_name, phone, email, website,
            address, city, npwp, is_pkp, payment_term_days, bank_name,
            bank_account_no, bank_account_name, status, notes,
            created_at, updated_at
       FROM vendors ORDER BY name`,
  );
  res.json({
    categories: CATEGORIES,
    vendors: rows.map((r) => ({
      ...r,
      id: Number(r.id),
      is_pkp: Number(r.is_pkp) === 1,
      payment_term_days:
        r.payment_term_days === null ? null : Number(r.payment_term_days),
    })),
  });
});

vendorsRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const row = toRow(parsed.data as Record<string, unknown>);
  const keys = Object.keys(row);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query<ResultSetHeader>(
      "INSERT INTO vendors (" +
        keys.join(", ") +
        ") VALUES (" +
        keys.map(() => "?").join(", ") +
        ")",
      keys.map((k) => row[k]),
    );
    await conn.query(
      "UPDATE vendors SET code = CONCAT('VND-', LPAD(id, 4, '0')) WHERE id = ?",
      [result.insertId],
    );
    await conn.commit();
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    await conn.rollback().catch(() => {});
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Nama vendor sudah terdaftar" });
      return;
    }
    throw err;
  } finally {
    conn.release();
  }
});

vendorsRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID vendor tidak valid" });
    return;
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const row = toRow(parsed.data as Record<string, unknown>);
  const keys = Object.keys(row);
  if (keys.length === 0) {
    res.status(400).json({ error: "Tidak ada perubahan" });
    return;
  }
  try {
    const [result] = await pool.query<ResultSetHeader>(
      "UPDATE vendors SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ?",
      [...keys.map((k) => row[k]), id],
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: "Vendor tidak ditemukan" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Nama vendor sudah terdaftar" });
      return;
    }
    throw err;
  }
});