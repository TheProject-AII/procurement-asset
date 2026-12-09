import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getConsumableSummary } from "../api/consumables";
import type { ConsumableSummary } from "../api/consumables";
import { formatNumber, formatRupiahFull, formatRupiahShort } from "../lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return (MONTHS[Number(m) - 1] ?? m) + " " + y;
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

export default function ConsumablesDashboard() {
  const [data, setData] = useState<ConsumableSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getConsumableSummary()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p>Gagal memuat data: {error}</p>;
  if (!data) return <p>Memuat...</p>;

  const months = data.by_month.map((m) => ({ label: monthLabel(m.month), total: m.total }));
  const items = data.top_items.map((i) => ({
    label: i.name.length > 20 ? i.name.slice(0, 19) + "..." : i.name,
    total: i.total,
  }));

  return (
    <>
      <p className="subtitle">
        Pengeluaran barang habis pakai dari permintaan pembelian berstatus dibeli atau
        diterima. Nilai berdasarkan harga estimasi (jumlah x harga satuan) di permintaan.
      </p>
      <div className="kpis">
        <Kpi label="Total pengeluaran" value={formatRupiahFull(data.total)} />
        <Kpi label="Jumlah permintaan" value={formatNumber(data.request_count)} />
        <Kpi label="Jumlah item" value={formatNumber(data.item_count)} />
      </div>

      <div className="charts">
        <section className="card">
          <h2>Pengeluaran per bulan</h2>
          <p className="kpi-note">12 bulan terakhir, per tanggal dibeli.</p>
          {months.length === 0 ? (
            <p className="kpi-note">No data available.</p>
          ) : (
            <div style={{ width: "100%", height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={months} margin={{ top: 24, right: 8, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fill: "var(--fg)", fontSize: 11 }} />
                  <YAxis
                    width={64}
                    tickFormatter={(v) => formatRupiahShort(Number(v))}
                    tick={{ fill: "var(--muted)", fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(v) => [formatRupiahShort(Number(v)), "Pengeluaran"]}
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

        <section className="card">
          <h2>10 barang dengan pengeluaran terbesar</h2>
          {items.length === 0 ? (
            <p className="kpi-note">No data available.</p>
          ) : (
            <div style={{ width: "100%", height: Math.max(160, items.length * 34 + 40) }}>
              <ResponsiveContainer>
                <BarChart data={items} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="var(--border)" />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatRupiahShort(Number(v))}
                    tick={{ fill: "var(--muted)", fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={120}
                    tick={{ fill: "var(--fg)", fontSize: 11 }}
                  />
                  <Tooltip formatter={(v) => [formatRupiahFull(Number(v)), "Pengeluaran"]} />
                  <Bar
                    dataKey="total"
                    fill="var(--chart-1)"
                    radius={[4, 4, 4, 4]}
                    barSize={12}
                    background={{ fill: "var(--border)", radius: 4 }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <h2 className="section-title">Pengeluaran habis pakai per divisi</h2>
      <div className="kpis">
        {data.by_division.map((d) => (
          <Kpi
            key={d.name}
            label={"Divisi " + d.name}
            value={formatRupiahFull(d.total)}
            note={
              data.total > 0
                ? ((d.total / data.total) * 100).toFixed(1).replace(".", ",") + "% dari total"
                : undefined
            }
          />
        ))}
      </div>
    </>
  );
}
