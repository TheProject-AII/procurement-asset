import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { ApiError } from "../api/client";
import { createAsset, getMaster } from "../api/master";
import PhotoSlots from "../components/PhotoSlots";
import type { MasterData, NewAsset } from "../api/master";
import LabelModal from "../components/LabelModal";
import PicField from "../components/PicField";

const STATUSES = ["Active", "Repair", "Borrowed", "Disposed", "Lost"];
const CONDITIONS = ["Excellent", "Good", "Fair", "Damaged"];

const EMPTY = {
  entity: "",
  category: "",
  division: "",
  location: "",
  asset_name: "",
  brand: "",
  model: "",
  serial_number: "",
  user_pic: "",
  purchase_date: "",
  purchase_price: "",
  useful_life_years: "",
  status: "Active",
  asset_condition: "Good",
  remarks: "",
};
type FormState = typeof EMPTY;
type FieldEvent = ChangeEvent<
  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
>;

export default function AddAssetPage() {
  const [master, setMaster] = useState<MasterData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    code: string;
    name: string;
    serial: string | null;
    location: string | null;
    hasDate: boolean;
  } | null>(null);
  const [showLabel, setShowLabel] = useState(false);
  const [labelNotice, setLabelNotice] = useState(false);
  const [employeeId, setEmployeeId] = useState<number | null>(null);

  useEffect(() => {
    getMaster()
      .then(setMaster)
      .catch((e: unknown) =>
        setLoadError(
          e instanceof Error ? e.message : "Gagal memuat data master",
        ),
      );
  }, []);

  const set = (key: keyof FormState) => (e: FieldEvent) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const payload: NewAsset = {
      entity: form.entity,
      category: form.category,
      division: form.division,
      location: form.location,
      asset_name: form.asset_name.trim(),
      status: form.status,
      asset_condition: form.asset_condition,
    };
    const optText = [
      "brand",
      "model",
      "serial_number",
      "user_pic",
      "remarks",
    ] as const;
    for (const k of optText) {
      const v = form[k].trim();
      if (v) payload[k] = v;
    }
    if (form.purchase_date) payload.purchase_date = form.purchase_date;
    if (employeeId !== null) payload.employee_id = employeeId;
    if (form.purchase_price !== "")
      payload.purchase_price = Number(form.purchase_price);
    if (form.useful_life_years !== "")
      payload.useful_life_years = Number(form.useful_life_years);

    setSaving(true);
    try {
      const res = await createAsset(payload);
      setCreated({
        code: res.asset_code,
        name: payload.asset_name,
        serial: payload.serial_number ?? null,
        location: payload.location,
        hasDate: !!payload.purchase_date,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan aset");
    } finally {
      setSaving(false);
    }
  }

  function addAnother() {
    setForm((f) => ({
      ...EMPTY,
      entity: f.entity,
      category: f.category,
      division: f.division,
      location: f.location,
    }));
    setCreated(null);
    setEmployeeId(null);
    setShowLabel(false);
    setLabelNotice(false);
  }

  if (loadError) {
    return (
      <div className="page">
        <h1>Add Asset</h1>
        <p className="form-error">{loadError}</p>
      </div>
    );
  }
  if (!master) {
    return (
      <div className="page">
        <h1>Add Asset</h1>
        <p>Loading...</p>
      </div>
    );
  }

  if (created) {
    return (
      <div className="page">
        <h1>Add Asset</h1>
        <div className="form-card form-success">
          <p>Aset tersimpan dengan kode:</p>
          <p className="form-code">{created.code}</p>
          <p className="form-sub">{created.name}</p>
          {labelNotice && (
            <p className="form-warn">
              Lengkapi data dulu: tanggal beli belum diisi. Kode ini masih
              sementara dan akan berganti otomatis setelah tanggal beli
              dilengkapi, baru label bisa dicetak.
            </p>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn-print"
              onClick={() => {
                if (!created.hasDate) {
                  setLabelNotice(true);
                  return;
                }
                setShowLabel(true);
              }}
            >
              Cetak label
            </button>
            <button type="button" className="btn-label" onClick={addAnother}>
              Add another
            </button>
          </div>
        </div>
        <PhotoSlots code={created.code} />
        {showLabel && (
          <LabelModal
            code={created.code}
            name={created.name}
            serial={created.serial}
            location={created.location}
            onClose={() => setShowLabel(false)}
          />
        )}
      </div>
    );
  }

  const catDefault = master.categories.find(
    (c) => c.code === form.category,
  )?.default_useful_life_years;

  return (
    <div className="page">
      <h1>Add Asset</h1>
      <form className="form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="form-field">
            Entity *
            <select required value={form.entity} onChange={set("entity")}>
              <option value="">Pilih entity</option>
              {master.entities.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.code}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            Kategori *
            <select required value={form.category} onChange={set("category")}>
              <option value="">Pilih kategori</option>
              {master.categories.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.code} - {x.name}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            Divisi *
            <select required value={form.division} onChange={set("division")}>
              <option value="">Pilih divisi</option>
              {master.divisions.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.code}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            Lokasi *
            <select required value={form.location} onChange={set("location")}>
              <option value="">Pilih lokasi</option>
              {master.locations.map((x) => (
                <option key={x.name} value={x.name}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field form-wide">
            Nama aset *
            <input
              required
              maxLength={255}
              value={form.asset_name}
              onChange={set("asset_name")}
            />
          </label>

          <label className="form-field">
            Merek
            <input
              maxLength={100}
              value={form.brand}
              list="brand-options"
              onChange={set("brand")}
            />
            <datalist id="brand-options">
              {master.brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </label>

          <label className="form-field">
            Model
            <input maxLength={100} value={form.model} onChange={set("model")} />
          </label>

          <label className="form-field">
            Serial number (SN)
            <input
              maxLength={100}
              value={form.serial_number}
              onChange={set("serial_number")}
            />
          </label>

          <PicField
            value={form.user_pic}
            employeeId={employeeId}
            onChange={(text, id) => {
              setForm((f) => ({ ...f, user_pic: text }));
              setEmployeeId(id);
            }}
          />

          <label className="form-field">
            Tanggal beli
            <input
              type="date"
              value={form.purchase_date}
              onChange={set("purchase_date")}
            />
          </label>

          <label className="form-field">
            Harga (Rp)
            <input
              type="number"
              min={0}
              value={form.purchase_price}
              onChange={set("purchase_price")}
            />
          </label>

          <label className="form-field">
            Masa manfaat (tahun)
            <input
              type="number"
              min={1}
              max={50}
              placeholder={catDefault ? "Default " + catDefault : ""}
              value={form.useful_life_years}
              onChange={set("useful_life_years")}
            />
          </label>

          <label className="form-field">
            Status
            <select value={form.status} onChange={set("status")}>
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>

          <label className="form-field">
            Kondisi
            <select
              value={form.asset_condition}
              onChange={set("asset_condition")}
            >
              {CONDITIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>

          <label className="form-field form-wide">
            Catatan
            <textarea rows={2} value={form.remarks} onChange={set("remarks")} />
          </label>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="form-actions">
          <button type="submit" className="btn-print" disabled={saving}>
            {saving ? "Processing..." : "Save Asset"}
          </button>
        </div>
      </form>
    </div>
  );
}
