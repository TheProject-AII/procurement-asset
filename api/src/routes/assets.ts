import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { resolveCurrentCode } from "../lib/resolveCode.js";
import { nextAssetCode, type Ref } from "../assetCodeService.js";
import express from "express";
import {
  deletePhoto,
  getPhoto,
  isPhotoSlot,
  isPhotoStorageConfigured,
  MAX_PHOTO_BYTES,
  photoKey,
  putPhoto,
} from "../photoStorage.js";
import { isValidAssetCode } from "../lib/assetCode.js";
import { allowRoles } from "../roleGuard.js";

export const assetsRouter = Router();

const createAssetSchema = z.object({
  entity: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase()),
  category: z
    .string()
    .min(2).max(3)
    .transform((s) => s.toUpperCase()),
  division: z.string().min(1).max(10),
  location: z.string().min(1).max(100),
  asset_name: z.string().min(1).max(255),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  serial_number: z.string().max(100).optional(),
  user_pic: z.string().max(100).optional(),
  employee_id: z.number().int().positive().optional(),
  purchase_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  purchase_price: z.number().nonnegative().optional(),
  pr_item_id: z.number().int().positive().optional(),
  useful_life_years: z.number().int().min(1).max(50).optional(),
  status: z
    .enum(["Active", "Repair", "Borrowed", "Disposed", "Lost"])
    .optional(),
  asset_condition: z.enum(["Excellent", "Good", "Fair", "Damaged"]).optional(),
  remarks: z.string().optional(),
  legacy_asset_id: z.string().max(50).optional(),
});

assetsRouter.post("/", async (req, res) => {
  const parsed = createAssetSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Data tidak valid", issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;

  const conn = await pool.getConnection();
  try {
    const [ent] = await conn.query<RowDataPacket[]>(
      "SELECT id, code FROM entities WHERE code = ?",
      [d.entity],
    );
    const [cat] = await conn.query<RowDataPacket[]>(
      "SELECT id, code, default_useful_life_years FROM categories WHERE code = ?",
      [d.category],
    );
    const [div] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM divisions WHERE code = ?",
      [d.division],
    );
    const [loc] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM locations WHERE name = ?",
      [d.location],
    );
    let picName: string | null = d.user_pic ?? null;
    let employeeId: number | null = null;
    if (d.employee_id !== undefined) {
      const [emp] = await conn.query<RowDataPacket[]>(
        "SELECT id, name FROM employees WHERE id = ?",
        [d.employee_id],
      );
      if (!emp[0]) {
        res.status(422).json({ error: "Karyawan tidak ditemukan" });
        return;
      }
      employeeId = emp[0].id as number;
      picName = emp[0].name as string;
    }
    if (!ent[0] || !cat[0] || !div[0] || !loc[0]) {
      res.status(422).json({
        error: "entity, category, division, atau location tidak dikenal",
      });
      return;
    }

    await conn.beginTransaction();
    if (d.brand) void rememberBrand(d.brand);
    const purchaseParts = d.purchase_date
      ? d.purchase_date.split("-").map(Number)
      : null;
    const provisional = purchaseParts === null;
    const codeDate = purchaseParts
      ? new Date(purchaseParts[0], purchaseParts[1] - 1, 1)
      : new Date();
    if (d.pr_item_id !== undefined) {
      const [pi] = await conn.query<RowDataPacket[]>(
        `SELECT i.qty, i.item_type, p.status,
                (SELECT COUNT(*) FROM assets a WHERE a.pr_item_id = i.id) AS used
           FROM purchase_request_items i
           JOIN purchase_requests p ON p.id = i.request_id
          WHERE i.id = ? FOR UPDATE`,
        [d.pr_item_id],
      );
      if (!pi[0] || pi[0].item_type !== "asset" || pi[0].status !== "received") {
        await conn.rollback();
        res.status(422).json({
          error: "Item PR tidak valid atau barang belum diterima",
        });
        return;
      }
      if (Number(pi[0].used) >= Number(pi[0].qty)) {
        await conn.rollback();
        res.status(422).json({
          error: "Semua unit item PR ini sudah didaftarkan",
        });
        return;
      }
    }
    const assetCode = await nextAssetCode(
      conn,
      ent[0] as Ref,
      cat[0] as Ref,
      codeDate,
    );
    await conn.query(
      `INSERT INTO assets
        (asset_code, code_provisional, legacy_asset_id, entity_id, category_id, division_id, location_id,
         asset_name, brand, model, serial_number, user_pic, employee_id, purchase_date, purchase_price,
         useful_life_years, status, asset_condition, remarks, pr_item_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        assetCode,
        provisional ? 1 : 0,
        d.legacy_asset_id ?? null,
        ent[0].id,
        cat[0].id,
        div[0].id,
        loc[0].id,
        d.asset_name,
        d.brand ?? null,
        d.model ?? null,
        d.serial_number ?? null,
        picName,
        employeeId,
        d.purchase_date ?? null,
        d.purchase_price ?? null,
        d.useful_life_years ?? cat[0].default_useful_life_years,
        d.status ?? "Active",
        d.asset_condition ?? "Good",
        d.remarks ?? null,
        d.pr_item_id ?? null,
      ],
    );
    await conn.commit();
    res.status(201).json({ asset_code: assetCode, code_provisional: provisional });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ error: "Gagal menyimpan aset" });
  } finally {
    conn.release();
  }
});

assetsRouter.get("/employees", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  try {
    const like = `%${q}%`;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, nik, name, department, position FROM employees
       WHERE is_active = 1 AND (? = '' OR name LIKE ? OR nik LIKE ? OR email LIKE ?)
       ORDER BY name LIMIT 20`,
      [q, like, like, like],
    );
    res.json({ data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat daftar karyawan" });
  }
});
assetsRouter.get("/master", async (_req, res) => {
  try {
    const [entities] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM entities ORDER BY code",
    );
    const [categories] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM categories ORDER BY code",
    );
    const [divisions] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM divisions ORDER BY code",
    );
    const [locations] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM locations ORDER BY name",
    );
    const [brandRows] = await pool.query<RowDataPacket[]>(
      "SELECT name FROM brands ORDER BY name",
    );
    res.json({
      entities,
      categories,
      divisions,
      locations,
      brands: brandRows.map((b) => b.name as string),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memuat data master" });
  }
});
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().optional(),
  entity: z.string().trim().toUpperCase().optional(),
  category: z.string().trim().toUpperCase().optional(),
  status: z
    .enum(["Active", "Repair", "Borrowed", "Disposed", "Lost"])
    .optional(),
  location: z.string().trim().optional(),
  sort: z
    .enum([
      "asset_code",
      "asset_name",
      "serial_number",
      "entity",
      "category",
      "division",
      "location",
      "user_pic",
      "purchase_date",
      "purchase_price",
      "status",
      "asset_condition",
    ])
    .optional(),
  dir: z.enum(["asc", "desc"]).default("asc"),
});

const SORT_COLUMNS = {
  asset_code: "a.asset_code",
  asset_name: "a.asset_name",
  serial_number: "a.serial_number",
  entity: "e.code",
  category: "c.code",
  division: "d.code",
  location: "l.name",
  user_pic: "a.user_pic",
  purchase_date: "a.purchase_date",
  purchase_price: "a.purchase_price",
  status: "a.status",
  asset_condition: "a.asset_condition",
} as const;

const LIST_FROM = `
  FROM assets a
  JOIN entities e ON e.id = a.entity_id
  JOIN categories c ON c.id = a.category_id
  JOIN divisions d ON d.id = a.division_id
  JOIN locations l ON l.id = a.location_id
`;

assetsRouter.get("/", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: "Parameter tidak valid",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  const { page, limit, q, entity, category, status, location, sort, dir } =
    parsed.data;

  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q) {
    where.push(
      "(a.asset_code LIKE ? OR a.asset_name LIKE ? OR a.legacy_asset_id LIKE ? OR a.serial_number LIKE ?)",
    );
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (entity) {
    where.push("e.code = ?");
    params.push(entity);
  }
  if (category) {
    where.push("c.code = ?");
    params.push(category);
  }
  if (status) {
    where.push("a.status = ?");
    params.push(status);
  }
  if (location) {
    where.push("l.name = ?");
    params.push(location);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const orderBy = sort
    ? `${SORT_COLUMNS[sort]} IS NULL, ${SORT_COLUMNS[sort]} ${
        dir === "desc" ? "DESC" : "ASC"
      }, a.id DESC`
    : "a.id DESC";
  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total ${LIST_FROM} ${whereSql}`,
    params,
  );
  const total = Number(countRows[0].total);

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.asset_code, a.code_provisional, a.legacy_asset_id, a.asset_name,
            e.code AS entity, c.code AS category, c.name AS category_name,
            d.code AS division, l.name AS location,
            a.serial_number, a.user_pic, a.purchase_date, a.purchase_price, a.useful_life_years,
            a.status, a.asset_condition, a.created_at
     ${LIST_FROM} ${whereSql}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit],
  );

  res.json({
    data: rows.map((r) => ({
      ...r,
      purchase_price:
        r.purchase_price === null ? null : Number(r.purchase_price),
    })),
    page,
    limit,
    total,
    total_pages: Math.max(1, Math.ceil(total / limit)),
  });
});

async function findAssetId(code: string): Promise<number | null> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM assets WHERE asset_code = ?",
    [code],
  );
  return rows.length > 0 ? Number(rows[0].id) : null;
}

const photoBody = express.raw({ type: "image/jpeg", limit: MAX_PHOTO_BYTES });

assetsRouter.get("/:code/photos", async (req, res) => {
  const code = req.params.code.toUpperCase();
  if (!isValidAssetCode(code)) {
    res.status(400).json({ error: "Format kode aset tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.slot, p.size_bytes, UNIX_TIMESTAMP(p.updated_at) AS version
       FROM asset_photos p
       JOIN assets a ON a.id = p.asset_id
      WHERE a.asset_code = ?`,
    [code],
  );
  res.json({
    configured: isPhotoStorageConfigured(),
    photos: rows.map((r) => ({
      slot: r.slot as string,
      size_bytes: Number(r.size_bytes),
      version: Number(r.version),
    })),
  });
});

assetsRouter.put("/:code/photos/:slot", photoBody, async (req, res) => {
  const code = req.params.code.toUpperCase();
  const slot = req.params.slot;
  if (!isValidAssetCode(code) || !isPhotoSlot(slot)) {
    res.status(400).json({ error: "Kode aset atau slot foto tidak valid" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum dikonfigurasi" });
    return;
  }
  const body: unknown = req.body;
  if (
    !Buffer.isBuffer(body) ||
    body.length < 4 ||
    body[0] !== 0xff ||
    body[1] !== 0xd8 ||
    body[2] !== 0xff
  ) {
    res.status(400).json({ error: "Foto harus berformat JPEG" });
    return;
  }
  const id = await findAssetId(code);
  if (id === null) {
    res.status(404).json({ error: "Aset tidak ditemukan" });
    return;
  }
  const key = photoKey(id, slot);
  try {
    await putPhoto(key, body, "image/jpeg");
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Gagal mengunggah ke penyimpanan foto" });
    return;
  }
  await pool.query(
    `INSERT INTO asset_photos (asset_id, slot, object_key, content_type, size_bytes)
     VALUES (?, ?, ?, 'image/jpeg', ?)
     ON DUPLICATE KEY UPDATE object_key = VALUES(object_key),
       size_bytes = VALUES(size_bytes), updated_at = CURRENT_TIMESTAMP`,
    [id, slot, key, body.length],
  );
  res.json({ slot, size_bytes: body.length });
});

assetsRouter.get("/:code/photos/:slot", async (req, res) => {
  const code = req.params.code.toUpperCase();
  const slot = req.params.slot;
  if (!isValidAssetCode(code) || !isPhotoSlot(slot)) {
    res.status(400).json({ error: "Kode aset atau slot foto tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.object_key FROM asset_photos p
       JOIN assets a ON a.id = p.asset_id
      WHERE a.asset_code = ? AND p.slot = ?`,
    [code, slot],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Foto belum ada" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum dikonfigurasi" });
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
  res.setHeader("Cache-Control", "private, max-age=300");
  obj.stream.on("error", () => res.destroy());
  obj.stream.pipe(res);
});

assetsRouter.delete("/:code/photos/:slot", async (req, res) => {
  const code = req.params.code.toUpperCase();
  const slot = req.params.slot;
  if (!isValidAssetCode(code) || !isPhotoSlot(slot)) {
    res.status(400).json({ error: "Kode aset atau slot foto tidak valid" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum dikonfigurasi" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.asset_id, p.object_key FROM asset_photos p
       JOIN assets a ON a.id = p.asset_id
      WHERE a.asset_code = ? AND p.slot = ?`,
    [code, slot],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Foto belum ada" });
    return;
  }
  try {
    await deletePhoto(rows[0].object_key as string);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Gagal menghapus dari penyimpanan foto" });
    return;
  }
  await pool.query(
    "DELETE FROM asset_photos WHERE asset_id = ? AND slot = ?",
    [rows[0].asset_id, slot],
  );
  res.json({ ok: true });
});
assetsRouter.delete(
  "/:code",
  allowRoles("admin", "procurement"),
  async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    if (!isValidAssetCode(code)) {
      res.status(400).json({ error: "Format kode aset tidak valid" });
      return;
    }
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM assets WHERE asset_code = ?",
      [code],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Aset tidak ditemukan" });
      return;
    }
    const id = rows[0].id as number;
    try {
      const [photos] = await pool.query<RowDataPacket[]>(
        "SELECT object_key FROM asset_photos WHERE asset_id = ?",
        [id],
      );
      if (photos.length > 0) {
        if (!isPhotoStorageConfigured()) {
          res.status(503).json({ error: "Penyimpanan foto belum dikonfigurasi" });
          return;
        }
        for (const p of photos) {
          await deletePhoto(p.object_key as string);
        }
      }
    } catch (err) {
      console.error(err);
      res.status(502).json({ error: "Gagal menghapus foto dari penyimpanan" });
      return;
    }
    try {
      await pool.query("DELETE FROM assets WHERE id = ?", [id]);
      res.json({ ok: true, asset_code: code });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Gagal menghapus aset" });
    }
  },
);
async function rememberBrand(name: string): Promise<void> {
  const n = name.trim();
  if (!n) return;
  try {
    await pool.query("INSERT IGNORE INTO brands (name) VALUES (?)", [
      n.slice(0, 100),
    ]);
  } catch (err) {
    console.error(err);
  }
}

const updateAssetSchema = z.object({
  asset_name: z.string().min(1).max(255).optional(),
  brand: z.string().max(100).nullable().optional(),
  model: z.string().max(100).nullable().optional(),
  serial_number: z.string().max(100).nullable().optional(),
  user_pic: z.string().max(100).nullable().optional(),
  employee_id: z.number().int().positive().nullable().optional(),
  division: z.string().min(1).max(20).optional(),
  location: z.string().min(1).max(150).optional(),
  entity: z.string().min(1).max(20).optional(),
  category: z.string().min(1).max(20).optional(),
  purchase_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  purchase_price: z.number().nonnegative().nullable().optional(),
  useful_life_years: z.number().int().min(1).max(50).optional(),
  status: z.enum(["Active", "Repair", "Borrowed", "Disposed", "Lost"]).optional(),
  asset_condition: z.enum(["Excellent", "Good", "Fair", "Damaged"]).optional(),
  remarks: z.string().max(2000).nullable().optional(),
});

assetsRouter.patch("/:code", async (req, res) => {
  const code = req.params.code.toUpperCase();
  if (!isValidAssetCode(code)) {
    res.status(400).json({ error: "Format kode aset tidak valid" });
    return;
  }
  const parsed = updateAssetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT a.id, a.code_provisional, a.entity_id, a.category_id, a.purchase_date,
              e.code AS ent_code, c.code AS cat_code
         FROM assets a
         JOIN entities e ON e.id = a.entity_id
         JOIN categories c ON c.id = a.category_id
        WHERE a.asset_code = ?
        FOR UPDATE`,
      [code],
    );
    if (rows.length === 0) {
      await conn.rollback();
      res.status(404).json({ error: "Aset tidak ditemukan" });
      return;
    }
    const row = rows[0];
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(d)) {
      if (value !== undefined) fields[key] = value;
    }

    if (typeof d.employee_id === "number") {
      const [emp] = await conn.query<RowDataPacket[]>(
        "SELECT name FROM employees WHERE id = ?",
        [d.employee_id],
      );
      if (emp.length === 0) {
        await conn.rollback();
        res.status(400).json({ error: "Karyawan tidak ditemukan" });
        return;
      }
      fields.user_pic = emp[0].name;
    }

    if (typeof d.division === "string") {
      const [dv] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM divisions WHERE code = ?",
        [d.division],
      );
      if (dv.length === 0) {
        await conn.rollback();
        res.status(400).json({ error: "Divisi tidak ditemukan" });
        return;
      }
      fields.division_id = dv[0].id;
    }
    if (typeof d.location === "string") {
      const [lc] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM locations WHERE name = ?",
        [d.location],
      );
      if (lc.length === 0) {
        await conn.rollback();
        res.status(400).json({ error: "Lokasi tidak ditemukan" });
        return;
      }
      fields.location_id = lc[0].id;
    }
    delete fields.division;
    delete fields.location;

    const provisional = Number(row.code_provisional) === 1;
    let ent = { id: row.entity_id as number, code: row.ent_code as string };
    let cat = { id: row.category_id as number, code: row.cat_code as string };
    let refChanged = false;
    if (d.entity !== undefined || d.category !== undefined) {
      const [me] = await conn.query<RowDataPacket[]>(
        "SELECT role, is_active FROM users WHERE id = ?",
        [(res.locals.user as { id: number }).id],
      );
      if (me.length === 0 || !me[0].is_active || !["admin", "procurement"].includes(me[0].role as string)) {
        await conn.rollback();
        res
          .status(403)
          .json({ error: "Hanya admin yang boleh mengubah entity atau kategori" });
        return;
      }
      if (typeof d.entity === "string" && d.entity !== row.ent_code) {
        const [en] = await conn.query<RowDataPacket[]>(
          "SELECT id, code FROM entities WHERE code = ?",
          [d.entity],
        );
        if (en.length === 0) {
          await conn.rollback();
          res.status(400).json({ error: "Entity tidak ditemukan" });
          return;
        }
        ent = { id: en[0].id as number, code: en[0].code as string };
        fields.entity_id = en[0].id;
        refChanged = true;
      }
      if (typeof d.category === "string" && d.category !== row.cat_code) {
        const [ct] = await conn.query<RowDataPacket[]>(
          "SELECT id, code FROM categories WHERE code = ?",
          [d.category],
        );
        if (ct.length === 0) {
          await conn.rollback();
          res.status(400).json({ error: "Kategori tidak ditemukan" });
          return;
        }
        cat = { id: ct[0].id as number, code: ct[0].code as string };
        fields.category_id = ct[0].id;
        refChanged = true;
      }
    }
    delete fields.entity;
    delete fields.category;

    let newCode = code;
    if (d.purchase_date === null && !provisional) {
      await conn.rollback();
      res.status(400).json({ error: "Tanggal beli tidak boleh dikosongkan" });
      return;
    }
    if (provisional && typeof d.purchase_date === "string") {
      const [y, m] = d.purchase_date.split("-").map(Number);
      newCode = await nextAssetCode(conn, ent, cat, new Date(y, m - 1, 1));
      fields.asset_code = newCode;
      fields.code_provisional = 0;
    } else if (refChanged) {
      let when = new Date();
      if (!provisional) {
        const pd =
          typeof d.purchase_date === "string"
            ? d.purchase_date
            : (row.purchase_date as string | null);
        if (pd) {
          const [y, m] = pd.split("-").map(Number);
          when = new Date(y, m - 1, 1);
        }
      }
      newCode = await nextAssetCode(conn, ent, cat, when);
      fields.asset_code = newCode;
    }

    if (typeof d.brand === "string") void rememberBrand(d.brand);
    const keys = Object.keys(fields);
    if (keys.length === 0) {
      await conn.rollback();
      res.status(400).json({ error: "Tidak ada perubahan" });
      return;
    }
    await conn.query(
      `UPDATE assets SET ${keys.map((k) => k + " = ?").join(", ")} WHERE id = ?`,
      [...keys.map((k) => fields[k]), row.id],
    );
    if (newCode !== code) {
      await conn.query(
        "INSERT INTO asset_code_history (asset_id, old_code, new_code, changed_by) VALUES (?, ?, ?, ?)",
        [row.id, code, newCode, (res.locals.user as { id: number }).id],
      );
    }
    await conn.commit();
    res.json({
      asset_code: newCode,
      code_changed: newCode !== code,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ error: "Gagal menyimpan perubahan" });
  } finally {
    conn.release();
  }
});
assetsRouter.get("/:code", async (req, res) => {
  const code = req.params.code.toUpperCase();
  if (!isValidAssetCode(code)) {
    res.status(400).json({ error: "Format kode aset tidak valid" });
    return;
  }

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.asset_code, a.code_provisional, a.legacy_asset_id, a.asset_name, a.brand, a.model, a.serial_number,
            e.code AS entity, c.code AS category, c.name AS category_name,
            d.code AS division, l.name AS location, a.user_pic,
            a.purchase_date, a.purchase_price, a.useful_life_years,
            a.status, a.asset_condition, a.remarks, a.created_at, a.updated_at
     FROM assets a
     JOIN entities e ON e.id = a.entity_id
     JOIN categories c ON c.id = a.category_id
     JOIN divisions d ON d.id = a.division_id
     JOIN locations l ON l.id = a.location_id
     WHERE a.asset_code = ?`,
    [(await resolveCurrentCode(code)) ?? code],
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Aset tidak ditemukan" });
    return;
  }
  res.json(rows[0]);
});
