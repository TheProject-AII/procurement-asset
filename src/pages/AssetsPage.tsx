import { useEffect, useState } from "react";
import { getAssets } from "../api/assets";
import type { AssetListItem, Paginated } from "../types/api";

const LIMIT = 20;
const ENTITIES = ["MUI", "GTP", "MAK", "AII"];
const STATUSES = ["Active", "Repair", "Borrowed", "Disposed", "Lost"];
const rupiah = new Intl.NumberFormat("id-ID");

export default function AssetsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<{
    key: string;
    data: Paginated<AssetListItem>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pencarian dikirim 300 ms setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const key = JSON.stringify({ page, q, entity, status });

  useEffect(() => {
    let cancelled = false;
    getAssets({ page, limit: LIMIT, q, entity, status })
      .then((data) => {
        if (cancelled) return;
        setResult({ key, data });
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Gagal memuat data");
      });
    return () => {
      cancelled = true;
    };
  }, [key, page, q, entity, status]);

  const data = result?.data;
  const loading = result?.key !== key;
  const from = data && data.total > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const to = data ? Math.min(data.page * data.limit, data.total) : 0;

  return (
    <div className="page">
      <h1>Data Aset</h1>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari kode, nama, atau ID lama..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua entity</option>
          {ENTITIES.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua status</option>
          {STATUSES.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="card table-wrap" style={{ opacity: loading ? 0.6 : 1 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Kode aset</th>
              <th>Nama</th>
              <th>Entity</th>
              <th>Kategori</th>
              <th>Divisi</th>
              <th>Lokasi</th>
              <th>PIC</th>
              <th>Tgl beli</th>
              <th className="num">Harga</th>
              <th>Status</th>
              <th>Kondisi</th>
            </tr>
          </thead>
          <tbody>
            {data?.data.map((a) => (
              <tr key={a.asset_code}>
                <td className="mono">{a.asset_code}</td>
                <td>{a.asset_name}</td>
                <td>{a.entity}</td>
                <td>{a.category}</td>
                <td>{a.division}</td>
                <td>{a.location}</td>
                <td>{a.user_pic ?? "-"}</td>
                <td>{a.purchase_date ?? "-"}</td>
                <td className="num">
                  {a.purchase_price === null
                    ? "-"
                    : rupiah.format(a.purchase_price)}
                </td>
                <td>{a.status}</td>
                <td>{a.asset_condition}</td>
              </tr>
            ))}
            {data && data.data.length === 0 && (
              <tr>
                <td colSpan={11}>Tidak ada aset yang cocok.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="pager">
          <span>
            {from}-{to} dari {data.total}
          </span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Sebelumnya
          </button>
          <span>
            Hal. {data.page} / {data.total_pages}
          </span>
          <button
            disabled={page >= data.total_pages}
            onClick={() => setPage(page + 1)}
          >
            Berikutnya
          </button>
        </div>
      )}
    </div>
  );
}
