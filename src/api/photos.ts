import { ApiError, apiGet } from "./client";

const BASE = import.meta.env.VITE_API_URL ?? "";

export const SLOTS = [
  { key: "depan", label: "Depan" },
  { key: "atas", label: "Atas" },
  { key: "bawah", label: "Bawah" },
  { key: "samping", label: "Samping" },
] as const;

export type Slot = (typeof SLOTS)[number]["key"];

export interface PhotoInfo {
  slot: Slot;
  size_bytes: number;
  version: number;
}

export interface PhotoList {
  configured: boolean;
  photos: PhotoInfo[];
}

const base = (code: string) => "/api/assets/" + encodeURIComponent(code) + "/photos";

export const listPhotos = (code: string) => apiGet<PhotoList>(base(code));

export const photoUrl = (code: string, slot: Slot, version: number) =>
  BASE + base(code) + "/" + slot + "?v=" + version;

async function send(path: string, method: string, body?: Blob) {
  const res = await fetch(BASE + path, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "image/jpeg" } : undefined,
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

export const uploadPhoto = (code: string, slot: Slot, blob: Blob) =>
  send(base(code) + "/" + slot, "PUT", blob);

export const deletePhoto = (code: string, slot: Slot) =>
  send(base(code) + "/" + slot, "DELETE");

// Kecilkan foto di browser: sisi terpanjang maks 1600 px, JPEG kualitas 0.85
export async function resizeToJpeg(
  file: File,
  maxSide = 1600,
  quality = 0.85,
): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal memproses foto"))),
      "image/jpeg",
      quality,
    ),
  );
}