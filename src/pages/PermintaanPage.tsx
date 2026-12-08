import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ApiError } from "../api/client";
import { createPr, getPrMaster, getPrSuggestions } from "../api/pr";
import type { PrItemInput, PrMaster } from "../api/pr";

const msg = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

interface ItemRow {
  item_name: string;
  item_type: string;
  qty: string;
  unit: string;
  est_price: string;
  note: string;
}

const emptyItem = (): ItemRow => ({
  item_name: "",
  item_type: "",
  qty: "1",
  unit: "pcs",
  est_price: "",
  note: "",
});

const rupiah = (n: number) => "Rp " + Math.round(n).toLocaleString("id-ID");

export default function PermintaanPage() {
  const [master, setMaster] = useState<PrMaster | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [entityId, setEntityId] = useState("");
  const [site, setSite] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [neededDate, setNeededDate] = useState("");
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<ItemRow[]>([emptyItem()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ id: number; code: string } | null>(null);

  useEffect(() => {
    getPrMaster()
      .then(setMaster)
      .catch((e) => setError(msg(e, "Gagal memuat data")));
    getPrSuggestions()
      .then((r) => setNames(r.names))
      .catch(() => setNames([]));
  }, []);

  const setItem = (i: number, key: keyof ItemRow, value: string) =>
    setItems((rows) =>
      rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)),
    );

  const total = items.reduce((sum, it) => {
    const q = Number(it.qty);
    const p = Number(it.est_price);
    return sum + (q > 0 && p > 0 ? q * p : 0);
  }, 0);

  const reset = () => {
    setEntityId("");
    setSite("");
    setDivisionId("");
    setNeededDate("");
    setReason("");
    setItems([emptyItem()]);
    setError("");
    setDone(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const rows: PrItemInput[] = [];
    for (const it of items) {
      if (it.item_type !== "asset" && it.item_type !== "consumable") {
        setError("Pilih jenis barang (Aset atau Habis pakai) di setiap baris");
        return;
      }
      const qty = Number(it.qty);
      if (!(qty > 0)) {
        setError("Jumlah barang harus lebih dari 0");
        return;
      }
      const price = it.est_price.trim() === "" ? null : Number(it.est_price);
      if (price !== null && !(price >= 0)) {
        setError("Estimasi harga tidak valid");
        return;
      }
      rows.push({
        item_name: it.item_name.trim(),
        item_type: it.item_type,
        qty,
        unit: it.unit,
        est_price: price,
        note: it.note.trim() === "" ? null : it.note.trim(),
      });
    }
    setSaving(true);
    try {
      const res = await createPr({
        entity_id: Number(entityId),
        site,
        division_id: Number(divisionId),
        needed_date: neededDate === "" ? null : neededDate,
        reason: reason.trim() === "" ? null : reason.trim(),
        items: rows,
      });
      setDone(res);
    } catch (err) {
      setError(msg(err, "Gagal mengirim permintaan"));
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="page">
        <div className="form-card form-success">
          <p className="form-ok">Permintaan berhasil diajukan</p>
          <p className="form-code">{done.code}</p>
          <div className="form-actions">
            <button type="button" className="btn-label" onClick={reset}>
              Buat permintaan lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  const units = master?.units ?? ["pcs"];

  return (
    <div className="page">
      <h1>Permintaan Barang</h1>
      <form className="form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="form-field">
            Perusahaan
            <select
              required
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
            >
              <option value="">Pilih perusahaan</option>
              {master?.entities.map((en) => (
                <option key={en.id} value={en.id}>
                  {en.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Site
            <select required value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="">Pilih site</option>
              {master?.sites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Divisi
            <select
              required
              value={divisionId}
              onChange={(e) => setDivisionId(e.target.value)}
            >
              <option value="">Pilih divisi</option>
              {master?.divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Dibutuhkan paling lambat
            <input
              type="date"
              value={neededDate}
              onChange={(e) => setNeededDate(e.target.value)}
            />
          </label>
          <label className="form-field form-wide">
            Alasan permintaan
            <input
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>

        <datalist id="pr-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <div className="pr-items">
          <div className="pr-items-head">
            <span>Nama barang</span>
            <span>Jenis</span>
            <span>Jumlah</span>
            <span>Satuan</span>
            <span>Harga satuan (Rp)</span>
            <span>Catatan</span>
            <span />
          </div>
          {items.map((it, i) => (
            <div className="pr-item" key={i}>
              <input
                required
                list="pr-names"
                maxLength={200}
                placeholder="Ketik atau pilih nama barang"
                value={it.item_name}
                onChange={(e) => setItem(i, "item_name", e.target.value)}
              />
              <select
                required
                value={it.item_type}
                onChange={(e) => setItem(i, "item_type", e.target.value)}
              >
                <option value="">Jenis</option>
                <option value="asset">Aset</option>
                <option value="consumable">Habis pakai</option>
              </select>
              <input
                required
                type="number"
                min="0.01"
                step="any"
                value={it.qty}
                onChange={(e) => setItem(i, "qty", e.target.value)}
              />
              <select
                required
                value={it.unit}
                onChange={(e) => setItem(i, "unit", e.target.value)}
              >
                {units.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Rp"
                value={
                  it.est_price === ""
                    ? ""
                    : Number(it.est_price).toLocaleString("id-ID")
                }
                onChange={(e) =>
                  setItem(
                    i,
                    "est_price",
                    e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""),
                  )
                }
              />
              <input
                maxLength={300}
                placeholder="Catatan"
                value={it.note}
                onChange={(e) => setItem(i, "note", e.target.value)}
              />
              <button
                type="button"
                className="pr-del"
                disabled={items.length === 1}
                onClick={() => setItems((rows) => rows.filter((_, j) => j !== i))}
              >
                Hapus
              </button>
            </div>
          ))}
          <div>
            <button
              type="button"
              className="btn-label"
              onClick={() => setItems((rows) => [...rows, emptyItem()])}
            >
              + Tambah barang
            </button>
          </div>
          <div className="pr-total">Total estimasi: {rupiah(total)}</div>
        </div>

        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Mengirim..." : "Ajukan Permintaan"}
          </button>
        </div>
      </form>
    </div>
  );
}
