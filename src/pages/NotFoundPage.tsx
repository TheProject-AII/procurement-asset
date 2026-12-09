export default function NotFoundPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        padding: 24,
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: 64, margin: 0 }}>404</h1>
      <p style={{ margin: 0 }}>Halaman tidak ditemukan.</p>
      <a href="/lelang-umum">Ke beranda lelang</a>
    </div>
  );
}
