import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import AuthGuard from "./components/AuthGuard";
import Navbar from "./components/Navbar";
import Dashboard from "./pages/Dashboard";
import Screener from "./pages/Screener";
import Portfolio from "./pages/Portfolio";
import Analysis from "./pages/Analysis";
import News from "./pages/News";
import Auth from "./pages/Auth";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path="/auth" element={<Auth />} />

          {/* App shell (all other routes) */}
          <Route path="/*" element={
            <div className="layout">
              <Navbar />
              <Routes>
                <Route path="/"          element={<Dashboard />} />
                <Route path="/screener"  element={<Screener />} />
                <Route path="/portfolio" element={<AuthGuard><Portfolio /></AuthGuard>} />
                <Route path="/analysis"  element={<AuthGuard><Analysis /></AuthGuard>} />
                <Route path="/news"      element={<AuthGuard><News /></AuthGuard>} />
              </Routes>
            </div>
          } />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
