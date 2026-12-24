import express, { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";
import { allowRoles } from "../roleGuard.js";
import {
  DOC_CONTENT_TYPES,
  MAX_DOC_BYTES,
  MAX_PHOTO_BYTES,
  deletePhoto,
  getPhoto,
  isPhotoStorageConfigured,
  isVehicleDocSlot,
  isVehiclePhotoSlot,
  putPhoto,
  vehicleDocKey,
  vehiclePhotoKey,
} from "../photoStorage.js";

// Foto unit (lihat: admin, procurement, staff) dan dokumen STNK/BPKB (HANYA admin, procurement).
// Semua berkas lewat API ini (bucket privat), tidak ada link langsung.
export const vehicleFilesRouter = Router();

const canRead = allowRoles("admin", "procurement", "staff", "so");
const canWrite = allowRoles("admin", "procurement");
const canPhoto = allowRoles("admin", "procurement", "so");
const canDoc = allowRoles("admin", "procurement", "so");
const photoBody = express.raw({ type: "image/jpeg", limit: MAX_PHOTO_BYTES });
const docBody = express.raw({ type: Object.keys(DOC_CONTENT_TYPES), limit: MAX_DOC_BYTES });

function parseId(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function vehicleExists(id: number): Promise<boolean> {
  const [r] = await pool.query<RowDataPacket[]>("SELECT id FROM vehicles WHERE id = ?", [id]);
  return r.length > 0;
}

// Tentukan jenis berkas dari isinya (bukan dari ekstensi atau header)
function sniff(buf: Buffer): "image/jpeg" | "application/pdf" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 4 && buf.toString("latin1", 0, 4) === "%PDF") return "application/pdf";
  return null;
}

// ---------- foto unit ----------
vehicleFilesRouter.get("/:id/photos", canRead, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT slot, size_bytes, UNIX_TIMESTAMP(updated_at) AS version FROM vehicle_photos WHERE vehicle_id = ?",
    [id],
  );
  res.json({
    configured: isPhotoStorageConfigured(),
    photos: rows.map((r) => ({
      slot: String(r.slot),
      size_bytes: Number(r.size_bytes),
      version: Number(r.version),
    })),
  });
});

vehicleFilesRouter.put("/:id/photos/:slot", canPhoto, photoBody, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehiclePhotoSlot(slot)) {
    res.status(400).json({ error: "Slot foto tidak valid" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum diatur" });
    return;
  }
  const body: unknown = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0 || sniff(body) !== "image/jpeg") {
    res.status(400).json({ error: "Foto harus berformat JPEG (maks. 3 MB)" });
    return;
  }
  if (!(await vehicleExists(id))) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  const key = vehiclePhotoKey(id, slot);
  await putPhoto(key, body, "image/jpeg");
  await pool.query(
    `INSERT INTO vehicle_photos (vehicle_id, slot, object_key, content_type, size_bytes)
     VALUES (?, ?, ?, 'image/jpeg', ?)
     ON DUPLICATE KEY UPDATE object_key = VALUES(object_key), size_bytes = VALUES(size_bytes),
                             updated_at = CURRENT_TIMESTAMP`,
    [id, slot, key, body.length],
  );
  res.status(204).end();
});

vehicleFilesRouter.get("/:id/photos/:slot", canRead, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehiclePhotoSlot(slot)) {
    res.status(404).json({ error: "Foto tidak ditemukan" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT object_key FROM vehicle_photos WHERE vehicle_id = ? AND slot = ?",
    [id, slot],
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Foto tidak ditemukan" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum diatur" });
    return;
  }
  const obj = await getPhoto(rows[0].object_key as string);
  if (!obj) {
    res.status(404).json({ error: "Foto tidak ditemukan" });
    return;
  }
  res.setHeader("Content-Type", obj.contentType);
  if (obj.length !== undefined) res.setHeader("Content-Length", String(obj.length));
  res.setHeader("Cache-Control", "private, max-age=86400");
  obj.stream.pipe(res);
});

vehicleFilesRouter.delete("/:id/photos/:slot", canPhoto, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehiclePhotoSlot(slot)) {
    res.status(400).json({ error: "Slot foto tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT object_key FROM vehicle_photos WHERE vehicle_id = ? AND slot = ?",
    [id, slot],
  );
  if (!rows[0]) {
    res.status(204).end();
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan foto belum diatur" });
    return;
  }
  await deletePhoto(rows[0].object_key as string);
  await pool.query("DELETE FROM vehicle_photos WHERE vehicle_id = ? AND slot = ?", [id, slot]);
  res.status(204).end();
});

// ---------- dokumen STNK / BPKB (admin, procurement saja) ----------
vehicleFilesRouter.get("/:id/documents", canDoc, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "ID tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT slot, file_name, content_type, size_bytes, UNIX_TIMESTAMP(updated_at) AS version
       FROM vehicle_documents WHERE vehicle_id = ?`,
    [id],
  );
  res.json({
    configured: isPhotoStorageConfigured(),
    documents: rows.map((r) => ({
      slot: String(r.slot),
      file_name: String(r.file_name),
      content_type: String(r.content_type),
      size_bytes: Number(r.size_bytes),
      version: Number(r.version),
    })),
  });
});

vehicleFilesRouter.put("/:id/documents/:slot", canDoc, docBody, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehicleDocSlot(slot)) {
    res.status(400).json({ error: "Slot dokumen tidak valid" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan berkas belum diatur" });
    return;
  }
  const body: unknown = req.body;
  const declared = String(req.headers["content-type"] ?? "").split(";")[0].trim();
  const real = Buffer.isBuffer(body) && body.length > 0 ? sniff(body) : null;
  if (!Buffer.isBuffer(body) || real === null || real !== declared) {
    res.status(400).json({ error: "Berkas harus JPG atau PDF (maks. 5 MB)" });
    return;
  }
  if (!(await vehicleExists(id))) {
    res.status(404).json({ error: "Kendaraan tidak ditemukan" });
    return;
  }
  const ext = DOC_CONTENT_TYPES[real];
  const rawName = typeof req.query.name === "string" ? req.query.name : "";
  const fileName = rawName.replace(/[\r\n"\\/]/g, "_").trim().slice(0, 200) || slot + "." + ext;
  const me = res.locals.user as { id: number } | undefined;
  const key = vehicleDocKey(id, slot, ext);

  const [old] = await pool.query<RowDataPacket[]>(
    "SELECT object_key FROM vehicle_documents WHERE vehicle_id = ? AND slot = ?",
    [id, slot],
  );
  await putPhoto(key, body, real);
  await pool.query(
    `INSERT INTO vehicle_documents (vehicle_id, slot, file_name, object_key, content_type, size_bytes, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE file_name = VALUES(file_name), object_key = VALUES(object_key),
                             content_type = VALUES(content_type), size_bytes = VALUES(size_bytes),
                             uploaded_by = VALUES(uploaded_by), updated_at = CURRENT_TIMESTAMP`,
    [id, slot, fileName, key, real, body.length, me?.id ?? null],
  );
  // ganti jenis berkas (misal JPG jadi PDF): hapus berkas lama di bucket
  if (old[0] && String(old[0].object_key) !== key) {
    await deletePhoto(String(old[0].object_key)).catch(() => undefined);
  }
  res.status(204).end();
});

vehicleFilesRouter.get("/:id/documents/:slot", canDoc, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehicleDocSlot(slot)) {
    res.status(404).json({ error: "Dokumen tidak ditemukan" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT object_key, file_name, content_type FROM vehicle_documents WHERE vehicle_id = ? AND slot = ?",
    [id, slot],
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Dokumen tidak ditemukan" });
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan berkas belum diatur" });
    return;
  }
  const obj = await getPhoto(rows[0].object_key as string);
  if (!obj) {
    res.status(404).json({ error: "Berkas tidak ditemukan di penyimpanan" });
    return;
  }
  res.setHeader("Content-Type", String(rows[0].content_type));
  if (obj.length !== undefined) res.setHeader("Content-Length", String(obj.length));
  res.setHeader(
    "Content-Disposition",
    "inline; filename*=UTF-8''" + encodeURIComponent(String(rows[0].file_name)),
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  obj.stream.pipe(res);
});

vehicleFilesRouter.delete("/:id/documents/:slot", canWrite, async (req, res) => {
  const id = parseId(req.params.id);
  const slot = String(req.params.slot);
  if (id === null || !isVehicleDocSlot(slot)) {
    res.status(400).json({ error: "Slot dokumen tidak valid" });
    return;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT object_key FROM vehicle_documents WHERE vehicle_id = ? AND slot = ?",
    [id, slot],
  );
  if (!rows[0]) {
    res.status(204).end();
    return;
  }
  if (!isPhotoStorageConfigured()) {
    res.status(503).json({ error: "Penyimpanan berkas belum diatur" });
    return;
  }
  await deletePhoto(rows[0].object_key as string);
  await pool.query("DELETE FROM vehicle_documents WHERE vehicle_id = ? AND slot = ?", [id, slot]);
  res.status(204).end();
});
