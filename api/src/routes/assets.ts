import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../db.js";
import { nextAssetCode, type Ref } from "../assetCodeService.js";
import { isValidAssetCode } from "../lib/assetCode.js";

export const assetsRouter = Router();

const createAssetSchema = z.object({
  entity: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase()),
  category: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase()),
  division: z.string().min(1).max(10),
  location: z.string().min(1).max(100),
  asset_name: z.string().min(1).max(255),
  brand: z.string().max(100).optional(),
  model: z.string().max(100).optional(),
  serial_number: z.string().max(100).optional(),
  user_pic: z.string().max(100).optional(),
  purchase_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  purchase_price: z.number().nonnegative().optional(),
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
    if (!ent[0] || !cat[0] || !div[0] || !loc[0]) {
      res.status(422).json({
        error: "entity, category, division, atau location tidak dikenal",
      });
      return;
    }

    await conn.beginTransaction();
    const assetCode = await nextAssetCode(conn, ent[0] as Ref, cat[0] as Ref);
    await conn.query(
      `INSERT INTO assets
        (asset_code, legacy_asset_id, entity_id, category_id, division_id, location_id,
         asset_name, brand, model, serial_number, user_pic, purchase_date, purchase_price,
         useful_life_years, status, asset_condition, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        assetCode,
        d.legacy_asset_id ?? null,
        ent[0].id,
        cat[0].id,
        div[0].id,
        loc[0].id,
        d.asset_name,
        d.brand ?? null,
        d.model ?? null,
        d.serial_number ?? null,
        d.user_pic ?? null,
        d.purchase_date ?? null,
        d.purchase_price ?? null,
        d.useful_life_years ?? cat[0].default_useful_life_years,
        d.status ?? "Active",
        d.asset_condition ?? "Good",
        d.remarks ?? null,
      ],
    );
    await conn.commit();
    res.status(201).json({ asset_code: assetCode });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ error: "Gagal menyimpan aset" });
  } finally {
    conn.release();
  }
});

assetsRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(`
    SELECT a.asset_code, a.asset_name, e.code AS entity, c.code AS category,
           c.name AS category_name, d.code AS division, l.name AS location,
           a.user_pic, a.purchase_date, a.purchase_price, a.useful_life_years,
           a.status, a.asset_condition, a.created_at
    FROM assets a
    JOIN entities e ON e.id = a.entity_id
    JOIN categories c ON c.id = a.category_id
    JOIN divisions d ON d.id = a.division_id
    JOIN locations l ON l.id = a.location_id
    ORDER BY a.id DESC
    LIMIT 200
  `);
  res.json(rows);
});

assetsRouter.get("/:code", async (req, res) => {
  const code = req.params.code.toUpperCase();
  if (!isValidAssetCode(code)) {
    res.status(400).json({ error: "Format kode aset tidak valid" });
    return;
  }

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.asset_code, a.legacy_asset_id, a.asset_name, a.brand, a.model, a.serial_number,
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
    [code],
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Aset tidak ditemukan" });
    return;
  }
  res.json(rows[0]);
});
