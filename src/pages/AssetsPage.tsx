import { useEffect, useState } from "react";
import { getAssets } from "../api/assets";
import LabelModal from "../components/LabelModal";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import type { AssetListItem, AssetSortKey, Paginated } from "../types/api";

const LIMIT = 20;
const ENTITIES = ["MUI", "GTP", "MAK", "AII"];
const CATEGORIES: [string, string][] = [
  ["BLD", "Building Facilities"],
  ["ELC", "Electronics"],
  ["FUR", "Office Furniture"],
  ["HW", "IT Hardware"],
  ["OFF", "Office Equipment"],
  ["VEH", "Vehicle"],
];
const STATUSES = ["Active", "Repair", "Borrowed", "Disposed", "Lost"];
const rupiah = new Intl.NumberFormat("id-ID");

const COLUMNS: { key: AssetSortKey; label: string; num?: boolean }[] = [
  { key: "asset_code", label: "Kode aset" },
  { key: "asset_name", label: "Nama" },
  { key: "serial_number", label: "SN" },
  { key: "entity", label: "Entity" },
  { key: "category", label: "Kategori" },
  { key: "division", label: "Divisi" },
  { key: "location", label: "Lokasi" },
  { key: "user_pic", label: "PIC" },
  { key: "purchase_date", label: "Tgl beli" },
  { key: "purchase_price", label: "Harga", num: true },
  { key: "status", label: "Status" },
  { key: "asset_condition", label: "Kondisi" },
];

export default function AssetsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");
  const { user } = useAuth();
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<AssetSortKey | "">("");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [result, setResult] = useState<{
    key: string;
    data: Paginated<AssetListItem>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [labelAsset, setLabelAsset] = useState<{
    code: string;
    name: string;
    serial: string | null;
    location: string | null;
  } | null>(null);

  // Pencarian dikirim 300 ms setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const key = JSON.stringify({ page, q, entity, category, status, sort, dir });

  useEffect(() => {
    let cancelled = false;
    getAssets({
      page,
      limit: LIMIT,
      q,
      entity,
      category,
      status,
      sort: sort || undefined,
      dir,
    })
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
  }, [key, page, q, entity, category, status, sort, dir]);

  // Klik 1: naik, klik 2: turun, klik 3: kembali ke urutan awal
  const toggleSort = (col: AssetSortKey) => {
    if (sort !== col) {
      setSort(col);
      setDir("asc");
    } else if (dir === "asc") {
      setDir("desc");
    } else {
      setSort("");
      setDir("asc");
    }
    setPage(1);
  };

  const data = result?.data;
  const loading = result?.key !== key;
  const from = data && data.total > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const to = data ? Math.min(data.page * data.limit, data.total) : 0;
  const offset = data ? (data.page - 1) * data.limit : 0;

  return (
    <div className="page assets-page">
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
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua kategori</option>
          {CATEGORIES.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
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
              <th className="num">No</th>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  className={c.num ? "num" : undefined}
                  aria-sort={
                    sort === c.key
                      ? dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    className={`th-sort${sort === c.key ? " active" : ""}`}
                    onClick={() => toggleSort(c.key)}
                  >
                    {c.label}
                    <span className="sort-icon" aria-hidden="true">
                      {sort === c.key ? (dir === "asc" ? "▲" : "▼") : "↕"}
                    </span>
                  </button>
                </th>
              ))}
              <th>Tag Asset</th>
            </tr>
          </thead>
          <tbody>
            {data?.data.map((a, i) => (
              <tr key={a.asset_code}>
                <td className="num">{offset + i + 1}</td>
                <td className="mono">{a.asset_code}</td>
                <td>{a.asset_name}</td>
                <td>{a.serial_number ?? "-"}</td>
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
                <td>
                  <button
                    type="button"
                    className={
                      a.purchase_date
                        ? "btn-label"
                        : "btn-label btn-label-locked"
                    }
                    onClick={() => {
                      if (!a.purchase_date) {
                        setNotice(
                          "Lengkapi data dulu: tanggal beli " +
                            a.asset_code +
                            " belum diisi, label belum bisa dicetak.",
                        );
                        setTimeout(() => setNotice(null), 5000);
                        return;
                      }
                      setLabelAsset({
                        code: a.asset_code,
                        name: a.asset_name,
                        serial: a.serial_number,
                        location: a.location,
                      });
                    }}
                  >
                    Print
                  </button>
                  <Link
                    className="btn-label"
                    to={user?.role === "so" ? "/opname/" + a.asset_code : "/aset/" + a.asset_code + "/edit"}
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {data && data.data.length === 0 && (
              <tr>
                <td colSpan={14}>No asset data available yet.</td>
              </tr>
            )}
          </tbody>
        </table>
        {notice && (
          <div className="toast-warn" role="alert">
            {notice}
          </div>
        )}
        {labelAsset && (
          <LabelModal
            code={labelAsset.code}
            name={labelAsset.name}
            serial={labelAsset.serial}
            location={labelAsset.location}
            onClose={() => setLabelAsset(null)}
          />
        )}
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
