import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";

// QR label berisi URL .../aset/external/<kode>; ambil segmen terakhir. Teks biasa dipakai apa adanya.
function codeFromScan(text: string): string {
  const t = text.trim();
  try {
    const u = new URL(t);
    const parts = u.pathname.split("/").filter(Boolean);
    return decodeURIComponent(parts[parts.length - 1] ?? "");
  } catch {
    return t;
  }
}

// QR kendaraan berisi URL .../k/<nopol>; arahkan ke halaman cek kendaraan.
function vehiclePathFromScan(text: string): string | null {
  try {
    const u = new URL(text.trim());
    const m = /^\/k\/([^/]+)\/?$/.exec(u.pathname);
    return m ? "/opname/k/" + m[1] : null;
  } catch {
    return null;
  }
}

export default function OpnamePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const saved = (location.state as { saved?: string } | null)?.saved ?? null;
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState("");
  const handled = useRef(false);
  const [isMobile] = useState(
    () =>
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent)),
  );

  useEffect(() => {
    handled.current = false;
    if (!isMobile) return;
    const scanner = new Html5Qrcode("opname-reader");
    const starting = scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          if (handled.current) return;
          const vp = vehiclePathFromScan(text);
          if (vp) {
            handled.current = true;
            navigate(vp);
            return;
          }
          const code = codeFromScan(text);
          if (!code) return;
          handled.current = true;
          navigate("/opname/" + encodeURIComponent(code));
        },
        () => {},
      )
      .catch(() => {
        setError(
          "Kamera tidak bisa dibuka. Izinkan akses kamera di browser (harus lewat HTTPS), lalu coba lagi. Atau ketik kode aset di bawah.",
        );
      });
    return () => {
      void starting
        .then(() => scanner.stop())
        .catch(() => undefined)
        .finally(() => {
          try {
            scanner.clear();
          } catch {
            // sudah dibersihkan
          }
        });
    };
  }, [navigate, attempt, isMobile]);

  function onManual(e: FormEvent) {
    e.preventDefault();
    const code = manual.trim();
    if (code) navigate("/opname/" + encodeURIComponent(code));
  }

  return (
    <>
      <div className="page opname-page">
        <h1>Stok Opname</h1>
        {saved && (
          <p className="form-ok">Tersimpan: {saved}. Scan aset berikutnya.</p>
        )}
        {error ? (
          <div>
            <p className="form-warn">{error}</p>
            <button
              type="button"
              className="btn-label"
              onClick={() => {
                setError(null);
                setAttempt((a) => a + 1);
              }}
            >
              Coba lagi
            </button>
          </div>
        ) : (
          <p className="opname-hint">Arahkan kamera ke QR pada label aset.</p>
        )}
        <div id="opname-reader" className="opname-reader" />
        <form className="opname-manual" onSubmit={onManual}>
          <input
            placeholder="Atau ketik kode aset"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
          <button type="submit" className="btn-label">
            Buka
          </button>
        </form>
      </div>
      {!isMobile && (
        <div
          className="opname-block"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="opname-block-title"
        >
          <div className="opname-block-card">
            <div className="opname-block-icon" aria-hidden="true">
              !
            </div>
            <h2 id="opname-block-title">Mobile Phones Only</h2>
            <p>
              This menu is intended for use on Android/iOS devices only. Please
              access it via your mobile phone to scan the asset's QR label.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate("/")}
            >
              Ke Dashboard
            </button>
          </div>
        </div>
      )}
    </>
  );
}
