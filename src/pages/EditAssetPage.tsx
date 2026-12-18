import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { deleteAsset, getAssetDetail, updateAsset } from "../api/edit";
import { recordOpname } from "../api/opname";
import { useAuth } from "../auth/auth-context";
import type { AssetDetail, UpdateAsset } from "../api/edit";
import PicField from "../components/PicField";
import PhotoSlots from "../components/PhotoSlots";
import OpnameHistory from "../components/OpnameHistory";
import { getMaster } from "../api/master";

const STATUSES = ["Active", "Repair", "Borrowed", "Disposed", "Lost"];
const CONDITIONS = ["Excellent", "Good", "Fair", "Damaged"];

interface FormState {
  asset_name: string;
  brand: string;
  model: string;
  serial_number: string;
  purchase_date: string;
  purchase_price: string;
  useful_life_years: string;
  status: string;
  asset_condition: string;
  remarks: string;
  division: string;
  location: string;
  entity: string;
  category: string;
}

function changedFields(
  d: AssetDetail,
  f: FormState,
  picDirty: boolean,
): string[] {
  const out: string[] = [];
  if (f.asset_name.trim() !== d.asset_name) out.push("asset_name");
  if (f.brand.trim() !== (d.brand ?? "")) out.push("brand");
  if (f.model.trim() !== (d.model ?? "")) out.push("model");
  if (f.serial_number.trim() !== (d.serial_number ?? ""))
    out.push("serial_number");
  if (f.purchase_date !== (d.purchase_date ?? "")) out.push("purchase_date");
  const price =
    d.purchase_price === null ? "" : String(Number(d.purchase_price));
  if (f.purchase_price !== price) out.push("purchase_price");
  if (f.useful_life_years !== String(d.useful_life_years))
    out.push("useful_life_years");
  if (f.status !== d.status) out.push("status");
  if (f.asset_condition !== d.asset_condition) out.push("asset_condition");
  if (f.remarks.trim() !== (d.remarks ?? "")) out.push("remarks");
  if (f.entity !== d.entity) out.push("entity");
  if (f.category !== d.category) out.push("category");
  if (f.division !== d.division) out.push("division");
  if (f.location !== d.location) out.push("location");
  if (picDirty) out.push("user_pic");
  return out;
}

export default function EditAssetPage({
  opname = false,
}: {
  opname?: boolean;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "procurement";
  const { code = "" } = useParams();
  const [detail, setDetail] = useState<AssetDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [pic, setPic] = useState("");
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [picDirty, setPicDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [brands, setBrands] = useState<string[]>([]);
  const [divisions, setDivisions] = useState<{ code: string; name: string }[]>([]);
  const [locations, setLocations] = useState<{ name: string }[]>([]);
  const [entities, setEntities] = useState<{ code: string; name: string }[]>([]);
  const [categories, setCategories] = useState<{ code: string; name: string }[]>([]);
  const [done, setDone] = useState<{ code: string; changed: boolean } | null>(
    null,
  );

  useEffect(() => {
    getAssetDetail(code)
      .then((d) => {
        setDetail(d);
        setPic(d.user_pic ?? "");
        setForm({
          asset_name: d.asset_name,
          brand: d.brand ?? "",
          model: d.model ?? "",
          serial_number: d.serial_number ?? "",
          purchase_date: d.purchase_date ?? "",
          purchase_price:
            d.purchase_price === null ? "" : String(Number(d.purchase_price)),
          useful_life_years: String(d.useful_life_years),
          status: d.status,
          asset_condition: d.asset_condition,
          remarks: d.remarks ?? "",
          division: d.division,
          location: d.location,
          entity: d.entity,
          category: d.category,
        });
      })
      .catch((err) =>
        setLoadError(
          err instanceof ApiError ? err.message : "Gagal memuat aset",
        ),
      );
  }, [code]);

  useEffect(() => {
    getMaster()
      .then((m) => {
        setBrands(m.brands);
        setDivisions(m.divisions);
        setLocations(m.locations);
        setEntities(m.entities);
        setCategories(m.categories);
      })
      .catch(() => setBrands([]));
  }, []);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

    async function doDelete() {
    if (!detail) return;
    setDeleting(true);
    setDeleteErr(null);
    try {
      await deleteAsset(detail.asset_code);
      navigate("/aset", { replace: true });
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : "Gagal menghapus aset");
      setDeleting(false);
    }
  }
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form || !detail) return;
    setSaving(true);
    setError(null);
    const body: UpdateAsset = {
      asset_name: form.asset_name.trim(),
      brand: form.brand.trim() || null,
      model: form.model.trim() || null,
      serial_number: form.serial_number.trim() || null,
      purchase_price:
        form.purchase_price === "" ? null : Number(form.purchase_price),
      useful_life_years: Number(form.useful_life_years),
      status: form.status,
      asset_condition: form.asset_condition,
      remarks: form.remarks.trim() || null,
      division: form.division,
      location: form.location,
    };
    if (form.purchase_date !== "") {
      body.purchase_date = form.purchase_date;
    } else if (detail.purchase_date) {
      body.purchase_date = null;
    }
    if (isAdmin && form.entity !== detail.entity) body.entity = form.entity;
    if (isAdmin && form.category !== detail.category) body.category = form.category;
    if (picDirty) {
      body.user_pic = pic.trim() || null;
      body.employee_id = employeeId;
    }
    try {
      if (opname) {
        const changed = changedFields(detail, form, picDirty);
        let finalCode = detail.asset_code;
        if (changed.length > 0) {
          const upd = await updateAsset(detail.asset_code, body);
          finalCode = upd.asset_code;
        }
        await recordOpname(finalCode, changed);
        navigate("/opname", { replace: true, state: { saved: finalCode } });
        return;
      }
      const res = await updateAsset(detail.asset_code, body);
      setDone({ code: res.asset_code, changed: res.code_changed });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <div className="page">
        <h1>{opname ? "Stok Opname" : "Edit Aset"}</h1>
        <p className="form-warn">{loadError}</p>
        <Link to={opname ? "/opname" : "/aset"}>{opname ? "Kembali ke scan" : "Kembali ke Data Aset"}</Link>
      </div>
    );
  }
  if (!detail || !form) {
    return (
      <div className="page">
        <h1>{opname ? "Stok Opname" : "Edit Aset"}</h1>
        <p>Memuat...</p>
      </div>
    );
  }
  if (done) {
    return (
      <div className="page">
        <h1>{opname ? "Stok Opname" : "Edit Aset"}</h1>
        <div className="form-card form-success">
          <p>Perubahan tersimpan.</p>
          <p className="form-code">{done.code}</p>
          {done.changed && (
            <p className="form-sub">
              Kode aset berganti otomatis. Label lama tidak berlaku lagi, cetak ulang label.
            </p>
          )}
          <div className="form-actions">
            <Link to={opname ? "/opname" : "/aset"}>{opname ? "Kembali ke scan" : "Kembali ke Data Aset"}</Link>
          </div>
        </div>
      </div>
    );
  }

  const provisional = Number(detail.code_provisional) === 1;

  return (
    <div className="page">
      <h1>{opname ? "Stok Opname" : "Edit Aset"}</h1>
      <div className="edit-layout">
<div className="edit-main">
<form className="form-card" onSubmit={onSubmit}>
        <p className="form-code">{detail.asset_code}</p>
        
        {provisional && (
          <p className="form-warn">
            Kode ini masih sementara. Isi tanggal beli, lalu kode berganti
            otomatis dan label bisa dicetak.
          </p>
        )}
        {error && <p className="form-warn">{error}</p>}

        <label className="form-field">
          <span>Entity</span>
          <select
            value={form.entity}
            disabled={!isAdmin}
            onChange={(e) => set("entity", e.target.value)}
          >
            {entities.map((x) => (
              <option key={x.code} value={x.code}>
                {x.code} - {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Kategori</span>
          <select
            value={form.category}
            disabled={!isAdmin}
            onChange={(e) => set("category", e.target.value)}
          >
            {categories.map((x) => (
              <option key={x.code} value={x.code}>
                {x.code} - {x.name}
              </option>
            ))}
          </select>
        </label>
        {(form.entity !== detail.entity || form.category !== detail.category) && (
          <p className="form-warn">
            Kode aset akan berganti dan label lama tidak berlaku lagi. Cetak
            ulang label setelah disimpan.
          </p>
        )}
        <label className="form-field">
          <span>Divisi</span>
          <select
            value={form.division}
            onChange={(e) => set("division", e.target.value)}
          >
            {!divisions.some((x) => x.code === form.division) && (
              <option value={form.division}>{form.division}</option>
            )}
            {divisions.map((x) => (
              <option key={x.code} value={x.code}>
                {x.code} - {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Lokasi</span>
          <select
            value={form.location}
            onChange={(e) => set("location", e.target.value)}
          >
            {!locations.some((x) => x.name === form.location) && (
              <option value={form.location}>{form.location}</option>
            )}
            {locations.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Nama aset</span>
          <input
            required
            maxLength={255}
            value={form.asset_name}
            onChange={(e) => set("asset_name", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Brand</span>
          <input
            maxLength={100}
            value={form.brand}
            list="brand-options"
            onChange={(e) => set("brand", e.target.value)}
          />
          <datalist id="brand-options">
            {brands.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label className="form-field">
          <span>Model</span>
          <input
            maxLength={100}
            value={form.model}
            onChange={(e) => set("model", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Serial number</span>
          <input
            maxLength={100}
            value={form.serial_number}
            onChange={(e) => set("serial_number", e.target.value)}
          />
        </label>
        <PicField
          value={pic}
          employeeId={employeeId}
          onChange={(text, id) => {
            setPic(text);
            setEmployeeId(id);
            setPicDirty(true);
          }}
        />
        <label className="form-field">
          <span>Tanggal beli</span>
          <input
            type="date"
            value={form.purchase_date}
            onChange={(e) => set("purchase_date", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Harga beli</span>
          <input
            type="number"
            min={0}
            value={form.purchase_price}
            onChange={(e) => set("purchase_price", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Umur manfaat (tahun)</span>
          <input
            type="number"
            min={1}
            max={50}
            required
            value={form.useful_life_years}
            onChange={(e) => set("useful_life_years", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Status</span>
          <select
            value={form.status}
            onChange={(e) => set("status", e.target.value)}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Kondisi</span>
          <select
            value={form.asset_condition}
            onChange={(e) => set("asset_condition", e.target.value)}
          >
            {CONDITIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Catatan</span>
          <textarea
            maxLength={2000}
            value={form.remarks}
            onChange={(e) => set("remarks", e.target.value)}
          />
        </label>

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Processing..." : opname ? "Simpan dan scan berikutnya" : "Save"}
          </button>
          <Link to={opname ? "/opname" : "/aset"}>{opname ? "Batal" : "Cancel"}</Link>
        </div>
      </form>
      <PhotoSlots code={detail.asset_code} />
      {(user?.role === "admin" || user?.role === "procurement" || user?.role === "so") && (<OpnameHistory code={detail.asset_code} />)}
</div>
      {isAdmin && !opname && (
        <aside className="edit-side">
<div className="form-card danger-zone">
          <h2>Hapus aset</h2>
          <p className="form-sub">
            Aset beserta foto dan riwayatnya dihapus permanen dan tidak bisa dikembalikan.
          </p>
          <button type="button" className="btn-danger" onClick={() => setShowDelete(true)}>
            Hapus aset
          </button>
        </div>
</aside>
      )}
</div>
      {showDelete && (
        <div
          className="modal-backdrop"
          onClick={() => !deleting && setShowDelete(false)}
        >
          <div
            className="modal-box"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Yakin mau dihapus?</h2>
            <p>
              Aset <strong>{detail.asset_code}</strong> ({detail.asset_name}) akan
              dihapus permanen beserta foto dan riwayat pemeriksaannya. Tindakan ini
              tidak bisa dibatalkan.
            </p>
            <p className="modal-note">
              Kalau aset hanya sudah tidak dipakai, lebih aman ubah statusnya jadi
              Disposed atau Lost.
            </p>
            {deleteErr && <p className="error">{deleteErr}</p>}
            <div className="modal-actions">
              <button type="button" disabled={deleting} onClick={() => setShowDelete(false)}>
                Batal
              </button>
              <button type="button" className="btn-danger" disabled={deleting} onClick={doDelete}>
                {deleting ? "Menghapus..." : "Ya, hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
