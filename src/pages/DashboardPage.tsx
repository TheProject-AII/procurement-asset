import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  LabelList,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getDashboardSummary } from "../api/dashboard";
import ConsumablesDashboard from "./ConsumablesDashboard";
import VehiclesDashboard from "./VehiclesDashboard";
import { formatNumber, formatRupiahFull, formatRupiahShort } from "../lib/format";
import type { CountItem, DashboardSummary, YearCost } from "../types/api";

function Kpi({
  label,
  value,
  note,
  warn,
}: {
  label: string;
  value: string;
  note?: string;
  warn?: boolean;
}) {
  return (
    <div className={`card${warn ? " kpi-warn" : ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

function CountBarChart({
  title,
  items,
}: {
  title: string;
  items: CountItem[];
}) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="kpi-note">No data available.</p>
      ) : (
        <div
          style={{
            width: "100%",
            height: Math.max(140, items.length * 30 + 40),
          }}
        >
          <ResponsiveContainer>
            <BarChart
              data={items}
              layout="vertical"
              margin={{ left: 8, right: 16 }}
            >
              <CartesianGrid horizontal={false} stroke="var(--border)" />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: "var(--muted)", fontSize: 12 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={92}
                tick={{ fill: "var(--fg)", fontSize: 11 }}
              />
              <Tooltip formatter={(v) => [formatNumber(Number(v)), "Jumlah"]} />
              <Bar
                dataKey="total"
                fill="var(--chart-1)"
                radius={[4, 4, 4, 4]}
                barSize={10}
                background={{ fill: "var(--border)", radius: 4 }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function YearCostChart({ items }: { items: YearCost[] }) {
  const data = items.map((i) => ({
    label: String(i.year) + " (" + formatNumber(i.count) + " unit)",
    total: i.total,
  }));
  return (
    <section className="card">
      <h2>Total APC</h2>
      <p className="kpi-note">Semua status aset, per tahun tanggal beli.</p>
      {data.length === 0 ? (
        <p className="kpi-note">No data available.</p>
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 24, right: 8, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--fg)", fontSize: 11 }}
              />
              <YAxis
                width={64}
                tickFormatter={(v) => formatRupiahShort(Number(v))}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <Tooltip
                formatter={(v) => [
                  formatRupiahShort(Number(v)),
                  "Total biaya pengadaan",
                ]}
              />
              <Bar dataKey="total" fill="var(--chart-1)" radius={[4, 4, 0, 0]}>
                <LabelList
                  dataKey="total"
                  position="top"
                  formatter={(v) => formatRupiahShort(Number(v))}
                  fill="var(--fg)"
                  fontSize={11}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
export default function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"asset" | "consumable" | "vehicle">("asset");

  useEffect(() => {
    getDashboardSummary()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="page dash-page">
      <h1>Dashboard</h1>
      <div className="au-switch" style={{ maxWidth: 520 }}>
        <button
          type="button"
          className={tab === "asset" ? "on" : ""}
          onClick={() => setTab("asset")}
        >
          Fixed Asset
        </button>
        <button
          type="button"
          className={tab === "consumable" ? "on" : ""}
          onClick={() => setTab("consumable")}
        >
          Consumables
        </button>
        <button
          type="button"
          className={tab === "vehicle" ? "on" : ""}
          onClick={() => setTab("vehicle")}
        >
          Kendaraan
        </button>
      </div>
      {tab === "asset" && (
        <p className="subtitle">
          Active assets (excluding those with a status of Disposed or Lost).
        </p>
      )}

      {tab === "consumable" && <ConsumablesDashboard />}
      {tab === "vehicle" && <VehiclesDashboard />}
      {tab === "asset" && error && <p>Gagal memuat data: {error}</p>}
      {tab === "asset" && !data && !error && <p>Memuat...</p>}

      {tab === "asset" && data && (
        <>
          <div className="kpis">
            <Kpi label="Jumlah aset" value={formatNumber(data.asset_count)} />
            <Kpi
              label="Total biaya pengadaan"
              value={formatRupiahFull(data.total_purchase_price)}
              note={`dari ${formatNumber(data.valued_count)} aset yang datanya lengkap`}
            />
            <Kpi
              label="Total nilai buku"
              value={formatRupiahFull(data.total_book_value)}
              note={"harga beli \u2212 (harga beli \u00f7 umur manfaat) \u00d7 lama dipakai"}
            />
            <Kpi
              label="Data belum lengkap"
              value={formatNumber(data.missing_value_count)}
              note="aset tanpa tanggal atau harga beli"
              warn={data.missing_value_count > 0}
            />
          </div>

          <div className="charts">
            <CountBarChart title="Asset by Category" items={data.by_category} />
            <CountBarChart title="Asset by Status" items={data.by_status} />
            <CountBarChart title="Asset by Location" items={data.by_location} />
            <CountBarChart title="Asset by Division" items={data.by_division} />
            <YearCostChart items={data.purchase_by_year} />
          </div>
          <h2 className="section-title">
            Total procurement costs per division
          </h2>
          <div className="kpis">
            {data.purchase_by_division.map((d) => (
              <Kpi
                key={d.name}
                label={"Divisi " + d.name}
                value={formatRupiahFull(d.total)}
                note={
                  data.total_purchase_price > 0
                    ? ((d.total / data.total_purchase_price) * 100)
                        .toFixed(1)
                        .replace(".", ",") + "% dari total"
                    : undefined
                }
              />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
