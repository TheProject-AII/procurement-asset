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

function PickButton({
  label,
  camera,
  disabled,
  onFile,
}: {
  label: string;
  camera: boolean;
  disabled: boolean;
  onFile: (file: File | undefined) => void;
}) {
  return (
    <label
      className={"btn-label photo-pick" + (disabled ? " btn-label-locked" : "")}
    >
      {label}
      <input
        type="file"
        accept="image/*"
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
          const locked = busy !== null || !configured;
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
                {busy === s.key ? (
                  <span className="photo-busy">Memproses...</span>
                ) : (
                  <>
                    <PickButton
                      label="Kamera"
                      camera
                      disabled={locked}
                      onFile={(f) => void onPick(s.key, f)}
                    />
                    <PickButton
                      label="Galeri"
                      camera={false}
                      disabled={locked}
                      onFile={(f) => void onPick(s.key, f)}
                    />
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
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}