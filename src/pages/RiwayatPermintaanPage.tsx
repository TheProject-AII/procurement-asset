import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import { listPr } from "../api/pr";
import type { PrListItem } from "../api/pr";
import { fmtDate, prBadgeClass, prStatusLabel, rupiah } from "./prStatus";

export default function RiwayatPermintaanPage() {
  const [rows, setRows] = useState<PrListItem[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listPr()
      .then((r) => setRows(r.data))
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat riwayat"),
      );
  }, []);

  return (
    <div className="page assets-page">
      <h1>Riwayat Permintaan</h1>
      {error && <p className="error">{error}</p>}
      {rows && rows.length === 0 && (
        <p className="um-empty">Belum ada permintaan.</p>
      )}
      {rows && rows.length > 0 && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Tanggal</th>
                <th>Peminta</th>
                <th>Site</th>
                <th>Divisi</th>
                <th>Barang</th>
                <th>Estimasi</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={"/permintaan/riwayat/" + r.id}>{r.code}</Link>
                  </td>
                  <td>{fmtDate(r.created_at)}</td>
                  <td>{r.requester_name}</td>
                  <td>{r.site}</td>
                  <td>{r.division ?? "-"}</td>
                  <td>{r.item_count}</td>
                  <td>{r.est_total > 0 ? rupiah(r.est_total) : "-"}</td>
                  <td>
                    <span className={prBadgeClass(r.status)}>
                      {prStatusLabel(r.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
