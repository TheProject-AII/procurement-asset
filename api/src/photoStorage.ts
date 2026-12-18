import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";

export const PHOTO_SLOTS = ["depan", "atas", "bawah", "samping"] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

let client: S3Client | null = null;

function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.AWS_REGION,
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
      },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }
  return client;
}

function bucket(): string {
  const b = process.env.PHOTO_BUCKET;
  if (!b) throw new Error("PHOTO_BUCKET belum diatur");
  return b;
}

export function isPhotoStorageConfigured(): boolean {
  return Boolean(
    process.env.PHOTO_BUCKET &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_REGION &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY,
  );
}

export function isPhotoSlot(v: string): v is PhotoSlot {
  return (PHOTO_SLOTS as readonly string[]).includes(v);
}

export const photoKey = (assetId: number | string, slot: PhotoSlot) =>
  "assets/" + assetId + "/" + slot + ".jpg";

export async function putPhoto(key: string, body: Buffer, contentType: string) {
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

export async function getPhoto(
  key: string,
): Promise<{ stream: Readable; contentType: string; length?: number } | null> {
  try {
    const out = await s3().send(
      new GetObjectCommand({ Bucket: bucket(), Key: key }),
    );
    if (!out.Body) return null;
    return {
      stream: out.Body as Readable,
      contentType: out.ContentType ?? "image/jpeg",
      length: out.ContentLength,
    };
  } catch (err) {
    if ((err as { name?: string }).name === "NoSuchKey") return null;
    throw err;
  }
}

export async function deletePhoto(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

// ---- kendaraan ----
export const VEHICLE_PHOTO_SLOTS = ["depan", "belakang", "kiri", "kanan", "interior", "odometer"] as const;
export type VehiclePhotoSlot = (typeof VEHICLE_PHOTO_SLOTS)[number];

export function isVehiclePhotoSlot(v: string): v is VehiclePhotoSlot {
  return (VEHICLE_PHOTO_SLOTS as readonly string[]).includes(v);
}

export const vehiclePhotoKey = (vehicleId: number | string, slot: VehiclePhotoSlot) =>
  "vehicles/" + vehicleId + "/photos/" + slot + ".jpg";

// Dokumen: 4 slot tetap, tiap slot satu berkas JPEG atau PDF
export const VEHICLE_DOC_SLOTS = ["stnk_1", "stnk_2", "bpkb_1", "bpkb_2"] as const;
export type VehicleDocSlot = (typeof VEHICLE_DOC_SLOTS)[number];

export function isVehicleDocSlot(v: string): v is VehicleDocSlot {
  return (VEHICLE_DOC_SLOTS as readonly string[]).includes(v);
}

export const MAX_DOC_BYTES = 5 * 1024 * 1024;
export const DOC_CONTENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
};

export const vehicleDocKey = (vehicleId: number | string, slot: VehicleDocSlot, ext: string) =>
  "vehicles/" + vehicleId + "/docs/" + slot + "." + ext;
