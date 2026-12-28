import { BrowserRouter, Route, Routes } from "react-router-dom";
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
import PublicVehiclePage from "./pages/PublicVehiclePage";
import VehiclesPage from "./pages/VehiclesPage";
import VehicleCheckPage from "./pages/VehicleCheckPage";
import SoReportPage from "./pages/SoReportPage";
import PermintaanPage from "./pages/PermintaanPage";
import RiwayatPermintaanPage from "./pages/RiwayatPermintaanPage";
import DetailPermintaanPage from "./pages/DetailPermintaanPage";
import ProcurementPage from "./pages/ProcurementPage";
import StokPage from "./pages/StokPage";
import MemoFinancePage from "./pages/MemoFinancePage";
import LoginPage from "./pages/LoginPage";
import SoLoginPage from "./pages/SoLoginPage";
import AreaPickerPage from "./pages/AreaPickerPage";
import WorkshopHomePage from "./pages/WorkshopHomePage";
import FmsTechniciansPage from "./pages/FmsTechniciansPage";
import FmsPartsPage from "./pages/FmsPartsPage";
import FmsOpnamePage from "./pages/FmsOpnamePage";
import FmsHistoryPage from "./pages/FmsHistoryPage";
import NotFoundPage from "./pages/NotFoundPage";
import PublicAssetPage from "./pages/PublicAssetPage";
import AuctionsPage from "./pages/AuctionsPage";
import AuctionLetterPage from "./pages/AuctionLetterPage";
import AuctionProposalPage from "./pages/AuctionProposalPage";
import PublicAuctionsPage from "./pages/PublicAuctionsPage";
import PublicAuctionDetailPage from "./pages/PublicAuctionDetailPage";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/so" element={<SoLoginPage />} />
          <Route path="/aset/external/:code" element={<PublicAssetPage />} />
          <Route path="/k/:plate" element={<PublicVehiclePage />} />
        <Route path="/lelang-umum" element={<PublicAuctionsPage />} />
        <Route path="/lelang-umum/:id" element={<PublicAuctionDetailPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/lelang/:id/surat/:jenis" element={<AuctionLetterPage />} />
            <Route path="/lelang/:id/usulan" element={<AuctionProposalPage />} />
        <Route path="/pilih-area" element={<AreaPickerPage />} />
        <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/workshop" element={<WorkshopHomePage />} />
              <Route path="/workshop/teknisi" element={<FmsTechniciansPage />} />
              <Route path="/workshop/sparepart/:kondisi" element={<FmsPartsPage />} />
              <Route path="/workshop/opname" element={<FmsOpnamePage />} />
              <Route path="/workshop/riwayat" element={<FmsHistoryPage />} />
              <Route path="/aset" element={<AssetsPage />} />
              <Route path="/aset/baru" element={<AddAssetPage />} />
              <Route path="/aset/:code/edit" element={<EditAssetPage />} />
              <Route path="/pengguna" element={<UsersPage />} />
              <Route path="/vendor" element={<VendorsPage />} />
              <Route path="/opname" element={<OpnamePage />} />
<Route path="/permintaan" element={<PermintaanPage />} />
<Route path="/permintaan/riwayat" element={<RiwayatPermintaanPage />} />
<Route path="/permintaan/riwayat/:id" element={<DetailPermintaanPage />} />
<Route path="/procurement" element={<ProcurementPage />} />
<Route path="/stok" element={<StokPage />} />
<Route path="/procurement/memo/:id" element={<MemoFinancePage />} />
              <Route path="/opname/laporan" element={<SoReportPage />} />
          <Route path="/lelang" element={<AuctionsPage />} />
          <Route path="/kendaraan" element={<VehiclesPage />} />
              <Route path="/opname/:code" element={<EditAssetPage opname />} />
        <Route path="/opname/k/:plate" element={<VehicleCheckPage />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
