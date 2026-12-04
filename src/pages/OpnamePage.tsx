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

export default function OpnamePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const saved = (location.state as { saved?: string } | null)?.saved ?? null;
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState("");
  const handled = useRef(false);

  useEffect(() => {
    handled.current = false;
    const scanner = new Html5Qrcode("opname-reader");
    const starting = scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          if (handled.current) return;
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
  }, [navigate, attempt]);

  function onManual(e: FormEvent) {
    e.preventDefault();
    const code = manual.trim();
    if (code) navigate("/opname/" + encodeURIComponent(code));
  }

  return (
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
  );
}