import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";
import { isValidAssetCode } from "../lib/assetCode.js";

// Rute ADMIN lelang. Waktu disimpan UTC dan dibandingkan dengan UTC_TIMESTAMP().
export const auctionsRouter = Router();
auctionsRouter.use(allowRoles("admin", "procurement"));

// Tutup otomatis lot yang waktunya sudah habis (dicek tiap ada akses admin).
auctionsRouter.use(async (_req, _res, next) => {
  try {
    await pool.query(
      "UPDATE auctions SET status = 'closed' WHERE status = 'active' AND ends_at <= UTC_TIMESTAMP()",
    );
  } catch (err) {
    console.error(err);
  }
  next();
});

const STATUSES = ["draft", "active", "closed", "sold", "cancelled"];

const iso = (col: string) =>
  "DATE_FORMAT(" + col + ", '%Y-%m-%dT%H:%i:%sZ')";
const toDb = (v: string) =>
  new Date(v).toISOString().slice(0, 19).replace("T", " ");

const LIST_SQL =
  "SELECT au.id, IF(au.vehicle_id IS NULL, 'asset', 'vehicle') AS source, COALESCE(a.asset_code, v.plate_number) AS asset_code, COALESCE(a.asset_name, TRIM(CONCAT_WS(' ', v.model, v.model_year))) AS asset_name, a.brand AS brand, COALESCE(a.model, v.model) AS model, COALESCE(a.serial_number, v.vin) AS serial_number, " +
  "COALESCE(e.code, '') AS entity_code, COALESCE(e.name, oc.name, '') AS entity_name, au.title, au.description, " +
  "au.start_price, au.bid_step, " +
  iso("au.starts_at") + " AS starts_at, " +
  iso("au.ends_at") + " AS ends_at, " +
  "au.extend_minutes, au.pickup_location, au.pic_name, au.pic_title, au.status, " +
  "(SELECT MAX(b.amount) FROM auction_bids b WHERE b.auction_id = au.id) AS top_bid, " +
  "(SELECT COUNT(*) FROM auction_bids b WHERE b.auction_id = au.id) AS bid_count " +
  "FROM auctions au LEFT JOIN assets a ON a.id = au.asset_id " +
  "LEFT JOIN entities e ON e.id = a.entity_id LEFT JOIN vehicles v ON v.id = au.vehicle_id LEFT JOIN companies oc ON oc.id = v.owner_id ";

function shape(r: RowDataPacket) {
  return {
    ...r,
    start_price: Number(r.start_price),
    bid_step: Number(r.bid_step),
    top_bid: r.top_bid === null ? null : Number(r.top_bid),
    bid_count: Number(r.bid_count),
  };
}

function parseId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

const baseFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  start_price: z.number().positive().max(1e12),
  bid_step: z.number().positive().max(1e12),
  starts_at: z.iso.datetime(),
  ends_at: z.iso.datetime(),
  extend_minutes: z.number().int().min(0).max(60).optional(),
  pickup_location: z.string().trim().max(200).nullable().optional(),
  pic_name: z.string().trim().min(2).max(100),
  pic_title: z.string().trim().min(2).max(80),
};

const createSchema = z.object({
  asset_code: z.string().trim().toUpperCase(),
  source: z.enum(["asset", "vehicle"]).default("asset"),
  ...baseFields,
});
const updateSchema = z.object(baseFields).partial();

auctionsRouter.get("/", async (req, res) => {
  const st = typeof req.query.status === "string" ? req.query.status : "";
  const filtered = STATUSES.includes(st);
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      LIST_SQL +
        (filtered ? "WHERE au.status = ? " : "") +
        "ORDER BY au.id DESC LIMIT 200",
      filtered ? [st] : [],
    );
    res.json(rows.map(shape));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat daftar lelang" });
  }
});

auctionsRouter.get("/candidates", async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.asset_code, a.asset_name, c.name AS category, l.name AS location
         FROM assets a
         JOIN categories c ON c.id = a.category_id
         LEFT JOIN locations l ON l.id = a.location_id
        WHERE a.status = 'Disposed'
          AND NOT EXISTS (
            SELECT 1 FROM auctions au
             WHERE au.asset_id = a.id AND au.status <> 'cancelled')
        ORDER BY a.asset_code LIMIT 500`,
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat daftar aset" });
  }
});

auctionsRouter.get("/candidates/vehicles", async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT v.plate_number AS asset_code,
              TRIM(CONCAT_WS(' ', v.model, v.model_year)) AS asset_name,
              COALESCE(v.vehicle_type, 'Kendaraan') AS category,
              v.pool_location AS location
         FROM vehicles v
        WHERE v.status = 'Disposed'
          AND NOT EXISTS (
            SELECT 1 FROM auctions au
             WHERE au.vehicle_id = v.id AND au.status <> 'cancelled')
        ORDER BY v.plate_number LIMIT 500`,
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat daftar kendaraan" });
  }
});
auctionsRouter.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      LIST_SQL + "WHERE au.id = ?",
      [id],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Lelang tidak ditemukan" });
      return;
    }
    const [bids] = await pool.query<RowDataPacket[]>(
      `SELECT id, bidder_name, bidder_type, company_name, npwp, company_address, pic_title,
              bidder_phone, bidder_email, amount,
              UNIX_TIMESTAMP(created_at) * 1000 AS created_ms
         FROM auction_bids WHERE auction_id = ?
        ORDER BY amount DESC, id ASC LIMIT 200`,
      [id],
    );
    res.json({
      ...shape(rows[0]),
      bids: bids.map((b) => ({
        ...b,
        amount: Number(b.amount),
        created_ms: Number(b.created_ms),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat lelang" });
  }
});

auctionsRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Data tidak valid",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  const d = parsed.data;
  if (d.source === "asset" && !isValidAssetCode(d.asset_code)) {
    res.status(400).json({ error: "Format kode aset tidak valid" });
    return;
  }
  if (new Date(d.ends_at) <= new Date(d.starts_at)) {
    res.status(422).json({ error: "Waktu tutup harus setelah waktu mulai" });
    return;
  }
  try {
    if (d.source === "vehicle") {
      const plate = d.asset_code.replace(/\s+/g, "");
      const [vs] = await pool.query<RowDataPacket[]>(
        "SELECT id, status FROM vehicles WHERE REPLACE(plate_number, ' ', '') = ?",
        [plate],
      );
      if (!vs[0]) {
        res.status(404).json({ error: "Kendaraan tidak ditemukan" });
        return;
      }
      if (vs[0].status !== "Disposed") {
        res.status(422).json({ error: "Hanya kendaraan berstatus Disposed yang bisa dilelang" });
        return;
      }
      const [vex] = await pool.query<RowDataPacket[]>(
        "SELECT id FROM auctions WHERE vehicle_id = ? AND status <> 'cancelled' LIMIT 1",
        [vs[0].id],
      );
      if (vex[0]) {
        res.status(409).json({ error: "Kendaraan ini sudah punya lelang" });
        return;
      }
      const [vins] = await pool.query<ResultSetHeader>(
        `INSERT INTO auctions
           (vehicle_id, title, description, start_price, bid_step, starts_at,
            ends_at, extend_minutes, pickup_location, pic_name, pic_title, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
        [
          vs[0].id,
          d.title,
          d.description ?? null,
          d.start_price,
          d.bid_step,
          toDb(d.starts_at),
          toDb(d.ends_at),
          d.extend_minutes ?? 5,
          d.pickup_location ?? null,
          d.pic_name,
          d.pic_title,
        ],
      );
      res.status(201).json({ id: vins.insertId });
      return;
    }
    const [assets] = await pool.query<RowDataPacket[]>(
      "SELECT id, status FROM assets WHERE asset_code = ?",
      [d.asset_code],
    );
    if (!assets[0]) {
      res.status(404).json({ error: "Aset tidak ditemukan" });
      return;
    }
    if (assets[0].status !== "Disposed") {
      res.status(422).json({
        error: "Hanya aset berstatus Disposed yang bisa dilelang",
      });
      return;
    }
    const [exists] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM auctions WHERE asset_id = ? AND status <> 'cancelled' LIMIT 1",
      [assets[0].id],
    );
    if (exists[0]) {
      res.status(409).json({ error: "Aset ini sudah punya lelang" });
      return;
    }
    const [ins] = await pool.query<ResultSetHeader>(
      `INSERT INTO auctions
         (asset_id, title, description, start_price, bid_step, starts_at,
          ends_at, extend_minutes, pickup_location, pic_name, pic_title, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        assets[0].id,
        d.title,
        d.description ?? null,
        d.start_price,
        d.bid_step,
        toDb(d.starts_at),
        toDb(d.ends_at),
        d.extend_minutes ?? 5,
        d.pickup_location ?? null,
        d.pic_name,
        d.pic_title,
      ],
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal membuat lelang" });
  }
});

auctionsRouter.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Data tidak valid",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  const d = parsed.data;
  try {
    const [cur] = await pool.query<RowDataPacket[]>(
      "SELECT status, " + iso("starts_at") + " AS starts_at, " + iso("ends_at") + " AS ends_at FROM auctions WHERE id = ?",
      [id],
    );
    if (!cur[0]) {
      res.status(404).json({ error: "Lelang tidak ditemukan" });
      return;
    }
    if (cur[0].status !== "draft") {
      res.status(409).json({ error: "Lelang hanya bisa diubah saat masih draft" });
      return;
    }
    const s = d.starts_at ?? (cur[0].starts_at as string);
    const e = d.ends_at ?? (cur[0].ends_at as string);
    if (new Date(e) <= new Date(s)) {
      res.status(422).json({ error: "Waktu tutup harus setelah waktu mulai" });
      return;
    }
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (d.title !== undefined) { sets.push("title = ?"); vals.push(d.title); }
    if (d.description !== undefined) { sets.push("description = ?"); vals.push(d.description); }
    if (d.start_price !== undefined) { sets.push("start_price = ?"); vals.push(d.start_price); }
    if (d.bid_step !== undefined) { sets.push("bid_step = ?"); vals.push(d.bid_step); }
    if (d.starts_at !== undefined) { sets.push("starts_at = ?"); vals.push(toDb(d.starts_at)); }
    if (d.ends_at !== undefined) { sets.push("ends_at = ?"); vals.push(toDb(d.ends_at)); }
    if (d.extend_minutes !== undefined) { sets.push("extend_minutes = ?"); vals.push(d.extend_minutes); }
    if (d.pickup_location !== undefined) { sets.push("pickup_location = ?"); vals.push(d.pickup_location); }
    if (d.pic_name !== undefined) { sets.push("pic_name = ?"); vals.push(d.pic_name); }
    if (d.pic_title !== undefined) { sets.push("pic_title = ?"); vals.push(d.pic_title); }
    if (sets.length === 0) {
      res.json({ ok: true });
      return;
    }
    await pool.query(
      "UPDATE auctions SET " + sets.join(", ") + " WHERE id = ? AND status = 'draft'",
      [...vals, id],
    );
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal menyimpan lelang" });
  }
});

auctionsRouter.post("/:id/publish", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "UPDATE auctions SET status = 'active' WHERE id = ? AND status = 'draft' AND ends_at > UTC_TIMESTAMP()",
      [id],
    );
    if (r.affectedRows === 0) {
      res.status(409).json({
        error: "Tidak bisa dipublikasikan: bukan draft atau waktu tutup sudah lewat",
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mempublikasikan lelang" });
  }
});

auctionsRouter.post("/:id/cancel", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "UPDATE auctions SET status = 'cancelled' WHERE id = ? AND status IN ('draft', 'active', 'closed')",
      [id],
    );
    if (r.affectedRows === 0) {
      res.status(409).json({ error: "Lelang tidak bisa dibatalkan" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal membatalkan lelang" });
  }
});

auctionsRouter.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "DELETE FROM auctions WHERE id = ? AND status = 'draft'",
      [id],
    );
    if (r.affectedRows === 0) {
      res.status(409).json({ error: "Hanya lelang draft yang bisa dihapus" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal menghapus lelang" });
  }
});

auctionsRouter.post("/:id/sold", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "ID lelang tidak valid" });
    return;
  }
  try {
    const [r] = await pool.query<ResultSetHeader>(
      "UPDATE auctions SET status = 'sold' WHERE id = ? AND status = 'closed' " +
        "AND EXISTS (SELECT 1 FROM auction_bids b WHERE b.auction_id = ?)",
      [id, id],
    );
    if (r.affectedRows === 0) {
      res.status(409).json({
        error: "Hanya lelang yang sudah ditutup dan punya pemenang yang bisa ditandai terjual",
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal menandai lelang terjual" });
  }
});