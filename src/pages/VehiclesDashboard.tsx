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
import { Link } from "react-router-dom";
import { getVehicleSummary } from "../api/vehicleDashboard";
import type { VehicleSummary } from "../api/vehicleDashboard";
import { formatNumber } from "../lib/format";

function Kpi({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className={`card${warn ? " kpi-warn" : ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

function CountBars({
  title,
  items,
  labelWidth = 92,
  wide = false,
}: {
  title: string;
  items: { name: string; total: number }[];
  labelWidth?: number;
  wide?: boolean;
}) {
  return (
    <section className="card" style={wide ? { gridColumn: "span 2" } : undefined}>
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="kpi-note">No data available.</p>
      ) : (
        <div style={{ width: "100%", height: Math.max(140, items.length * 30 + 40) }}>
          <ResponsiveContainer>
            <BarChart data={items} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} stroke="var(--border)" />
              <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={labelWidth} tick={{ fill: "var(--fg)", fontSize: 11 }} />
              <Tooltip formatter={(v) => [formatNumber(Number(v)), "Unit"]} />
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

function YearBars({ items }: { items: { name: string; total: number }[] }) {
  return (
    <section className="card">
      <h2>Unit per tahun kendaraan</h2>
      {items.length === 0 ? (
        <p className="kpi-note">No data available.</p>
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer>
            <BarChart data={items} margin={{ top: 24, right: 8, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fill: "var(--fg)", fontSize: 11 }} />
              <YAxis width={40} allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 11 }} />
              <Tooltip formatter={(v) => [formatNumber(Number(v)), "Unit"]} />
              <Bar dataKey="total" fill="var(--chart-1)" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="total" position="top" fill="var(--fg)" fontSize={11} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function fmtDate(s: string): string {
  const [y, m, d] = s.split("-");
  return d + "/" + m + "/" + y;
}

function dayText(n: number): string {
  if (n < 0) return "Lewat " + formatNumber(-n) + " hari";
  if (n === 0) return "Hari ini";
  return formatNumber(n) + " hari lagi";
}

export default function VehiclesDashboard() {
  const [data, setData] = useState<VehicleSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getVehicleSummary()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p>Gagal memuat data: {error}</p>;
  if (!data) return <p>Memuat...</p>;

  return (
    <>
      <p className="subtitle">
        Kendaraan berstatus Active. Jatuh tempo dihitung dari tanggal pajak tahunan dan STNK 5 tahun.
      </p>
      <div className="kpis">
        <Kpi
          label="Unit aktif"
          value={formatNumber(data.active)}
          note={`dari ${formatNumber(data.total)} unit terdata (${formatNumber(data.total - data.active)} tidak aktif)`}
        />
        <Kpi
          label="Lewat jatuh tempo"
          value={formatNumber(data.overdue)}
          note="pajak atau STNK sudah lewat"
          warn={data.overdue > 0}
        />
        <Kpi label="Jatuh tempo 30 hari" value={formatNumber(data.soon)} note="pajak atau STNK, belum lewat" />
        <Kpi
          label="Tanggal belum lengkap"
          value={formatNumber(data.missing)}
          note="unit aktif tanpa tanggal pajak atau STNK"
          warn={data.missing > 0}
        />
      </div>

      <div className="charts">
        <CountBars title="Vehicle by Location" items={data.by_pool} />
        <CountBars title="Vehicle by Owner" items={data.by_owner} labelWidth={200} wide />
        <YearBars items={data.by_year} />
      </div>

      <h2 className="section-title">Perlu diperpanjang</h2>
      <section className="card">
        <p className="kpi-note">
          10 jatuh tempo terdekat (yang sudah lewat tampil paling atas).{" "}
          <Link to="/kendaraan">Lihat semua kendaraan</Link>
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nopol</th>
                <th>Model</th>
                <th>Jenis</th>
                <th>Jatuh tempo</th>
                <th>Sisa</th>
              </tr>
            </thead>
            <tbody>
              {data.due_list.map((d) => (
                <tr key={d.kind + "-" + d.id}>
                  <td className="mono">{d.plate_number}</td>
                  <td>{d.model ?? "-"}</td>
                  <td>{d.kind}</td>
                  <td>{fmtDate(d.due)}</td>
                  <td className={d.days_left < 0 ? "veh-over" : d.days_left <= 30 ? "veh-soon" : ""}>
                    {dayText(d.days_left)}
                  </td>
                </tr>
              ))}
              {data.due_list.length === 0 && (
                <tr>
                  <td colSpan={5}>Tidak ada data</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
