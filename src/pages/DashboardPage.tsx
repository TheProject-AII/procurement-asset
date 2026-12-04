import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getDashboardSummary } from "../api/dashboard";
import { formatNumber, formatRupiahShort } from "../lib/format";
import type { CountItem, DashboardSummary } from "../types/api";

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
            height: Math.max(160, items.length * 40 + 40),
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
                width={100}
                tick={{ fill: "var(--fg)", fontSize: 12 }}
              />
              <Tooltip formatter={(v) => [formatNumber(Number(v)), "Jumlah"]} />
              <Bar
                dataKey="total"
                fill="var(--chart-1)"
                radius={[0, 4, 4, 0]}
              />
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

  useEffect(() => {
    getDashboardSummary()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="page">
      <h1>Dashboard Aset</h1>
      <p className="subtitle">
        Active assets (excluding those with a status of Disposed or Lost).
      </p>

      {error && <p>Gagal memuat data: {error}</p>}
      {!data && !error && <p>Memuat...</p>}

      {data && (
        <>
          <div className="kpis">
            <Kpi label="Jumlah aset" value={formatNumber(data.asset_count)} />
            <Kpi
              label="Total biaya pengadaan"
              value={formatRupiahShort(data.total_purchase_price)}
              note={`dari ${formatNumber(data.valued_count)} aset yang datanya lengkap`}
            />
            <Kpi
              label="Total nilai buku"
              value={formatRupiahShort(data.total_book_value)}
            />
            <Kpi
              label="Data belum lengkap"
              value={formatNumber(data.missing_value_count)}
              note="aset tanpa tanggal atau harga beli"
              warn={data.missing_value_count > 0}
            />
          </div>

          <div className="charts">
            <CountBarChart title="Aset per kategori" items={data.by_category} />
            <CountBarChart title="Aset per status" items={data.by_status} />
            <CountBarChart title="Aset per lokasi" items={data.by_location} />
            <CountBarChart title="Aset per divisi" items={data.by_division} />
          </div>
          <h2 className="section-title">Total biaya pengadaan per divisi</h2>
          <div className="kpis">
            {data.purchase_by_division.map((d) => (
              <Kpi
                key={d.name}
                label={"Divisi " + d.name}
                value={formatRupiahShort(d.total)}
                note={
                  data.total_purchase_price > 0
                    ? (d.total / data.total_purchase_price * 100)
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
