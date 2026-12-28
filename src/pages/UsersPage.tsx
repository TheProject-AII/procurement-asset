import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { ApiError } from "../api/client";
import { createUser, listUsers, updateUser } from "../api/users";
import type { NewUser, Role, UserPatch, UserRow } from "../api/users";

const msg = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function fmt(ts: string | null): string {
  if (!ts) return "-";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("id-ID");
}

type SortKey = "name" | "email" | "role" | "is_active" | "last_login_at";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Nama" },
  { key: "email", label: "Email" },
  { key: "role", label: "Role" },
  { key: "is_active", label: "Status" },
  { key: "last_login_at", label: "Login terakhir" },
];

function sortValue(u: UserRow, key: SortKey): string {
  switch (key) {
    case "name":
      return u.name.toLowerCase();
    case "email":
      return u.email.toLowerCase();
    case "role":
      return u.role;
    case "is_active":
      return u.is_active ? "1" : "0";
    case "last_login_at":
      return u.last_login_at ?? "";
  }
}

const EMPTY: NewUser = { email: "", name: "", role: "staff", password: "" };

export default function UsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<NewUser>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [resetId, setResetId] = useState<number | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(
    () =>
      listUsers()
        .then((r) => {
          setUsers(r.users);
          setLoaded(true);
        })
        .catch((err) => setError(msg(err, "Gagal memuat pengguna"))),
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
      ? users.filter((u) =>
          (u.name + " " + u.email + " " + u.role).toLowerCase().includes(q),
        )
      : users;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (av === bv) return 0;
      if (av === "") return 1; // nilai kosong selalu di bawah
      if (bv === "") return -1;
      return av < bv ? -dir : dir;
    });
  }, [users, query, sortKey, sortDir]);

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

  function openModal() {
    setForm(EMPTY);
    setFormError(null);
    setModalOpen(true);
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const email = form.email.trim();
    try {
      await createUser({ ...form, email, name: form.name.trim() });
      setModalOpen(false);
      setInfo("Pengguna " + email + " ditambahkan.");
      setError(null);
      await load();
    } catch (err) {
      setFormError(msg(err, "Gagal menambah pengguna"));
    } finally {
      setSaving(false);
    }
  }

  async function patch(
    u: UserRow,
    body: UserPatch,
    okMsg: string,
  ): Promise<boolean> {
    setBusyId(u.id);
    setError(null);
    setInfo(null);
    try {
      await updateUser(u.id, body);
      setInfo(okMsg);
      await load();
      return true;
    } catch (err) {
      setError(msg(err, "Gagal menyimpan perubahan"));
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function doReset(u: UserRow) {
    if (resetPw.length < 10) {
      setError("Password baru minimal 10 karakter");
      return;
    }
    const ok = await patch(
      u,
      { password: resetPw },
      "Password " + u.email + " diganti.",
    );
    if (ok) {
      setResetId(null);
      setResetPw("");
    }
  }

  return (
    <div className="page assets-page">
      <h1>Pengguna</h1>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari nama, email, atau role..."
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
        <button type="button" className="um-add" onClick={openModal}>
          Add User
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
                  {loaded ? "No user data available yet" : "Loading..."}
                </td>
              </tr>
            )}
            {view.map((u) => {
              const self = u.id === user.id;
              const busy = busyId === u.id;
              return (
                <tr key={u.id} className={u.is_active ? "" : "user-off"}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      value={u.role}
                      disabled={self || busy}
                      onChange={(e) =>
                        void patch(
                          u,
                          { role: e.target.value as Role },
                          "Role " + u.email + " diubah.",
                        )
                      }
                    >
                      <option value="staff">Staff</option>
                      <option value="admin">Administrator</option>
                <option value="so">Petugas SO</option><option value="peminta">Peminta</option><option value="procurement">Procurement</option><option value="mekanik">Mekanik</option><option value="manager">Manager</option>
                    </select>
                  </td>
                  <td>{u.is_active ? "Aktif" : "Nonaktif"}</td>
                  <td>{fmt(u.last_login_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-label"
                      disabled={self || busy}
                      onClick={() =>
                        void patch(
                          u,
                          { is_active: !u.is_active },
                          u.email +
                            (u.is_active ? " dinonaktifkan." : " diaktifkan."),
                        )
                      }
                    >
                      {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    {resetId === u.id ? (
                      <span className="reset-inline">
                        <input
                          type="password"
                          placeholder="Password baru"
                          autoComplete="new-password"
                          maxLength={72}
                          value={resetPw}
                          onChange={(e) => setResetPw(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn-label"
                          disabled={busy}
                          onClick={() => void doReset(u)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn-label"
                          onClick={() => {
                            setResetId(null);
                            setResetPw("");
                          }}
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn-label"
                        disabled={busy}
                        onClick={() => {
                          setResetId(u.id);
                          setResetPw("");
                        }}
                      >
                        Reset password
                      </button>
                    )}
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
            className="um-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah pengguna"
            onSubmit={onCreate}
          >
            <h2>Add User</h2>
            {formError && <p className="form-warn">{formError}</p>}
            <label className="form-field">
              <span>Email</span>
              <input
                type="email"
                required
                autoFocus
                maxLength={190}
                autoComplete="off"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Nama</span>
              <input
                required
                maxLength={100}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Role</span>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as Role })
                }
              >
                <option value="staff">Staff</option>
                <option value="admin">Administrator</option>
                <option value="so">Petugas SO</option><option value="peminta">Peminta</option><option value="procurement">Procurement</option><option value="mekanik">Mekanik</option><option value="manager">Manager</option>
              </select>
            </label>
            <label className="form-field">
              <span>Password awal (min. 10 karakter)</span>
              <input
                type="password"
                required
                minLength={10}
                maxLength={72}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </label>
            <div className="form-actions">
              <button type="submit" disabled={saving}>
                {saving ? "Processing..." : "Save"}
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
