import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import DashboardPage from "./pages/DashboardPage";
import AssetsPage from "./pages/AssetsPage";

function App() {
  return (
    <BrowserRouter>
      <nav className="nav">
        <NavLink to="/" end>
          Dashboard
        </NavLink>
        <NavLink to="/aset">Aset</NavLink>
      </nav>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/aset" element={<AssetsPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
