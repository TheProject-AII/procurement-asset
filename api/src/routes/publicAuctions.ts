import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool } from "../db.js";
import {
  getPhoto,
  isPhotoSlot,
  isVehiclePhotoSlot,
  isPhotoStorageConfigured,
} from "../photoStorage.js";

// Rute PUBLIK lelang (tanpa login). Tanpa kode aset, PIC, harga beli,
// nomor WA, atau email penawar. Nama penawar disamarkan.
export const publicAuctionsRouter = Router();

publicAuctionsRouter.use(
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

const iso = (col: string) =>
  "DATE_FORMAT(" + col + ", '%Y-%m-%dT%H:%i:%sZ')";

const PHASE_SQL =
  "CASE WHEN au.status = 'sold' THEN 'sold' " +
  "WHEN au.status = 'closed' THEN 'ended' " +
  "WHEN au.starts_at > UTC_TIMESTAMP() THEN 'upcoming' " +
  "WHEN au.ends_at <= UTC_TIMESTAMP() THEN 'ended' " +
  "ELSE 'running' END";

const BASE_SQL =
  "SELECT au.id, au.title, au.description, au.start_price, au.bid_step, " +
  iso("au.starts_at") + " AS starts_at, " +
  iso("au.ends_at") + " AS ends_at, " +
  "au.pickup_location, IF(au.vehicle_id IS NULL, 'asset', 'vehicle') AS source, COALESCE(c.name, v.vehicle_type, 'Kendaraan') AS category, a.brand, COALESCE(a.model, v.model) AS model, " +
  "COALESCE(a.asset_condition, '') AS asset_condition, v.plate_number AS vehicle_plate, v.model_year AS vehicle_year, v.color AS vehicle_color, " +
  PHASE_SQL + " AS phase, " +
  iso("UTC_TIMESTAMP()") + " AS server_time, " +
  "(SELECT MAX(b.amount) FROM auction_bids b WHERE b.auction_id = au.id) AS top_bid, " +
  "(SELECT COUNT(*) FROM auction_bids b WHERE b.auction_id = au.id) AS bid_count, " +
  "COALESCE((SELECT p.slot FROM asset_photos p WHERE p.asset_id = au.asset_id " +
  "ORDER BY FIELD(p.slot, 'depan', 'atas', 'bawah', 'samping') LIMIT 1), " +
  "(SELECT p.slot FROM vehicle_photos p WHERE p.vehicle_id = au.vehicle_id " +
  "ORDER BY FIELD(p.slot, 'depan', 'belakang', 'kiri', 'kanan', 'interior', 'odometer') LIMIT 1)) AS cover_slot " +
  "FROM auctions au " +
  "LEFT JOIN assets a ON a.id = au.asset_id " +
  "LEFT JOIN categories c ON c.id = a.category_id LEFT JOIN vehicles v ON v.id = au.vehicle_id ";

function shape(r: RowDataPacket) {
  const start = Number(r.start_price);
  const step = Number(r.bid_step);
  const top = r.top_bid === null ? null : Number(r.top_bid);
  return {
    id: Number(r.id),
    title: r.title as string,
    description: r.description as string | null,
    category: r.category as string,
    brand: r.brand as string | null,
    model: r.model as string | null,
    asset_condition: r.asset_condition as string,
    source: r.source as string,
    plate_masked: r.vehicle_plate ? maskPlate(r.vehicle_plate as string) : null,
    vehicle_year: r.vehicle_year === null || r.vehicle_year === undefined ? null : Number(r.vehicle_year),
    vehicle_color: (r.vehicle_color ?? null) as string | null,
    start_price: start,
    bid_step: step,
    top_bid: top,
    bid_count: Number(r.bid_count),
    min_next_bid: top === null ? start : top + step,
    starts_at: r.starts_at as string,
    ends_at: r.ends_at as string,
    pickup_location: r.pickup_location as string | null,
    phase: r.phase as string,
    server_time: r.server_time as string,
    cover_slot: r.cover_slot as string | null,
  };
}

// Nopol disamarkan: kode wilayah dan huruf belakang tetap, dua angka terakhir jadi bintang
function maskPlate(plate: string): string {
  const m = plate.trim().toUpperCase().match(/^([A-Z]{1,2})\s*(\d{1,4})\s*([A-Z]{0,3})$/);
  if (!m) return plate.trim().slice(0, 1) + "***";
  const digits = m[2].length > 2 ? m[2].slice(0, m[2].length - 2) + "**" : "**";
  return m[1] + " " + digits + (m[3] ? " " + m[3] : "");
}

function maskName(name: string): string {
  const s = name.trim();
  const keep = Math.min(3, Math.max(1, s.length - 1));
  return s.slice(0, keep) + "***";
}

function parseId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

publicAuctionsRouter.get("/", async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      BASE_SQL +
        "WHERE au.status = 'active' AND au.ends_at > UTC_TIMESTAMP() " +
        "ORDER BY au.ends_at ASC LIMIT 100",
    );
    const items = rows.map(shape);
    res.json({
      server_time: items[0]?.server_time ?? new Date().toISOString(),
      items,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat daftar lelang" });
  }
});

publicAuctionsRouter.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({ error: "Lelang tidak ditemukan" });
    return;
  }
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      BASE_SQL +
        "WHERE au.id = ? AND au.status IN ('active', 'closed', 'sold')",
      [id],
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Lelang tidak ditemukan" });
      return;
    }
    const [photos] = await pool.query<RowDataPacket[]>(
      "SELECT p.slot, FIELD(p.slot, 'depan', 'atas', 'bawah', 'samping') AS ord FROM asset_photos p " +
        "JOIN auctions au ON au.asset_id = p.asset_id WHERE au.id = ? " +
        "UNION ALL SELECT p.slot, FIELD(p.slot, 'depan', 'belakang', 'kiri', 'kanan', 'interior', 'odometer') AS ord " +
        "FROM vehicle_photos p JOIN auctions au ON au.vehicle_id = p.vehicle_id WHERE au.id = " + String(id) + " " +
        "ORDER BY ord",
      [id],
    );
    const [bids] = await pool.query<RowDataPacket[]>(
      "SELECT id, bidder_name, amount, UNIX_TIMESTAMP(created_at) * 1000 AS created_ms " +
        "FROM auction_bids WHERE auction_id = ? " +
        "ORDER BY amount DESC, id ASC LIMIT 30",
      [id],
    );
    res.json({
      ...shape(rows[0]),
      photos: photos.map((p) => p.slot as string),
      bids: bids.map((b) => ({
        id: Number(b.id),
        name: maskName(b.bidder_name as string),
        amount: Number(b.amount),
        created_ms: Number(b.created_ms),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat lelang" });
  }
});

publicAuctionsRouter.get("/:id/photos/:slot", async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (!id || !(isPhotoSlot(slot) || isVehiclePhotoSlot(slot))) {
    res.status(404).json({ error: "Foto tidak ditemukan" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum dikonfigurasi" });
    return;
  }
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT p.object_key FROM asset_photos p " +
        "JOIN auctions au ON au.asset_id = p.asset_id " +
        "WHERE au.id = ? AND au.status IN ('active', 'closed', 'sold') AND p.slot = ? " +
        "UNION ALL SELECT p.object_key FROM vehicle_photos p " +
        "JOIN auctions au ON au.vehicle_id = p.vehicle_id " +
        "WHERE au.id = " + String(id) + " AND au.status IN ('active', 'closed', 'sold') AND p.slot = " + pool.escape(slot),
      [id, slot],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Foto tidak ditemukan" });
      return;
    }
    const obj = await getPhoto(rows[0].object_key as string);
    if (!obj) {
      res.status(404).json({ error: "File foto tidak ditemukan" });
      return;
    }
    res.setHeader("Content-Type", obj.contentType);
    if (obj.length !== undefined) {
      res.setHeader("Content-Length", String(obj.length));
    }
    res.setHeader("Cache-Control", "public, max-age=300");
    obj.stream.on("error", () => res.destroy());
    obj.stream.pipe(res);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Gagal memuat foto" });
  }
});

const bidLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Terlalu banyak percobaan, coba lagi sebentar" },
});

const bidSchema = z.object({
  name: z
    .string()
    .trim()
    .transform((s) => s.replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(3)
        .max(100)
        .regex(/^[A-Za-z][A-Za-z.'\-, ]*$/)
        
    ),
  phone: z
    .string()
    .trim()
    .transform((s) => s.replace(/[\s.\-()]/g, ""))
    .pipe(z.string().regex(/^(\+62|62|0)8\d{7,12}$/)),
  email: z.string().trim().toLowerCase().max(150).pipe(z.email()),
  amount: z.number().int().positive().max(1e12),
  single_name: z.boolean().optional(),
  type: z.enum(["personal", "company"]).optional(),
  company_name: z.string().trim().max(150).optional(),
  npwp: z.string().trim().max(30).optional(),
  company_address: z.string().trim().max(255).optional(),
  pic_title: z.string().trim().max(80).optional(),
})
  .refine((d) => d.name.split(" ").length >= 2 || d.single_name === true, {
    path: ["name"],
  })
  .refine((d) => d.type !== "company" || (d.company_name ?? "").length >= 3, {
    path: ["company_name"],
  })
  .refine(
    (d) => d.type !== "company" || /^\d{15,16}$/.test((d.npwp ?? "").replace(/\D/g, "")),
    { path: ["npwp"] },
  )
  .refine((d) => d.type !== "company" || (d.company_address ?? "").length >= 10, {
    path: ["company_address"],
  })
  .refine((d) => d.type !== "company" || (d.pic_title ?? "").length >= 2, {
    path: ["pic_title"],
  });

const rp = (n: number) => "Rp " + n.toLocaleString("id-ID");

publicAuctionsRouter.post("/:id/bids", bidLimiter, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({ error: "Lelang tidak ditemukan" });
    return;
  }
  const parsed = bidSchema.safeParse(req.body);
  if (!parsed.success) {
    const f = parsed.error.flatten().fieldErrors;
    const error = f.name
      ? "Nama harus lengkap sesuai KTP (hanya huruf). Jika di KTP hanya satu kata, centang kotak konfirmasi"
      : f.phone
        ? "Nomor WA tidak valid (contoh 0812xxxxxxxx)"
        : f.email
          ? "Email tidak valid"
          : "Nominal tawaran tidak valid";
    res.status(400).json({ error });
    return;
  }
  const d = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT start_price, bid_step, extend_minutes, status, " +
        "(starts_at <= UTC_TIMESTAMP() AND ends_at > UTC_TIMESTAMP()) AS open_now, " +
        "TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), ends_at) AS secs_left " +
        "FROM auctions WHERE id = ? FOR UPDATE",
      [id],
    );
    const a = rows[0];
    if (!a || a.status !== "active") {
      await conn.rollback();
      res.status(404).json({ error: "Lelang tidak ditemukan" });
      return;
    }
    if (!Number(a.open_now)) {
      await conn.rollback();
      res.status(409).json({ error: "Lelang belum dimulai atau sudah berakhir" });
      return;
    }
    const start = Number(a.start_price);
    const step = Number(a.bid_step);
    const [tops] = await conn.query<RowDataPacket[]>(
      "SELECT amount, bidder_email FROM auction_bids WHERE auction_id = ? " +
        "ORDER BY amount DESC, id ASC LIMIT 1",
      [id],
    );
    const top = tops[0];
    if (top && String(top.bidder_email).toLowerCase() === d.email) {
      await conn.rollback();
      res.status(409).json({ error: "Tawaran Anda saat ini sudah tertinggi" });
      return;
    }
    const min = top ? Number(top.amount) + step : start;
    if (d.amount < min) {
      await conn.rollback();
      res.status(409).json({ error: "Tawaran minimal " + rp(min) });
      return;
    }
    if ((d.amount - start) % step !== 0) {
      await conn.rollback();
      res.status(422).json({
        error: "Tawaran harus kelipatan " + rp(step) + " dari harga awal",
      });
      return;
    }
    const [ins] = await conn.query<ResultSetHeader>(
      "INSERT INTO auction_bids (auction_id, bidder_name, bidder_type, company_name, npwp, " +
        "company_address, pic_title, bidder_phone, bidder_email, amount, ip) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        id,
        d.name,
        d.type === "company" ? "company" : "personal",
        d.type === "company" ? d.company_name ?? null : null,
        d.type === "company" ? (d.npwp ?? "").replace(/\D/g, "") : null,
        d.type === "company" ? d.company_address ?? null : null,
        d.type === "company" ? d.pic_title ?? null : null,
        d.phone,
        d.email,
        d.amount,
        req.ip ?? null,
      ],
    );
    const extend = Number(a.extend_minutes);
    let extended = false;
    if (extend > 0 && Number(a.secs_left) <= extend * 60) {
      await conn.query(
        "UPDATE auctions SET ends_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE) WHERE id = ?",
        [extend, id],
      );
      extended = true;
    }
    const [e] = await conn.query<RowDataPacket[]>(
      "SELECT " + iso("ends_at") + " AS ends_at FROM auctions WHERE id = ?",
      [id],
    );
    await conn.commit();
    res.status(201).json({
      ok: true,
      id: ins.insertId,
      amount: d.amount,
      ends_at: e[0].ends_at as string,
      extended,
    });
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    console.error(err);
    res.status(500).json({ error: "Gagal mengirim tawaran" });
  } finally {
    conn.release();
  }
});