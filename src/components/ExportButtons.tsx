import type { CSSProperties } from "react";

const base: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 38,
  height: 38,
  padding: 0,
  border: "1px solid #d0d5dd",
  borderRadius: 8,
  background: "#fff",
  cursor: "pointer",
};

function Icon({ kind }: { kind: "xls" | "pdf" | "mail" }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "mail" ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </>
      ) : (
        <>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
          {kind === "xls" ? <path d="M9 13l5 5M14 13l-5 5" /> : <path d="M9 13h6M9 17h6" />}
        </>
      )}
    </svg>
  );
}

export default function ExportButtons({
  count,
  onExcel,
  onPdf,
  onEmail,
}: {
  count: number;
  onExcel?: () => void;
  onPdf: () => void;
  onEmail?: () => void;
}) {
  const off = count === 0;
  const dim: CSSProperties = off ? { opacity: 0.45, cursor: "not-allowed" } : {};
  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
      {onExcel && (<button
        type="button"
        title={"Export Excel (" + count + " baris)"}
        aria-label={"Export Excel, " + count + " baris"}
        disabled={off}
        onClick={onExcel}
        style={{ ...base, ...dim, color: "#1d6f42" }}
      >
        <Icon kind="xls" />
      </button>)}
      <button
        type="button"
        title={"Export PDF (" + count + " baris)"}
        aria-label={"Export PDF, " + count + " baris"}
        disabled={off}
        onClick={onPdf}
        style={{ ...base, ...dim, color: "#c62828" }}
      >
        <Icon kind="pdf" />
      </button>
      {onEmail && (
        <button
          type="button"
          title={"Kirim lewat email (PDF, " + count + " baris)"}
          aria-label={"Kirim email, PDF " + count + " baris"}
          disabled={off}
          onClick={onEmail}
          style={{ ...base, ...dim, color: "#1a56db" }}
        >
          <Icon kind="mail" />
        </button>
      )}
    </span>
  );
}