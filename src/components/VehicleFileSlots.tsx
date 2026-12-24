import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { resizeToJpeg } from "../api/photos";
import {
  VEHICLE_DOC_SLOTS,
  VEHICLE_PHOTO_SLOTS,
  deleteVehicleDoc,
  deleteVehiclePhoto,
  listVehicleDocs,
  listVehiclePhotos,
  prepareDocument,
  uploadVehicleDoc,
  uploadVehiclePhoto,
  vehicleDocUrl,
  vehiclePhotoUrl,
} from "../api/vehicleFiles";
import type {
  VehicleDocInfo,
  VehicleDocSlot,
  VehiclePhotoInfo,
  VehiclePhotoSlot,
} from "../api/vehicleFiles";

function Pick({
  label,
  accept,
  camera,
  disabled,
  onFile,
}: {
  label: string;
  accept: string;
  camera: boolean;
  disabled: boolean;
  onFile: (file: File | undefined) => void;
}) {
  return (
    <label className={"btn-label photo-pick" + (disabled ? " btn-label-locked" : "")}>
      {label}
      <input
        type="file"
        accept={accept}
        capture={camera ? "environment" : undefined}
        hidden
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          onFile(file);
        }}
      />
    </label>
  );
}

const errText = (err: unknown, fallback: string) =>
  err instanceof ApiError || err instanceof Error ? err.message : fallback;

export function VehiclePhotoSlots({ vehicleId, canEdit }: { vehicleId: number; canEdit: boolean }) {
  const [photos, setPhotos] = useState<VehiclePhotoInfo[]>([]);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState<VehiclePhotoSlot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      listVehiclePhotos(vehicleId)
        .then((r) => {
          setPhotos(r.photos);
          setConfigured(r.configured);
        })
        .catch((err) => setError(errText(err, "Gagal memuat foto"))),
    [vehicleId],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onPick(slot: VehiclePhotoSlot, file: File | undefined) {
    if (!file) return;
    setBusy(slot);
    setError(null);
    try {
      await uploadVehiclePhoto(vehicleId, slot, await resizeToJpeg(file));
      await refresh();
    } catch (err) {
      setError(errText(err, "Gagal mengunggah foto"));
    } finally {
      setBusy(null);
    }
  }

  async function onDelete(slot: VehiclePhotoSlot) {
    if (!window.confirm("Hapus foto ini?")) return;
    setBusy(slot);
    setError(null);
    try {
      await deleteVehiclePhoto(vehicleId, slot);
      await refresh();
    } catch (err) {
      setError(errText(err, "Gagal menghapus foto"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="photo-card">
      {!configured && <p className="form-warn">Penyimpanan foto belum dikonfigurasi di server.</p>}
      {error && <p className="form-warn">{error}</p>}
      <div className="photo-grid">
        {VEHICLE_PHOTO_SLOTS.map((s) => {
          const p = photos.find((x) => x.slot === s.key);
          const locked = busy !== null || !configured;
          return (
            <div key={s.key} className="photo-slot">
              <div className="photo-label">{s.label}</div>
              <div className="photo-box">
                {p ? (
                  <img src={vehiclePhotoUrl(vehicleId, s.key, p.version)} alt={"Foto " + s.label} />
                ) : (
                  <span>Belum ada foto</span>
                )}
              </div>
              {canEdit && (
                <div className="photo-actions">
                  {busy === s.key ? (
                    <span className="photo-busy">Memproses...</span>
                  ) : (
                    <>
                      <Pick label="Kamera" accept="image/*" camera disabled={locked} onFile={(f) => void onPick(s.key, f)} />
                      <Pick label="Galeri" accept="image/*" camera={false} disabled={locked} onFile={(f) => void onPick(s.key, f)} />
                      {p && (
                        <button type="button" className="btn-label" disabled={busy !== null} onClick={() => void onDelete(s.key)}>
                          Hapus
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function VehicleDocSlots({ vehicleId, canDelete = true }: { vehicleId: number; canDelete?: boolean }) {
  const [docs, setDocs] = useState<VehicleDocInfo[]>([]);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState<VehicleDocSlot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      listVehicleDocs(vehicleId)
        .then((r) => {
          setDocs(r.documents);
          setConfigured(r.configured);
        })
        .catch((err) => setError(errText(err, "Gagal memuat dokumen"))),
    [vehicleId],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onPick(slot: VehicleDocSlot, file: File | undefined) {
    if (!file) return;
    setBusy(slot);
    setError(null);
    try {
      const d = await prepareDocument(file);
      await uploadVehicleDoc(vehicleId, slot, d.blob, d.type, d.name);
      await refresh();
    } catch (err) {
      setError(errText(err, "Gagal mengunggah dokumen"));
    } finally {
      setBusy(null);
    }
  }

  async function onDelete(slot: VehicleDocSlot) {
    if (!window.confirm("Hapus dokumen ini?")) return;
    setBusy(slot);
    setError(null);
    try {
      await deleteVehicleDoc(vehicleId, slot);
      await refresh();
    } catch (err) {
      setError(errText(err, "Gagal menghapus dokumen"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="photo-card">
      {!configured && <p className="form-warn">Penyimpanan berkas belum dikonfigurasi di server.</p>}
      {error && <p className="form-warn">{error}</p>}
      <div className="photo-grid">
        {VEHICLE_DOC_SLOTS.map((s) => {
          const d = docs.find((x) => x.slot === s.key);
          const locked = busy !== null || !configured;
          const url = d ? vehicleDocUrl(vehicleId, s.key, d.version) : "";
          return (
            <div key={s.key} className="photo-slot">
              <div className="photo-label">{s.label}</div>
              <div className="photo-box">
                {d ? (
                  d.content_type === "application/pdf" ? (
                    <span>PDF: {d.file_name}</span>
                  ) : (
                    <img src={url} alt={s.label} />
                  )
                ) : (
                  <span>Belum ada berkas</span>
                )}
              </div>
              <div className="photo-actions">
                {busy === s.key ? (
                  <span className="photo-busy">Memproses...</span>
                ) : (
                  <>
                    {d && (
                      <a className="btn-label" href={url} target="_blank" rel="noreferrer">
                        Lihat
                      </a>
                    )}
                    <Pick label="Kamera" accept="image/*" camera disabled={locked} onFile={(f) => void onPick(s.key, f)} />
                    <Pick label="Pilih berkas" accept="image/*,application/pdf" camera={false} disabled={locked} onFile={(f) => void onPick(s.key, f)} />
                    {d && canDelete && (
                      <button type="button" className="btn-label" disabled={busy !== null} onClick={() => void onDelete(s.key)}>
                        Hapus
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="form-hint">Gambar atau PDF, maks. 5 MB per berkas. Hanya admin, procurement, dan SO yang bisa melihat.</p>
    </div>
  );
}
