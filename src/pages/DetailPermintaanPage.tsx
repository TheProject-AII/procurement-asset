import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getPr } from "../api/pr";
import type { PrDetail } from "../api/pr";
import {
  PR_FLOW,
  fmtDate,
  fmtDateTime,
  prBadgeClass,
  prStatusLabel,
  rupiah,
} from "./prStatus";

export default function DetailPermintaanPage() {
  const { id } = useParams();
  const [pr, setPr] = useState<PrDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPr(Number(id))
      .then(setPr)
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat permintaan"),
      );
  }, [id]);

  if (error) {
    return (
      <div className="page">
        <p className="error">{error}</p>
        <Link to="/permintaan/riwayat">Kembali ke riwayat</Link>
      </div>
    );
  }
  if (!pr) return <div className="page">Memuat...</div>;

  // Perlu revisi dianggap berhenti di tahap "Dicek procurement"
  const flowIndex = PR_FLOW.indexOf(pr.status === "revision" ? "checking" : pr.status);
  const total = pr.items.reduce(
    (s, i) => s + (i.est_price !== null ? i.qty * i.est_price : 0),
    0,
  );

  return (
    <div className="page assets-page">
      <p>
        <Link to="/permintaan/riwayat">Kembali ke riwayat</Link>
      </p>
      <h1>
        {pr.code}{" "}
        <span className={prBadgeClass(pr.status)}>{prStatusLabel(pr.status)}</span>
      </h1>
      {pr.status_note && <p className="form-warn">{pr.status_note}</p>}

      {pr.status !== "cancelled" && (
        <ol className="pr-track">
          {PR_FLOW.map((s, i) => (
            <li
              key={s}
              className={
                i < flowIndex ? "done" : i === flowIndex ? "current" : "pending"
              }
            >
              <span className="pr-dot" />
              <span className="pr-track-label">{prStatusLabel(s)}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="card pr-info">
        <div><span>Peminta</span>{pr.requester_name}</div>
        <div><span>Perusahaan</span>{pr.entity_name ?? "-"}</div>
        <div><span>Site</span>{pr.site}</div>
        <div><span>Divisi</span>{pr.division_name ?? "-"}</div>
        <div><span>Dibuat</span>{fmtDateTime(pr.created_at)}</div>
        <div><span>Dibutuhkan</span>{fmtDate(pr.needed_date)}</div>
        <div><span>Alasan</span>{pr.reason ?? "-"}</div>
        {pr.funding_mode && (
          <div>
            <span>Dana</span>
            {pr.funding_mode === "advance" ? "Dicairkan dulu ke procurement" : "Reimburse setelah beli"}
            {pr.funding_done ? " (selesai)" : " (belum selesai)"}
          </div>
        )}
      </div>

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Barang</th>
              <th>Jenis</th>
              <th>Jumlah</th>
              <th>Harga satuan</th>
              <th>Subtotal</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            {pr.items.map((i) => (
              <tr key={i.id}>
                <td>{i.item_name}</td>
                <td>{i.item_type === "asset" ? "Aset" : "Habis pakai"}</td>
                <td>{i.qty} {i.unit}</td>
                <td>{i.est_price !== null ? rupiah(i.est_price) : "-"}</td>
                <td>{i.est_price !== null ? rupiah(i.qty * i.est_price) : "-"}</td>
                <td>{i.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pr-total">Total estimasi: {total > 0 ? rupiah(total) : "-"}</p>

      <h2>Riwayat status</h2>
      <ul className="pr-history">
        {pr.history.map((h) => (
          <li key={h.id}>
            <strong>{prStatusLabel(h.to_status)}</strong> oleh {h.changed_by_name},{" "}
            {fmtDateTime(h.changed_at)}
            {h.note ? " - " + h.note : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
