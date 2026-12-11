import { useEffect, useRef, useState } from "react";
import { drawLabel } from "../lib/label";
import { isBluetoothSupported, printLabel } from "../lib/niimbot";

interface Props {
  code: string;
  serial?: string | null;
  // name dan location dikirim oleh pemanggil tetapi tidak dipakai di label
  name?: string;
  location?: string | null;
  onClose: () => void;
}

export default function LabelModal({ code, serial, onClose }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [copies, setCopies] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const supported = isBluetoothSupported();

  useEffect(() => {
    if (ref.current) drawLabel(ref.current, { code, serial });
  }, [code, serial]);

  async function handlePrint() {
    if (!ref.current) return;
    setBusy(true);
    setMsg(null);
    try {
      await printLabel(ref.current, copies);
      setMsg({ ok: true, text: "Terkirim ke printer." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Label aset</h3>
        <canvas ref={ref} className="label-canvas" />
        <p className="modal-note">Label 40 x 12 mm (area cetak 40 x 12 mm)</p>

        <label className="modal-copies">
          Jumlah salinan
          <input
            type="number"
            min={1}
            max={20}
            value={copies}
            onChange={(e) =>
              setCopies(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
            }
          />
        </label>

        {!supported && (
          <p className="modal-msg err">
            Browser ini tidak mendukung Web Bluetooth. Pakai Chrome atau Edge.
          </p>
        )}
        {msg && (
          <p className={`modal-msg ${msg.ok ? "ok" : "err"}`}>{msg.text}</p>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn-print"
            disabled={busy || !supported}
            onClick={handlePrint}
          >
            {busy ? "Mencetak..." : "Cetak"}
          </button>
          <button type="button" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
