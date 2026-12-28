import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";
import { UNITS } from "./purchaseRequests.js";

export const fmsPartsRouter = Router();

const canRead = allowRoles("admin", "manager", "mekanik");
const canWrite = allowRoles("admin");

const COLS =
  "id, part_no, name, kind, kondisi, unit, qty, min_stock, unit_price, note, is_active";

function toPart(r: RowDataPacket) {
  return {
    id: Number(r.id),
    part_no: (r.part_no as string | null) ?? null,
    name: r.name as string,
    kind: r.kind as "sparepart" | "material",
    kondisi: r.kondisi as "new" | "refurbished",
    unit: r.unit as string,
    qty: Number(r.qty),
    min_stock: Number(r.min_stock),
    unit_price: r.unit_price === null ? null : Number(r.unit_price),
    note: (r.note as string | null) ?? null,
    is_active: Number(r.is_active) === 1,
  };
}

fmsPartsRouter.get("/units", canRead, (_req, res) => {
  res.json({ data: UNITS });
});

fmsPartsRouter.get("/", canRead, async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT " + COLS + " FROM fms_parts ORDER BY name, kondisi LIMIT 3000",
  );
  res.json({ data: rows.map(toPart) });
});

const baseSchema = z.object({
  part_no: z.string().trim().max(60).nullable().optional(),
  name: z.string().trim().min(1).max(160),
  kind: z.enum(["sparepart", "material"]),
  kondisi: z.enum(["new", "refurbished"]),
  unit: z.string().trim().min(1).max(20),
  min_stock: z.number().min(0).max(9999999),
  unit_price: z.number().min(0).max(99999999999).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const createSchema = baseSchema.extend({ qty: z.number().min(0).max(9999999) });

const patchSchema = baseSchema.partial().extend({ is_active: z.boolean().optional() });

fmsPartsRouter.post("/", canWrite, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const d = parsed.data;
  const userId = (res.locals.user as { id: number }).id;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query<ResultSetHeader>(
      `INSERT INTO fms_parts (part_no, name, kind, kondisi, unit, qty, min_stock, unit_price, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.part_no || null, d.name, d.kind, d.kondisi, d.unit, d.qty, d.min_stock, d.unit_price ?? null, d.note || null],
    );
    await conn.query(
      `INSERT INTO fms_part_history (part_id, action, qty_before, qty_after, note, user_id)
       VALUES (?, 'create', NULL, ?, 'Barang ditambahkan', ?)`,
      [r.insertId, d.qty, userId],
    );
    await conn.commit();
    res.status(201).json({ id: Number(r.insertId) });
  } catch (err) {
    await conn.rollback();
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Nomor part dengan kondisi yang sama sudah ada" });
      return;
    }
    throw err;
  } finally {
    conn.release();
  }
});

fmsPartsRouter.patch("/:id", canWrite, async (req, res) => {
  const id = Number(req.params.id);
  const parsed = patchSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const d = parsed.data;
  const userId = (res.locals.user as { id: number }).id;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT " + COLS + " FROM fms_parts WHERE id = ? FOR UPDATE",
      [id],
    );
    if (rows.length === 0) {
      await conn.rollback();
      res.status(404).json({ error: "Barang tidak ditemukan" });
      return;
    }
    const cur = toPart(rows[0]);
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    const changes: string[] = [];
    const setIf = (
      field: string,
      label: string,
      next: string | number | null | undefined,
      prev: string | number | null,
    ) => {
      if (next === undefined || next === prev) return;
      sets.push(field + " = ?");
      vals.push(next);
      changes.push(label);
    };
    setIf("part_no", "No part", d.part_no === undefined ? undefined : d.part_no || null, cur.part_no);
    setIf("name", "Nama", d.name, cur.name);
    setIf("kind", "Jenis", d.kind, cur.kind);
    setIf("kondisi", "Kondisi", d.kondisi, cur.kondisi);
    setIf("unit", "Satuan", d.unit, cur.unit);
    setIf("min_stock", "Stok minimum", d.min_stock, cur.min_stock);
    setIf("unit_price", "Harga acuan", d.unit_price, cur.unit_price);
    setIf("note", "Keterangan", d.note === undefined ? undefined : d.note || null, cur.note);
    setIf("is_active", "Status", d.is_active === undefined ? undefined : d.is_active ? 1 : 0, cur.is_active ? 1 : 0);
    if (sets.length === 0) {
      await conn.rollback();
      res.json({ ok: true });
      return;
    }
    await conn.query("UPDATE fms_parts SET " + sets.join(", ") + " WHERE id = ?", [...vals, id]);
    await conn.query(
      `INSERT INTO fms_part_history (part_id, action, qty_before, qty_after, note, user_id)
       VALUES (?, 'edit', ?, ?, ?, ?)`,
      [id, cur.qty, cur.qty, "Ubah: " + changes.join(", "), userId],
    );
    await conn.commit();
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Nomor part dengan kondisi yang sama sudah ada" });
      return;
    }
    throw err;
  } finally {
    conn.release();
  }
});