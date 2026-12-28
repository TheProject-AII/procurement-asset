import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import type { SessionUser } from "../auth.js";
import { allowRoles } from "../roleGuard.js";

export const prRouter = Router();

export const UNITS = [
  "pcs",
  "unit",
  "buah",
  "box",
  "pack",
  "rim",
  "set",
  "lusin",
  "roll",
  "botol",
  "kg",
  "liter",
  "meter",
] as const;
const ITEM_TYPES = ["asset", "consumable"] as const;

prRouter.use(allowRoles("admin", "peminta", "procurement"));

const itemSchema = z.object({
  item_name: z.string().trim().min(1).max(200),
  item_type: z.enum(ITEM_TYPES),
  qty: z.number().positive().max(1000000),
  unit: z.enum(UNITS),
  est_price: z.number().min(0).max(1000000000000).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const createSchema = z.object({
  site: z.string().trim().min(1).max(30),
  entity_id: z.number().int().positive(),
  division_id: z.number().int().positive(),
  needed_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  reason: z.string().trim().max(500).nullable().optional(),
  items: z.array(itemSchema).min(1).max(50),
});

prRouter.get("/master", async (_req, res) => {
  const [divisions] = await pool.query<RowDataPacket[]>(
    "SELECT id, code, name FROM divisions ORDER BY code",
  );
  const [entities] = await pool.query<RowDataPacket[]>(
    "SELECT id, code, name FROM entities ORDER BY name",
  );
  const [locations] = await pool.query<RowDataPacket[]>(
    "SELECT name FROM locations ORDER BY name",
  );
  res.json({
    sites: locations.map((l) => l.name as string),
    entities: entities.map((e) => ({ id: Number(e.id), code: e.code as string, name: e.name as string })),
    units: UNITS,
    divisions: divisions.map((d) => ({
      id: Number(d.id),
      code: d.code as string,
      name: d.name as string,
    })),
  });
});

// Saran nama barang dari permintaan sebelumnya (paling sering diminta di atas)
prRouter.get("/suggestions", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT item_name, COUNT(*) AS n
       FROM purchase_request_items
      GROUP BY item_name
      ORDER BY n DESC, item_name
      LIMIT 300`,
  );
  res.json({ names: rows.map((r) => r.item_name as string) });
});

prRouter.post("/", async (req, res) => {
  const me = res.locals.user as SessionUser;
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const [div] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM divisions WHERE id = ?",
    [d.division_id],
  );
  if (div.length === 0) {
    res.status(400).json({ error: "Divisi tidak ditemukan" });
    return;
  }
  const [loc] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM locations WHERE name = ?",
    [d.site],
  );
  if (loc.length === 0) {
    res.status(400).json({ error: "Site tidak ditemukan" });
    return;
  }
  const [ent] = await pool.query<RowDataPacket[]>(
    "SELECT code FROM entities WHERE id = ?",
    [d.entity_id],
  );
  if (ent.length === 0) {
    res.status(400).json({ error: "Perusahaan tidak ditemukan" });
    return;
  }
  const entityCode = ent[0].code as string;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query<ResultSetHeader>(
      `INSERT INTO purchase_requests
         (requester_id, entity_id, site, division_id, needed_date, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [me.id, d.entity_id, d.site, d.division_id, d.needed_date ?? null, d.reason || null],
    );
    const id = r.insertId;
    await conn.query(
      `INSERT INTO pr_counters (entity_id, last_seq) VALUES (?, 1)
       ON DUPLICATE KEY UPDATE last_seq = LAST_INSERT_ID(last_seq + 1)`,
      [d.entity_id],
    );
    const [cnt] = await conn.query<RowDataPacket[]>(
      "SELECT last_seq FROM pr_counters WHERE entity_id = ?",
      [d.entity_id],
    );
    const code =
      "PR-" + entityCode + "-" + String(cnt[0].last_seq).padStart(5, "0");
    await conn.query("UPDATE purchase_requests SET code = ? WHERE id = ?", [
      code,
      id,
    ]);
    for (const it of d.items) {
      await conn.query(
        `INSERT INTO purchase_request_items
           (request_id, item_name, item_type, qty, unit, est_price, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          it.item_name,
          it.item_type,
          it.qty,
          it.unit,
          it.est_price ?? null,
          it.note || null,
        ],
      );
    }
    await conn.query(
      `INSERT INTO purchase_request_history (request_id, from_status, to_status, changed_by)
       VALUES (?, NULL, 'submitted', ?)`,
      [id, me.id],
    );
    await conn.commit();
    res.status(201).json({ id, code });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
});

// Peminta hanya melihat PR miliknya; procurement dan admin melihat semua
prRouter.get("/", async (_req, res) => {
  const me = res.locals.user as SessionUser;
  const own = me.role === "peminta";
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.code, p.site, p.status, p.status_note,
            p.needed_date, p.created_at, p.updated_at,
            u.name AS requester_name, d.code AS division,
            (SELECT COUNT(*) FROM purchase_request_items i
               WHERE i.request_id = p.id) AS item_count,
            (SELECT COALESCE(SUM(i.qty * i.est_price), 0)
               FROM purchase_request_items i
               WHERE i.request_id = p.id) AS est_total
       FROM purchase_requests p
       JOIN users u ON u.id = p.requester_id
       LEFT JOIN divisions d ON d.id = p.division_id
      ${own ? "WHERE p.requester_id = ?" : ""}
      ORDER BY p.id DESC
      LIMIT 500`,
    own ? [me.id] : [],
  );
  res.json({
    data: rows.map((r) => ({
      id: Number(r.id),
      code: r.code as string,
      site: r.site as string,
      status: r.status as string,
      status_note: r.status_note as string | null,
      needed_date: r.needed_date as string | null,
      created_at: r.created_at,
      updated_at: r.updated_at,
      requester_name: r.requester_name as string,
      division: r.division as string | null,
      item_count: Number(r.item_count),
      est_total: Number(r.est_total),
    })),
  });
});

prRouter.get("/:id", async (req, res) => {
  const me = res.locals.user as SessionUser;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.code, p.requester_id, p.site, p.division_id,
            p.needed_date, p.reason, p.status, p.status_note,
            p.funding_mode, p.funding_done,
            p.created_at, p.updated_at,
            u.name AS requester_name, d.code AS division_code, d.name AS division_name, e.code AS entity_code, e.name AS entity_name
       FROM purchase_requests p
       JOIN users u ON u.id = p.requester_id
       LEFT JOIN divisions d ON d.id = p.division_id
       LEFT JOIN entities e ON e.id = p.entity_id
      WHERE p.id = ?`,
    [id],
  );
  if (
    rows.length === 0 ||
    (me.role === "peminta" && Number(rows[0].requester_id) !== me.id)
  ) {
    res.status(404).json({ error: "PR tidak ditemukan" });
    return;
  }
  const p = rows[0];
  const [items] = await pool.query<RowDataPacket[]>(
    `SELECT id, item_name, item_type, qty, unit, est_price, note
       FROM purchase_request_items WHERE request_id = ? ORDER BY id`,
    [id],
  );
  const [history] = await pool.query<RowDataPacket[]>(
    `SELECT h.id, h.from_status, h.to_status, h.note, h.changed_at,
            u.name AS changed_by_name
       FROM purchase_request_history h
       JOIN users u ON u.id = h.changed_by
      WHERE h.request_id = ? ORDER BY h.id`,
    [id],
  );
  res.json({
    id: Number(p.id),
    code: p.code as string,
    site: p.site as string,
    entity_code: p.entity_code as string | null,
    entity_name: p.entity_name as string | null,
    division_id: p.division_id === null ? null : Number(p.division_id),
    division_code: p.division_code as string | null,
    division_name: p.division_name as string | null,
    needed_date: p.needed_date as string | null,
    reason: p.reason as string | null,
    status: p.status as string,
    status_note: p.status_note as string | null,
    funding_mode: p.funding_mode as string | null,
    funding_done: Number(p.funding_done) === 1,
    created_at: p.created_at,
    updated_at: p.updated_at,
    requester_name: p.requester_name as string,
    items: items.map((i) => ({
      id: Number(i.id),
      item_name: i.item_name as string,
      item_type: i.item_type as string,
      qty: Number(i.qty),
      unit: i.unit as string,
      est_price: i.est_price === null ? null : Number(i.est_price),
      note: i.note as string | null,
    })),
    history: history.map((h) => ({
      id: Number(h.id),
      from_status: h.from_status as string | null,
      to_status: h.to_status as string,
      note: h.note as string | null,
      changed_at: h.changed_at,
      changed_by_name: h.changed_by_name as string,
    })),
  });
});

prRouter.post("/:id/receive", async (req, res) => {
  const me = res.locals.user as SessionUser;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  if (me.role === "procurement") {
    res
      .status(403)
      .json({ error: "Penerimaan barang dilakukan oleh peminta" });
    return;
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT code, requester_id, entity_id, site, status
         FROM purchase_requests WHERE id = ? FOR UPDATE`,
      [id],
    );
    if (
      rows.length === 0 ||
      (me.role === "peminta" && Number(rows[0].requester_id) !== me.id)
    ) {
      await conn.rollback();
      res.status(404).json({ error: "PR tidak ditemukan" });
      return;
    }
    const p = rows[0];
    if (p.status !== "purchased") {
      await conn.rollback();
      res.status(400).json({
        error: "Barang hanya bisa diterima setelah berstatus Sudah dibeli",
      });
      return;
    }
    const [items] = await conn.query<RowDataPacket[]>(
      `SELECT item_name, qty, unit FROM purchase_request_items
        WHERE request_id = ? AND item_type = 'consumable'`,
      [id],
    );
    for (const it of items) {
      const [r] = await conn.query<ResultSetHeader>(
        `INSERT INTO stock_items (entity_id, site, item_name, unit, qty)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty), id = LAST_INSERT_ID(id)`,
        [p.entity_id, p.site, it.item_name, it.unit, it.qty],
      );
      await conn.query(
        `INSERT INTO stock_movements
           (stock_item_id, move_type, change_qty, ref_type, ref_id, note, created_by)
         VALUES (?, 'in', ?, 'pr', ?, ?, ?)`,
        [r.insertId, it.qty, id, "Penerimaan " + (p.code as string), me.id],
      );
    }
    await conn.query(
      "UPDATE purchase_requests SET status = 'received', status_note = NULL WHERE id = ?",
      [id],
    );
    await conn.query(
      `INSERT INTO purchase_request_history
         (request_id, from_status, to_status, changed_by, note)
       VALUES (?, 'purchased', 'received', ?, ?)`,
      [id, me.id, "Barang diterima peminta"],
    );
    await conn.commit();
    res.json({ ok: true, stock_items: items.length });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
});

prRouter.get("/:id/assets", async (req, res) => {
  const me = res.locals.user as SessionUser;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.code, p.requester_id, p.site, p.status,
            e.code AS entity_code, d.code AS division_code
       FROM purchase_requests p
       JOIN entities e ON e.id = p.entity_id
       LEFT JOIN divisions d ON d.id = p.division_id
      WHERE p.id = ?`,
    [id],
  );
  if (
    rows.length === 0 ||
    (me.role === "peminta" && Number(rows[0].requester_id) !== me.id)
  ) {
    res.status(404).json({ error: "PR tidak ditemukan" });
    return;
  }
  const p = rows[0];
  const [items] = await pool.query<RowDataPacket[]>(
    `SELECT id, item_name, qty, est_price
       FROM purchase_request_items
      WHERE request_id = ? AND item_type = 'asset'
      ORDER BY id`,
    [id],
  );
  const ids = items.map((i) => Number(i.id));
  let linked: RowDataPacket[] = [];
  if (ids.length > 0) {
    const [a] = await pool.query<RowDataPacket[]>(
      `SELECT id, asset_code, pr_item_id FROM assets
        WHERE pr_item_id IN (?) ORDER BY id`,
      [ids],
    );
    linked = a;
  }
  res.json({
    pr: {
      id: Number(p.id),
      code: p.code as string,
      status: p.status as string,
      site: p.site as string,
      entity_code: p.entity_code as string,
      division_code: p.division_code as string | null,
    },
    items: items.map((i) => ({
      id: Number(i.id),
      item_name: i.item_name as string,
      qty: Number(i.qty),
      est_price: i.est_price === null ? null : Number(i.est_price),
      assets: linked
        .filter((a) => Number(a.pr_item_id) === Number(i.id))
        .map((a) => ({ id: Number(a.id), asset_code: a.asset_code as string })),
    })),
  });
});
