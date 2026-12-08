import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import type { SessionUser } from "../auth.js";
import { allowRoles } from "../roleGuard.js";

export const prAdminRouter = Router();

prAdminRouter.use(allowRoles("admin", "procurement"));

const STATUSES = [
  "submitted",
  "checking",
  "revision",
  "to_finance",
  "awaiting_director",
  "approved",
  "purchased",
  "received",
  "cancelled",
] as const;
type Status = (typeof STATUSES)[number];

// Perpindahan status yang diizinkan untuk procurement.
// "received" sengaja tidak ada: itu aksi peminta (penerimaan barang), dibuat nanti.
const TRANSITIONS: Record<Status, Status[]> = {
  submitted: ["checking", "cancelled"],
  checking: ["revision", "to_finance", "cancelled"],
  revision: ["checking", "cancelled"],
  to_finance: ["awaiting_director", "revision", "cancelled"],
  awaiting_director: ["approved", "revision", "cancelled"],
  approved: ["purchased", "cancelled"],
  purchased: [],
  received: [],
  cancelled: [],
};

prAdminRouter.get("/", async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const filter = (STATUSES as readonly string[]).includes(status);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.code, p.site, p.status, p.status_note,
            p.funding_mode, p.funding_done,
            p.needed_date, p.created_at, p.updated_at,
            u.name AS requester_name, d.code AS division,
            (SELECT COUNT(*) FROM purchase_request_items i
               WHERE i.request_id = p.id) AS item_count,
            (SELECT COALESCE(SUM(i.qty), 0) FROM purchase_request_items i
               WHERE i.request_id = p.id AND i.item_type = 'asset') AS asset_qty,
            (SELECT COUNT(*) FROM assets a
               JOIN purchase_request_items i ON i.id = a.pr_item_id
               WHERE i.request_id = p.id) AS asset_done,
            (SELECT COALESCE(SUM(i.qty * i.est_price), 0)
               FROM purchase_request_items i
               WHERE i.request_id = p.id) AS est_total
       FROM purchase_requests p
       JOIN users u ON u.id = p.requester_id
       LEFT JOIN divisions d ON d.id = p.division_id
      ${filter ? "WHERE p.status = ?" : ""}
      ORDER BY p.id DESC
      LIMIT 500`,
    filter ? [status] : [],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      code: r.code as string,
      site: r.site as string,
      status: r.status as string,
      status_note: r.status_note as string | null,
      funding_mode: r.funding_mode as string | null,
      funding_done: Number(r.funding_done) === 1,
      needed_date: r.needed_date as string | null,
      created_at: r.created_at,
      updated_at: r.updated_at,
      requester_name: r.requester_name as string,
      division: r.division as string | null,
      item_count: Number(r.item_count),
      asset_qty: Number(r.asset_qty),
      asset_done: Number(r.asset_done),
      est_total: Number(r.est_total),
    })),
  });
});

const statusSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string().trim().max(500).nullable().optional(),
});

prAdminRouter.patch("/:id/status", async (req, res) => {
  const me = res.locals.user as SessionUser;
  const id = Number(req.params.id);
  const parsed = statusSchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const to = parsed.data.status;
  const note = parsed.data.note || null;
  if (to === "revision" && !note) {
    res.status(400).json({ error: "Catatan revisi wajib diisi" });
    return;
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT status FROM purchase_requests WHERE id = ? FOR UPDATE",
      [id],
    );
    if (rows.length === 0) {
      await conn.rollback();
      res.status(404).json({ error: "Permintaan tidak ditemukan" });
      return;
    }
    const from = rows[0].status as Status;
    if (!TRANSITIONS[from].includes(to)) {
      await conn.rollback();
      res.status(400).json({ error: "Perpindahan status tidak diizinkan" });
      return;
    }
    await conn.query(
      "UPDATE purchase_requests SET status = ?, status_note = ? WHERE id = ?",
      [to, note, id],
    );
    await conn.query(
      `INSERT INTO purchase_request_history
         (request_id, from_status, to_status, changed_by, note)
       VALUES (?, ?, ?, ?, ?)`,
      [id, from, to, me.id, note],
    );
    await conn.commit();
    res.json({ ok: true, status: to });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

const fundingSchema = z.object({
  funding_mode: z.enum(["advance", "reimburse"]).nullable().optional(),
  funding_done: z.boolean().optional(),
});

prAdminRouter.patch("/:id/funding", async (req, res) => {
  const id = Number(req.params.id);
  const parsed = fundingSchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  if (parsed.data.funding_mode !== undefined) {
    sets.push("funding_mode = ?");
    vals.push(parsed.data.funding_mode);
  }
  if (parsed.data.funding_done !== undefined) {
    sets.push("funding_done = ?");
    vals.push(parsed.data.funding_done ? 1 : 0);
  }
  if (sets.length === 0) {
    res.status(400).json({ error: "Tidak ada yang diubah" });
    return;
  }
  const [r] = await pool.query<RowDataPacket[] & { affectedRows: number }>(
    `UPDATE purchase_requests SET ${sets.join(", ")} WHERE id = ?`,
    [...vals, id],
  );
  if ((r as unknown as { affectedRows: number }).affectedRows === 0) {
    res.status(404).json({ error: "Permintaan tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});
