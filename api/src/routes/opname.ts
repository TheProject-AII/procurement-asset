import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";

export const opnameRouter = Router();

const bodySchema = z.object({
  changed: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
  note: z.string().trim().max(500).nullable().optional(),
});

// Tandai aset sudah dicek (stok opname). Perubahan data dikirim terpisah lewat PATCH.
opnameRouter.post("/:code/opname", async (req, res) => {
  const parsed = bodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM assets WHERE asset_code = ?",
    [req.params.code],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Aset tidak ditemukan" });
    return;
  }
  const me = res.locals.user as { id: number };
  const changed = parsed.data.changed.join(",").slice(0, 500);
  const note = parsed.data.note ? parsed.data.note : null;
  await pool.query(
    "INSERT INTO asset_opname (asset_id, user_id, changed_fields, note) VALUES (?, ?, ?, ?)",
    [rows[0].id, me.id, changed === "" ? null : changed, note],
  );
  res.status(201).json({ ok: true });
});