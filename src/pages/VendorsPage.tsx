import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { ApiError } from "../api/client";
import { createVendor, listVendors, updateVendor } from "../api/vendors";
import type { VendorInput, VendorRow, VendorStatus } from "../api/vendors";

const msg = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

type SortKey =
  | "code"
  | "name"
  | "category"
  | "contact_name"
  | "phone"
  | "city"
  | "payment_term_days"
  | "status";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "code", label: "Kode" },
  { key: "name", label: "Nama vendor" },
  { key: "category", label: "Kategori" },
  { key: "contact_name", label: "Kontak" },
  { key: "phone", label: "Telepon" },
  { key: "city", label: "Kota" },
  { key: "payment_term_days", label: "Termin (hari)" },
  { key: "status", label: "Status" },
];

function sortValue(v: VendorRow, key: SortKey): string {
  switch (key) {
    case "payment_term_days":
      return v.payment_term_days === null
        ? ""
        : String(v.payment_term_days).padStart(5, "0");
    case "status":
      return v.status;
    default:
      return (v[key] ?? "").toLowerCase();
  }
}

interface FormState {
  name: string;
  category: string;
  contact_name: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  npwp: string;
  is_pkp: boolean;
  payment_term_days: string;
  bank_name: string;
  bank_account_no: string;
  bank_account_name: string;
  status: VendorStatus;
  notes: string;
}

const EMPTY: FormState = {
  name: "",
  category: "",
  contact_name: "",
  phone: "",
  email: "",
  website: "",
  address: "",
  city: "",
  npwp: "",
  is_pkp: false,
  payment_term_days: "",
  bank_name: "",
  bank_account_no: "",
  bank_account_name: "",
  status: "Active",
  notes: "",
};

function fromRow(v: VendorRow): FormState {
  return {
    name: v.name,
    category: v.category,
    contact_name: v.contact_name ?? "",
    phone: v.phone ?? "",
    email: v.email ?? "",
    website: v.website ?? "",
    address: v.address ?? "",
    city: v.city ?? "",
    npwp: v.npwp ?? "",
    is_pkp: v.is_pkp,
    payment_term_days:
      v.payment_term_days === null ? "" : String(v.payment_term_days),
    bank_name: v.bank_name ?? "",
    bank_account_no: v.bank_account_no ?? "",
    bank_account_name: v.bank_account_name ?? "",
    status: v.status,
    notes: v.notes ?? "",
  };
}

const nul = (s: string): string | null => {
  const t = s.trim();
  return t === "" ? null : t;
};

function toInput(f: FormState): VendorInput {
  const term = f.payment_term_days.trim();
  return {
    name: f.name.trim(),
    category: f.category,
    contact_name: nul(f.contact_name),
    phone: nul(f.phone),
    email: nul(f.email),
    website: nul(f.website),
    address: nul(f.address),
    city: nul(f.city),
    npwp: nul(f.npwp),
    is_pkp: f.is_pkp,
    payment_term_days: term === "" ? null : Number(term),
    bank_name: nul(f.bank_name),
    bank_account_no: nul(f.bank_account_no),
    bank_account_name: nul(f.bank_account_name),
    status: f.status,
    notes: nul(f.notes),
  };
}

export default function VendorsPage() {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(
    () =>
      listVendors()
        .then((r) => {
          setVendors(r.vendors);
          setCategories(r.categories);
          setLoaded(true);
        })
        .catch((err) => setError(msg(err, "Gagal memuat vendor"))),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) setModalOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, saving]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? vendors.filter((v) =>
          [v.code, v.name, v.category, v.contact_name, v.phone, v.email, v.city]
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
      : vendors;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (av === bv) return 0;
      if (av === "") return 1;
      if (bv === "") return -1;
      return av < bv ? -dir : dir;
    });
  }, [vendors, query, sortKey, sortDir]);

  if (user?.role !== "admin" && user?.role !== "procurement") return <Navigate to="/" replace />;

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const curPage = Math.min(page, pageCount);
  const view = rows.slice((curPage - 1) * pageSize, curPage * pageSize);
  const from = rows.length === 0 ? 0 : (curPage - 1) * pageSize + 1;
  const to = Math.min(curPage * pageSize, rows.length);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  }

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function openAdd() {
    setEditId(null);
    setForm({ ...EMPTY, category: categories[0] ?? "" });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(v: VendorRow) {
    setEditId(v.id);
    setForm(fromRow(v));
    setFormError(null);
    setModalOpen(true);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const body = toInput(form);
    try {
      if (editId === null) {
        await createVendor(body);
        setInfo("Vendor " + body.name + " ditambahkan.");
      } else {
        await updateVendor(editId, body);
        setInfo("Vendor " + body.name + " diperbarui.");
      }
      setModalOpen(false);
      setError(null);
      await load();
    } catch (err) {
      setFormError(msg(err, "Gagal menyimpan vendor"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(v: VendorRow) {
    const next: VendorStatus = v.status === "Active" ? "Inactive" : "Active";
    setBusyId(v.id);
    setError(null);
    setInfo(null);
    try {
      await updateVendor(v.id, { status: next });
      setInfo(
        v.name + (next === "Active" ? " diaktifkan." : " dinonaktifkan."),
      );
      await load();
    } catch (err) {
      setError(msg(err, "Gagal mengubah status"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page assets-page">
      <h1>Vendor</h1>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari kode, nama, kategori, kontak, kota..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            setPage(1);
          }}
        >
          <option value={10}>10 / halaman</option>
          <option value={25}>25 / halaman</option>
          <option value={50}>50 / halaman</option>
        </select>
        <button type="button" className="um-add" onClick={openAdd}>
          Add vendor
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {info && <p className="form-ok">{info}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  aria-sort={
                    sortKey === c.key
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    className={"th-sort" + (sortKey === c.key ? " active" : "")}
                    onClick={() => toggleSort(c.key)}
                  >
                    {c.label}
                    <span className="sort-icon" aria-hidden="true">
                      {sortKey === c.key
                        ? sortDir === "asc"
                          ? "\u25B2"
                          : "\u25BC"
                        : "\u2195"}
                    </span>
                  </button>
                </th>
              ))}
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {view.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="um-empty">
                  {loaded ? "No vendor data available yet" : "Load..."}
                </td>
              </tr>
            )}
            {view.map((v) => {
              const busy = busyId === v.id;
              return (
                <tr
                  key={v.id}
                  className={v.status === "Active" ? "" : "user-off"}
                >
                  <td>{v.code ?? "-"}</td>
                  <td>{v.name}</td>
                  <td>{v.category}</td>
                  <td>{v.contact_name ?? "-"}</td>
                  <td>{v.phone ?? "-"}</td>
                  <td>{v.city ?? "-"}</td>
                  <td>{v.payment_term_days ?? "-"}</td>
                  <td>{v.status === "Active" ? "Aktif" : "Nonaktif"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-label"
                      disabled={busy}
                      onClick={() => openEdit(v)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-label"
                      disabled={busy}
                      onClick={() => void toggleStatus(v)}
                    >
                      {v.status === "Active" ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span>
          {from}-{to} dari {rows.length}
        </span>
        <button disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>
          Sebelumnya
        </button>
        <span>
          Hal. {curPage} / {pageCount}
        </span>
        <button
          disabled={curPage >= pageCount}
          onClick={() => setPage(curPage + 1)}
        >
          Berikutnya
        </button>
      </div>

      {modalOpen && (
        <div
          className="um-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <form
            className="um-modal vd-modal"
            role="dialog"
            aria-modal="true"
            aria-label={editId === null ? "Tambah vendor" : "Edit vendor"}
            onSubmit={onSave}
          >
            <h2>{editId === null ? "Tambah vendor" : "Edit vendor"}</h2>
            {formError && <p className="form-warn">{formError}</p>}

            <h3 className="vd-section">Umum</h3>
            <div className="vd-grid">
              <label className="form-field vd-wide">
                <span>Nama vendor</span>
                <input
                  required
                  autoFocus
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Kategori</span>
                <select
                  required
                  value={form.category}
                  onChange={(e) => set("category", e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Status</span>
                <select
                  value={form.status}
                  onChange={(e) =>
                    set("status", e.target.value as VendorStatus)
                  }
                >
                  <option value="Active">Aktif</option>
                  <option value="Inactive">Nonaktif</option>
                </select>
              </label>
            </div>

            <h3 className="vd-section">Kontak</h3>
            <div className="vd-grid">
              <label className="form-field">
                <span>Nama kontak</span>
                <input
                  maxLength={100}
                  value={form.contact_name}
                  onChange={(e) => set("contact_name", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Telepon</span>
                <input
                  maxLength={30}
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Email</span>
                <input
                  type="email"
                  maxLength={190}
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Website</span>
                <input
                  maxLength={190}
                  value={form.website}
                  onChange={(e) => set("website", e.target.value)}
                />
              </label>
              <label className="form-field vd-wide">
                <span>Alamat</span>
                <input
                  maxLength={500}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Kota</span>
                <input
                  maxLength={100}
                  value={form.city}
                  onChange={(e) => set("city", e.target.value)}
                />
              </label>
            </div>

            <h3 className="vd-section">Pajak dan pembayaran</h3>
            <div className="vd-grid">
              <label className="form-field">
                <span>NPWP</span>
                <input
                  maxLength={30}
                  value={form.npwp}
                  onChange={(e) => set("npwp", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Termin pembayaran (hari)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  step={1}
                  value={form.payment_term_days}
                  onChange={(e) => set("payment_term_days", e.target.value)}
                />
              </label>
              <label className="vd-check vd-wide">
                <input
                  type="checkbox"
                  checked={form.is_pkp}
                  onChange={(e) => set("is_pkp", e.target.checked)}
                />
                <span>Pengusaha Kena Pajak (PKP)</span>
              </label>
            </div>

            <h3 className="vd-section">Rekening bank</h3>
            <div className="vd-grid">
              <label className="form-field">
                <span>Nama bank</span>
                <input
                  maxLength={100}
                  value={form.bank_name}
                  onChange={(e) => set("bank_name", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>No. rekening</span>
                <input
                  maxLength={50}
                  inputMode="numeric"
                  value={form.bank_account_no}
                  onChange={(e) => set("bank_account_no", e.target.value)}
                />
              </label>
              <label className="form-field vd-wide">
                <span>Atas nama</span>
                <input
                  maxLength={150}
                  value={form.bank_account_name}
                  onChange={(e) => set("bank_account_name", e.target.value)}
                />
              </label>
            </div>

            <label className="form-field">
              <span>Catatan</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </label>

            <div className="form-actions">
              <button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Save"}
              </button>
              <button
                type="button"
                className="btn-label"
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
