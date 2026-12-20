import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { Footer } from "./Footer";

export function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      {menuOpen && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          type="button"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="app-shell__main">
        <Navbar onMenuClick={() => setMenuOpen((open) => !open)} />
        <main className="page-content" key={location.pathname}>
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
