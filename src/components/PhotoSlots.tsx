import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../api/client";
import {
  SLOTS,
  deletePhoto,
  listPhotos,
  photoUrl,
  resizeToJpeg,
  uploadPhoto,
} from "../api/photos";
import type { PhotoInfo, Slot } from "../api/photos";

export default function PhotoSlots({ code }: { code: string }) {
  const [photos, setPhotos] = useState<PhotoInfo[]>([]);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    () =>
      listPhotos(code)
        .then((r) => {
          setPhotos(r.photos);
          setConfigured(r.configured);
        })
        .catch((err) =>
          setError(err instanceof ApiError ? err.message : "Gagal memuat foto"),
        ),
    [code],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onPick(slot: Slot, file: File | undefined) {
    if (!file) return;
    setBusy(slot);
    setError(null);
    try {
      const blob = await resizeToJpeg(file);
      await uploadPhoto(code, slot, blob);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah foto");
    } finally {
      setBusy(null);
    }
  }

  async function onDelete(slot: Slot) {
    if (!window.confirm("Hapus foto ini?")) return;
    setBusy(slot);
    setError(null);
    try {
      await deletePhoto(code, slot);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus foto");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="form-card photo-card">
      <h2>Foto aset</h2>
      {!configured && (
        <p className="form-warn">
          Penyimpanan foto belum dikonfigurasi di server.
        </p>
      )}
      {error && <p className="form-warn">{error}</p>}
      <div className="photo-grid">
        {SLOTS.map((s) => {
          const p = photos.find((x) => x.slot === s.key);
          return (
            <div key={s.key} className="photo-slot">
              <div className="photo-label">{s.label}</div>
              <div className="photo-box">
                {p ? (
                  <img
                    src={photoUrl(code, s.key, p.version)}
                    alt={"Foto " + s.label}
                  />
                ) : (
                  <span>Belum ada foto</span>
                )}
              </div>
              <div className="photo-actions">
                <label className="btn-label">
                  {busy === s.key ? "Memproses..." : p ? "Ganti" : "Unggah"}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    disabled={busy !== null || !configured}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      void onPick(s.key, file);
                    }}
                  />
                </label>
                {p && (
                  <button
                    type="button"
                    className="btn-label"
                    disabled={busy !== null}
                    onClick={() => void onDelete(s.key)}
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}