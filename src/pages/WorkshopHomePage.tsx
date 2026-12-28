import { useEffect } from "react";
import { useAuth } from "../auth/auth-context";
import { setArea } from "../auth/areas";

export default function WorkshopHomePage() {
  const { user } = useAuth();
  useEffect(() => {
    setArea("workshop");
  }, []);

  return (
    <div className="page">
      <h1>FMS - Fleet Management System</h1>
      <div className="card" style={{ padding: 24, maxWidth: 560 }}>
        <p style={{ margin: 0 }}>
          Halo, {user?.name}. Menu sparepart, SPK perbaikan, dan repair cost akan hadir di sini.
        </p>
      </div>
    </div>
  );
}