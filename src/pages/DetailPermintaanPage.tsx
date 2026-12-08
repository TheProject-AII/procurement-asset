import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getPr, receivePr, setPrFunding } from "../api/pr";
import { useAuth } from "../auth/auth-context";
import type { PrDetail } from "../api/pr";
import {
  PR_FLOW,
  fmtDate,
  fmtDateTime,
  prBadgeClass,
  prStatusLabel,
  rupiah,
} from "./prStatus";

const RECEIVE_CHECKS = [
  "Jumlah barang sesuai dengan permintaan",
  "Jenis barang sesuai",
  "Merk sesuai",
  "Kondisi kemasan baik (tidak rusak, basah, atau terbuka)",
];

export default function DetailPermintaanPage() {
  const { id } = useParams();
  const [pr, setPr] = useState<PrDetail | null>(null);
  const [error, setError] = useState("");
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState("");
  const [showReceive, setShowReceive] = useState(false);
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);

  const backTo = user?.role === "peminta" ? "/permintaan/riwayat" : "/procurement";
  const backLabel =
    user?.role === "peminta" ? "Kembali ke riwayat" : "Kembali ke Procurement";

  const canFund =
    (user?.role === "procurement" || user?.role === "admin") &&
    (pr?.status === "to_finance" || pr?.status === "awaiting_director" || pr?.status === "approved" || pr?.status === "purchased");

  const saveFunding = async (body: {
    funding_mode?: "advance" | "reimburse" | null;
    funding_done?: boolean;
  }) => {
    setBusy(true);
    setActionErr("");
    try {
      await setPrFunding(Number(id), body);
      setPr(await getPr(Number(id)));
    } catch (e) {
      setActionErr(e instanceof ApiError ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(false);
    }
  };

  const doReceive = async () => {
    
    setBusy(true);
    setActionErr("");
    try {
      await receivePr(Number(id));
      setPr(await getPr(Number(id)));
    } catch (e) {
      setActionErr(e instanceof ApiError ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(false);
      setShowReceive(false);
    }
  };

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
        <Link to={backTo}>{backLabel}</Link>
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
        <Link to={backTo}>{backLabel}</Link>
      </p>
      <h1>
        {pr.code}{" "}
        <span className={prBadgeClass(pr.status)}>{prStatusLabel(pr.status)}</span>
      </h1>
      {pr.status_note && <p className="form-warn">{pr.status_note}</p>}
      
      {actionErr && <p className="error">{actionErr}</p>}
      {showReceive && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setShowReceive(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Konfirmasi penerimaan barang</h2>
            <p>
              Periksa barang yang datang, lalu centang semua poin berikut
              sebelum mengonfirmasi.
            </p>
            <ul className="modal-checks">
              {RECEIVE_CHECKS.map((label, i) => (
                <li key={label}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checks[i]}
                      onChange={(e) =>
                        setChecks((c) =>
                          c.map((v, j) => (j === i ? e.target.checked : v)),
                        )
                      }
                    />{" "}
                    {label}
                  </label>
                </li>
              ))}
            </ul>
            <p className="modal-note">
              Barang habis pakai otomatis menambah Data Stok.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowReceive(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn-receive"
                disabled={busy || !checks.every(Boolean)}
                onClick={doReceive}
              >
                Konfirmasi terima
              </button>
            </div>
          </div>
        </div>
      )}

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
        
      {pr.status === "purchased" &&
          (user?.role === "peminta" || user?.role === "admin") && (
            <div className="pr-receive">
              <button
                type="button"
                className="btn-receive"
                disabled={busy}
                onClick={() => {
                  setChecks([false, false, false, false]);
                  setShowReceive(true);
                }}
              >
                Barang diterima
              </button>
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

      {["to_finance", "awaiting_director", "approved", "purchased", "received"].includes(pr.status) && (
        <div className="card pr-funding">
          <div className="pr-funding-label">Dana pembelian</div>
          {canFund ? (
            <div className="pr-funding-row">
              <select
                value={pr.funding_mode ?? ""}
                disabled={busy}
                onChange={(e) =>
                  saveFunding({
                    funding_mode:
                      e.target.value === ""
                        ? null
                        : (e.target.value as "advance" | "reimburse"),
                  })
                }
              >
                <option value="">Belum ditentukan</option>
                <option value="advance">Dicairkan dulu ke procurement</option>
                <option value="reimburse">Procurement beli dulu, lalu reimburse</option>
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={pr.funding_done}
                  disabled={busy || !pr.funding_mode}
                  onChange={(e) => saveFunding({ funding_done: e.target.checked })}
                />{" "}
                Selesai (dana sudah dicairkan / diganti)
              </label>
            </div>
          ) : (
            <div>
              {pr.funding_mode === "advance"
                ? "Dicairkan dulu ke procurement"
                : pr.funding_mode === "reimburse"
                  ? "Procurement beli dulu, lalu reimburse"
                  : "Belum ditentukan"}
              {pr.funding_mode
                ? pr.funding_done
                  ? " (selesai)"
                  : " (belum selesai)"
                : ""}
            </div>
          )}
        </div>
      )}

      <h2 className="pr-history-title">Riwayat status</h2>
      <ul className="pr-history">
        {pr.history.map((h) => (
          <li key={h.id}>
            <span className="pr-h-time">{fmtDateTime(h.changed_at)}</span>
            <span className="pr-h-status">{prStatusLabel(h.to_status)}</span>
            <span className="pr-h-by">{h.changed_by_name}</span>
            {h.note && <span className="pr-h-note">{h.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
