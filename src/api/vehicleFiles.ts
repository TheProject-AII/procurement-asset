import { ApiError, apiGet } from "./client";
import { resizeToJpeg } from "./photos";

const BASE = import.meta.env.VITE_API_URL ?? "";

export const VEHICLE_PHOTO_SLOTS = [
  { key: "depan", label: "Depan" },
  { key: "belakang", label: "Belakang" },
  { key: "kiri", label: "Kiri" },
  { key: "kanan", label: "Kanan" },
  { key: "interior", label: "Interior" },
  { key: "odometer", label: "Odometer" },
] as const;
export type VehiclePhotoSlot = (typeof VEHICLE_PHOTO_SLOTS)[number]["key"];

export const VEHICLE_DOC_SLOTS = [
  { key: "stnk_1", label: "STNK - Halaman 1" },
  { key: "stnk_2", label: "STNK - Halaman 2" },
  { key: "bpkb_1", label: "BPKB - Halaman 1" },
  { key: "bpkb_2", label: "BPKB - Halaman 2" },
] as const;
export type VehicleDocSlot = (typeof VEHICLE_DOC_SLOTS)[number]["key"];

export const MAX_DOC_BYTES = 5 * 1024 * 1024;

export interface VehiclePhotoInfo {
  slot: VehiclePhotoSlot;
  size_bytes: number;
  version: number;
}
export interface VehicleDocInfo {
  slot: VehicleDocSlot;
  file_name: string;
  content_type: string;
  size_bytes: number;
  version: number;
}

const base = (id: number) => "/api/vehicles/" + id;

export const listVehiclePhotos = (id: number) =>
  apiGet<{ configured: boolean; photos: VehiclePhotoInfo[] }>(base(id) + "/photos");

export const listVehicleDocs = (id: number) =>
  apiGet<{ configured: boolean; documents: VehicleDocInfo[] }>(base(id) + "/documents");

export const vehiclePhotoUrl = (id: number, slot: VehiclePhotoSlot, version: number) =>
  BASE + base(id) + "/photos/" + slot + "?v=" + version;

export const vehicleDocUrl = (id: number, slot: VehicleDocSlot, version: number) =>
  BASE + base(id) + "/documents/" + slot + "?v=" + version;

async function send(path: string, method: string, body?: Blob, contentType?: string) {
  const res = await fetch(BASE + path, {
    method,
    credentials: "include",
    headers: body && contentType ? { "Content-Type": contentType } : undefined,
    body,
  });
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event("auth:unauthorized"));
    let message = "Request failed (" + res.status + ")";
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // respons bukan JSON
    }
    throw new ApiError(res.status, message);
  }
}

export const uploadVehiclePhoto = (id: number, slot: VehiclePhotoSlot, blob: Blob) =>
  send(base(id) + "/photos/" + slot, "PUT", blob, "image/jpeg");

export const deleteVehiclePhoto = (id: number, slot: VehiclePhotoSlot) =>
  send(base(id) + "/photos/" + slot, "DELETE");

export const uploadVehicleDoc = (
  id: number,
  slot: VehicleDocSlot,
  blob: Blob,
  contentType: string,
  name: string,
) =>
  send(base(id) + "/documents/" + slot + "?name=" + encodeURIComponent(name), "PUT", blob, contentType);

export const deleteVehicleDoc = (id: number, slot: VehicleDocSlot) =>
  send(base(id) + "/documents/" + slot, "DELETE");

// PDF dikirim apa adanya; gambar dikecilkan jadi JPEG. Maks 5 MB.
export async function prepareDocument(file: File) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  let blob: Blob = file;
  if (!isPdf) {
    // Server menolak kiriman besar (nginx ~1 MB): turunkan ukuran bertahap sampai muat.
    const steps: [number, number][] = [[2000, 0.85], [1800, 0.8], [1600, 0.75], [1400, 0.7], [1200, 0.65]];
    for (const [side, q] of steps) {
      blob = await resizeToJpeg(file, side, q);
      if (blob.size <= 900_000) break;
    }
  }
  const type = isPdf ? "application/pdf" : "image/jpeg";
  if (blob.size > MAX_DOC_BYTES) throw new Error("Berkas terlalu besar (maks. 5 MB)");
  return { blob, type, name: file.name };
}
