import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";

export const fmsStockRouter = Router();

const canRead = allowRoles("admin", "manager", "mekanik");
const canWrite = allowRoles("admin");

const opnameSchema = z.object({
  note: z.string().trim().max(300).nullable().optional(),
  items: z
    .array(
      z.object({
        part_id: z.number().int().positive(),
        counted: z.number().min(0).max(99999999),
      }),
    )
    .min(1)
    .max(500),
});

fmsStockRouter.post("/opname", canWrite, async (req, res) => {
  const parsed = opnameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data opname tidak valid" });
    return;
  }
  const { items } = parsed.data;
  const note = parsed.data.note ? parsed.data.note : null;
  if (new Set(items.map((i) => i.part_id)).size !== items.length) {
    res.status(400).json({ error: "Ada barang yang terkirim dua kali" });
    return;
  }
  const userId = (res.locals.user as { id: number }).id;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let changed = 0;
    for (const it of items) {
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT qty FROM fms_parts WHERE id = ? FOR UPDATE",
        [it.part_id],
      );
      if (rows.length === 0) {
        await conn.rollback();
        res.status(404).json({ error: "Barang tidak ditemukan" });
        return;
      }
      const before = Number(rows[0].qty);
      const after = Math.round(it.counted * 100) / 100;
      await conn.query("UPDATE fms_parts SET qty = ? WHERE id = ?", [after, it.part_id]);
      await conn.query(
        `INSERT INTO fms_part_history (part_id, action, qty_before, qty_after, note, user_id)
         VALUES (?, 'opname', ?, ?, ?, ?)`,
        [it.part_id, before, after, note, userId],
      );
      if (before !== after) changed += 1;
    }
    await conn.commit();
    res.json({ data: { counted: items.length, changed } });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

const historyQuery = z.object({
  part_id: z.coerce.number().int().positive().optional(),
  kondisi: z.enum(["new", "refurbished"]).optional(),
  action: z.enum(["create", "edit", "opname", "in", "out", "adjust"]).optional(),
});

fmsStockRouter.get("/history", canRead, async (req, res) => {
  const parsed = historyQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Filter tidak valid" });
    return;
  }
  const q = parsed.data;
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (q.part_id) {
    where.push("h.part_id = ?");
    args.push(q.part_id);
  }
  if (q.kondisi) {
    where.push("p.kondisi = ?");
    args.push(q.kondisi);
  }
  if (q.action) {
    where.push("h.action = ?");
    args.push(q.action);
  }
  const sql =
    "SELECT h.id, h.part_id, p.name, p.part_no, p.kondisi, p.unit, h.action, h.qty_before, h.qty_after, h.note, u.name AS user_name, h.created_at " +
    "FROM fms_part_history h JOIN fms_parts p ON p.id = h.part_id LEFT JOIN users u ON u.id = h.user_id" +
    (where.length > 0 ? " WHERE " + where.join(" AND ") : "") +
    " ORDER BY h.id DESC LIMIT 500";
  const [rows] = await pool.query<RowDataPacket[]>(sql, args);
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      part_id: Number(r.part_id),
      name: r.name as string,
      part_no: (r.part_no as string | null) ?? null,
      kondisi: r.kondisi as "new" | "refurbished",
      unit: r.unit as string,
      action: r.action as string,
      qty_before: r.qty_before === null ? null : Number(r.qty_before),
      qty_after: r.qty_after === null ? null : Number(r.qty_after),
      note: (r.note as string | null) ?? null,
      user_name: (r.user_name as string | null) ?? null,
      created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    })),
  });
});