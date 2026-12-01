import { useEffect, useState } from "react";
import { getDashboardSummary } from "./api/dashboard";
import type { DashboardSummary } from "./types/api";

function App() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDashboardSummary()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p>Error: {error}</p>;
  if (!data) return <p>Memuat...</p>;
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}

export default App;
