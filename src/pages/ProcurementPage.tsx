import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { listPrAdmin, setPrFunding, setPrStatus } from "../api/pr";
import type { PrAdminItem, PrStatus } from "../api/pr";
import { fmtDate, prBadgeClass, prStatusLabel, rupiah } from "./prStatus";

const NEXT: Record<PrStatus, PrStatus[]> = {
  submitted: ["checking", "cancelled"],
  checking: ["revision", "to_finance", "cancelled"],
  revision: ["checking", "cancelled"],
  to_finance: ["awaiting_director", "revision", "cancelled"],
  awaiting_director: ["approved", "revision", "cancelled"],
  approved: ["purchased", "cancelled"],
  purchased: [],
  received: [],
  cancelled: [],
};

const FILTERS: PrStatus[] = [
  "submitted",
  "checking",
  "revision",
  "to_finance",
  "awaiting_director",
  "approved",
  "purchased",
  "received",
  "cancelled",
];

type Draft = { status: string; note: string };

export default function ProcurementPage() {
  const [rows, setRows] = useState<PrAdminItem[] | null>(null);
  const [filter, setFilter] = useState("");
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const load = useCallback(() => {
    listPrAdmin(filter || undefined)
      .then((r) => setRows(r.data))
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat data"),
      );
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const setDraft = (id: number, patch: Partial<Draft>) =>
    setDrafts((d) => ({
      ...d,
      [id]: { ...(d[id] ?? { status: "", note: "" }), ...patch },
    }));

  const run = async (id: number, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError("");
    try {
      await fn();
      setDrafts((d) => {
        const n = { ...d };
        delete n[id];
        return n;
      });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page assets-page">
      <h1>Procurement</h1>
      <div className="toolbar">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Semua status</option>
          {FILTERS.map((s) => (
            <option key={s} value={s}>
              {prStatusLabel(s)}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      {rows && rows.length === 0 && (
        <p className="um-empty">Tidak ada permintaan.</p>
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
                <th>Barang</th>
                <th>Estimasi</th>
                <th>Status</th>
                <th>Dana</th>
                <th>Ubah status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const d = drafts[r.id];
                const nexts = NEXT[r.status];
                return (
                  <tr key={r.id}>
                    <td>
                      <Link to={"/permintaan/riwayat/" + r.id}>{r.code}</Link>
                    </td>
                    <td>{fmtDate(r.created_at)}</td>
                    <td>{r.requester_name}</td>
                    <td>{r.site}</td>
                    <td>{r.item_count}</td>
                    <td>{r.est_total > 0 ? rupiah(r.est_total) : "-"}</td>
                    <td>
                      <span className={prBadgeClass(r.status)}>
                        {prStatusLabel(r.status)}
                      </span>
                      {r.status_note && (
                        <div className="pr-note">{r.status_note}</div>)}
{(r.status === "to_finance" || r.status === "awaiting_director") && (<div><Link to={"/procurement/memo/" + r.id}>Cetak memo</Link></div>)}
                    </td>
                    <td>
                      {r.status === "cancelled" ? (
                        "-"
                      ) : (
                        <div className="pr-actions">
                          <select
                            value={r.funding_mode ?? ""}
                            disabled={busy === r.id}
                            onChange={(e) =>
                              run(r.id, () =>
                                setPrFunding(r.id, {
                                  funding_mode:
                                    e.target.value === ""
                                      ? null
                                      : (e.target.value as "advance" | "reimburse"),
                                }),
                              )
                            }
                          >
                            <option value="">Belum ditentukan</option>
                            <option value="advance">Dicairkan dulu</option>
                            <option value="reimburse">Reimburse</option>
                          </select>
                          <label>
                            <input
                              type="checkbox"
                              checked={r.funding_done}
                              disabled={busy === r.id || !r.funding_mode}
                              onChange={(e) =>
                                run(r.id, () =>
                                  setPrFunding(r.id, {
                                    funding_done: e.target.checked,
                                  }),
                                )
                              }
                            />{" "}
                            Selesai
                          </label>
                        </div>
                      )}
                    </td>
                    <td>
                      {nexts.length === 0 ? (
                        "-"
                      ) : (
                        <div className="pr-actions">
                          <select
                            value={d?.status ?? ""}
                            onChange={(e) =>
                              setDraft(r.id, { status: e.target.value })
                            }
                          >
                            <option value="">Pilih status...</option>
                            {nexts.map((s) => (
                              <option key={s} value={s}>
                                {prStatusLabel(s)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder={
                              d?.status === "revision"
                                ? "Catatan revisi (wajib)"
                                : "Catatan (opsional)"
                            }
                            value={d?.note ?? ""}
                            onChange={(e) =>
                              setDraft(r.id, { note: e.target.value })
                            }
                          />
                          <button
                            type="button"
                            disabled={
                              busy === r.id ||
                              !d?.status ||
                              (d.status === "revision" && !d.note.trim())
                            }
                            onClick={() =>
                              run(r.id, async () => { await setPrStatus(r.id, d!.status as PrStatus, d!.note.trim() || null); if (d!.status === "to_finance") navigate("/procurement/memo/" + r.id); })
                            }
                          >
                            Simpan
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
