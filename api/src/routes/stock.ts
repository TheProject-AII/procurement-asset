import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";
import { z } from "zod";
import type { SessionUser } from "../auth.js";

export const stockRouter = Router();

stockRouter.use(allowRoles("admin", "peminta", "procurement"));

stockRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT s.id, s.entity_id, e.code AS entity_code, e.name AS entity_name,
            s.site, s.item_name, s.unit, s.qty, s.updated_at
       FROM stock_items s
       JOIN entities e ON e.id = s.entity_id
      ORDER BY s.item_name
      LIMIT 2000`,
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      entity_id: Number(r.entity_id),
      entity_code: r.entity_code as string,
      entity_name: r.entity_name as string,
      site: r.site as string,
      item_name: r.item_name as string,
      unit: r.unit as string,
      qty: Number(r.qty),
      updated_at: r.updated_at,
    })),
  });
});

stockRouter.get("/:id/movements", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT m.id, m.move_type, m.change_qty, m.note, m.created_at,
            u.name AS by_name, p.code AS ref_code
       FROM stock_movements m
       LEFT JOIN users u ON u.id = m.created_by
       LEFT JOIN purchase_requests p
              ON m.ref_type = 'pr' AND p.id = m.ref_id
      WHERE m.stock_item_id = ?
      ORDER BY m.id DESC
      LIMIT 200`,
    [id],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      move_type: r.move_type as "in" | "out" | "adjust",
      change_qty: Number(r.change_qty),
      note: r.note as string | null,
      created_at: r.created_at,
      by_name: r.by_name as string | null,
      ref_code: r.ref_code as string | null,
    })),
  });
});

const useSchema = z.object({
  qty: z.number().positive().max(1000000),
  note: z.string().trim().max(200).nullable().optional(),
});

stockRouter.post("/:id/use", async (req, res) => {
  const me = res.locals.user as SessionUser;
  if (me.role === "procurement") {
    res.status(403).json({ error: "Procurement hanya dapat melihat stok" });
    return;
  }
  const id = Number(req.params.id);
  const parsed = useSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const { qty, note } = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query<ResultSetHeader>(
      "UPDATE stock_items SET qty = qty - ? WHERE id = ? AND qty >= ?",
      [qty, id, qty],
    );
    if (r.affectedRows === 0) {
      const [ex] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM stock_items WHERE id = ?",
        [id],
      );
      await conn.rollback();
      if (ex.length === 0) {
        res.status(404).json({ error: "Stok tidak ditemukan" });
      } else {
        res.status(400).json({ error: "Jumlah melebihi stok yang ada" });
      }
      return;
    }
    await conn.query(
      `INSERT INTO stock_movements
         (stock_item_id, move_type, change_qty, note, created_by)
       VALUES (?, 'out', ?, ?, ?)`,
      [id, qty, note ? "Pemakaian - " + note : "Pemakaian", me.id],
    );
    const [cur] = await conn.query<RowDataPacket[]>(
      "SELECT qty FROM stock_items WHERE id = ?",
      [id],
    );
    await conn.commit();
    res.json({ ok: true, qty: Number(cur[0].qty) });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
});
