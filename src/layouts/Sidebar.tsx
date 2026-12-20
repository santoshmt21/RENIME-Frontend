import {
  BarChart3,
  Compass,
  Heart,
  Home,
  Library,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const links = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/for-you", label: "For you", icon: Sparkles },
  { to: "/library", label: "My library", icon: Library },
  { to: "/ai-chat", label: "AI assistant", icon: MessageCircle },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
];

interface SidebarProps {
  open?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ open = false, onNavigate }: SidebarProps) {
  return (
    <aside className={`sidebar ${open ? "sidebar--open" : ""}`}>
      <div className="sidebar__brand">
        <span className="brand-mark">R</span>
        <span>RENIME<span className="brand-period">.</span></span>
      </div>
      <p className="sidebar__label">DISCOVER</p>
      <nav className="sidebar__nav" aria-label="Primary navigation">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            className={({ isActive }) => `sidebar__link ${isActive ? "is-active" : ""}`}
            end={end}
            key={to}
            onClick={onNavigate}
            to={to}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__note">
        <Heart size={16} />
        <span>A universe of stories, curated for you.</span>
      </div>
      <div className="sidebar__footer">RENIME · V1.0</div>
    </aside>
  );
}
