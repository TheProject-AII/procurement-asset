import { useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { listAssetOpname } from "../api/opnameReport";
import type { OpnameLogRow } from "../api/opnameReport";
import { fmtDateTime } from "../pages/prStatus";

export default function OpnameHistory({ code }: { code: string }) {
  const [rows, setRows] = useState<OpnameLogRow[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let off = false;
    listAssetOpname(code)
      .then((r) => {
        if (!off) setRows(r.data);
      })
      .catch((e) => {
        if (!off) setErr(e instanceof ApiError ? e.message : "Gagal memuat riwayat SO");
      });
    return () => {
      off = true;
    };
  }, [code]);

  return (
    <div className="card so-history">
      <h2 className="so-h2">Riwayat Stok Opname</h2>
      {err && <p className="error">{err}</p>}
      {!rows && !err && <p className="um-empty">Memuat...</p>}
      {rows && rows.length === 0 && <p className="um-empty">Belum pernah di-SO.</p>}
      {rows && rows.length > 0 && (
        <ul className="so-hist">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="so-hist-time">{fmtDateTime(r.checked_at)}</span>
              <span>{r.by_name ?? "-"}</span>
              <span className="so-hist-note">
                {[
                  r.changed_fields
                    ? "Diubah: " + r.changed_fields.split(",").join(", ")
                    : "Tidak ada perubahan",
                  r.note ?? "",
                ]
                  .filter((x) => x)
                  .join(" - ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}