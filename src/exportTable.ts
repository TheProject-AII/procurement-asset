export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  width?: number;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
}

function dmy(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Excel: angka tetap angka; library dimuat hanya saat tombol ditekan.
export async function exportExcel<T>(
  fileBase: string,
  sheetName: string,
  cols: ExportColumn<T>[],
  rows: T[],
): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Data");
  ws.columns = [
    { header: "No", key: "no", width: 6 },
    ...cols.map((c, i) => ({ header: c.header, key: "c" + i, width: c.width ?? 18 })),
  ];
  rows.forEach((r, i) => {
    const row: Record<string, string | number | null> = { no: i + 1 };
    cols.forEach((c, j) => {
      const v = c.value(r);
      row["c" + j] = v === undefined ? null : v;
    });
    ws.addRow(row);
  });
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F5E9" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length + 1 } };
  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    fileBase + "_" + stamp() + ".xlsx",
  );
}

// PDF: bangun tabel lengkap di jendela baru lalu buka dialog cetak (Simpan sebagai PDF).
export const POOL_ADDRESS =
  "Jl. Raya Hankam, RT.003/RW.005, Jatiranggon, Kec. Jatisampurna, Kota Bks, Jawa Barat 17432";

export function printTable<T>(
  title: string,
  subtitle: string,
  cols: ExportColumn<T>[],
  rows: T[],
note?: string,
): void {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Pop-up diblokir browser. Izinkan pop-up lalu coba lagi.");
  const th = "<th>No</th>" + cols.map((c) => "<th>" + esc(c.header) + "</th>").join("");
  const tr = rows
    .map((r, i) => {
      const tds = cols
        .map((c) => {
          const v = c.value(r);
          return "<td>" + esc(v === null || v === undefined ? "" : String(v)) + "</td>";
        })
        .join("");
      return '<tr><td class="n">' + (i + 1) + "</td>" + tds + "</tr>";
    })
    .join("");
  const html =
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>" + esc(title) + "</title><style>" +
    "@page{size:A4 landscape;margin:10mm}" +
    "body{font-family:Arial,sans-serif;font-size:10px;color:#111}" +
    "h1{font-size:15px;margin:0 0 2px}p{margin:0 0 2px;color:#444}" +
    "table{border-collapse:collapse;width:100%;margin-top:8px}" +
    "th,td{border:1px solid #999;padding:3px 5px;text-align:left;vertical-align:top}" +
    "th{background:#e8f5e9}td.n{text-align:right}" +
    "thead{display:table-header-group}tr{page-break-inside:avoid}" +
    "</style></head><body><h1>" + esc(title) + "</h1>" +
    (subtitle ? "<p>" + esc(subtitle) + "</p>" : "") +
    "<p>Dicetak: " + dmy() + " | Total: " + rows.length + " data</p>" +
    (note ? "<p>" + esc(note) + "</p>" : "") +
    "<table><thead><tr>" + th + "</tr></thead><tbody>" + tr + "</tbody></table></body></html>";
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}

export async function emailPdf<T>(
  title: string,
  subtitle: string,
  fileBase: string,
  cols: ExportColumn<T>[],
  rows: T[] | Promise<T[]>,
  note?: string,
): Promise<void> {
  const win = window.open("", "_blank");
  if (!win) {
    throw new Error("Pop-up diblokir. Izinkan pop-up untuk situs ini lalu coba lagi.");
  }
  try {
    win.document.title = "Menyiapkan email...";
    win.document.body.innerText = "Menyiapkan PDF dan email, mohon tunggu...";
    const data = await rows;
    const { jsPDF } = await import("jspdf");
    const autoTable = (await import("jspdf-autotable")).default;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(14);
    doc.text(title, 14, 14);
    doc.setFontSize(9);
    doc.text(subtitle, 14, 20);
    doc.text("Dicetak: " + dmy() + " | Total: " + data.length + " data", 14, 25);
    if (note) doc.text(note, 14, 30);
    autoTable(doc, {
      startY: 34,
      head: [["No", ...cols.map((c) => c.header)]],
      body: data.map((r, i) => [
        String(i + 1),
        ...cols.map((c) => {
          const v = c.value(r);
          return v == null ? "" : String(v);
        }),
      ]),
      styles: { fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [22, 101, 52] },
    });
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, "0");
    const ymd = String(d.getFullYear()) + p2(d.getMonth() + 1) + p2(d.getDate());
    const dmyStr = p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + String(d.getFullYear());
    const name = fileBase + "_" + ymd + ".pdf";
    doc.save(name);
    const su = title + " - " + dmyStr;
    const body =
      "Terlampir " + title + " (" + data.length + " data).\n" +
      subtitle + "\n\nLampirkan file " + name + " yang baru terunduh.";
    win.location.href =
      "https://mail.google.com/mail/?view=cm&fs=1&su=" +
      encodeURIComponent(su) +
      "&body=" +
      encodeURIComponent(body);
  } catch (e) {
    win.close();
    throw e;
  }
}