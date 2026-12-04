import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import ProtectedRoute from "./auth/ProtectedRoute";
import AppLayout from "./components/AppLayout";
import DashboardPage from "./pages/DashboardPage";
import AssetsPage from "./pages/AssetsPage";
import AddAssetPage from "./pages/AddAssetPage";
import EditAssetPage from "./pages/EditAssetPage";
import UsersPage from "./pages/UsersPage";
import VendorsPage from "./pages/VendorsPage";
import OpnamePage from "./pages/OpnamePage";
import LoginPage from "./pages/LoginPage";
import PublicAssetPage from "./pages/PublicAssetPage";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/aset/external/:code" element={<PublicAssetPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/aset" element={<AssetsPage />} />
              <Route path="/aset/baru" element={<AddAssetPage />} />
              <Route path="/aset/:code/edit" element={<EditAssetPage />} />
              <Route path="/pengguna" element={<UsersPage />} />
              <Route path="/vendor" element={<VendorsPage />} />
              <Route path="/opname" element={<OpnamePage />} />
              <Route path="/opname/:code" element={<EditAssetPage opname />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
