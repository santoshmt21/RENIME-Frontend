import { Menu, Search, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useState, type FormEvent } from "react";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../stores/auth.store";

interface NavbarProps {
  onMenuClick: () => void;
}

export function Navbar({ onMenuClick }: NavbarProps) {
  const [query, setQuery] = useState("");
  const { user, isAuthenticated } = useAuth();
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (value) navigate(`/explore?q=${encodeURIComponent(value)}`);
  };

  return (
    <header className="topbar">
      <button
        className="icon-button topbar__menu"
        type="button"
        aria-label="Open navigation"
        onClick={onMenuClick}
      >
        <Menu size={20} />
      </button>
      <form className="topbar__search" onSubmit={submitSearch}>
        <Search size={17} />
        <input
          aria-label="Search anime"
          placeholder="Search anime, genres, stories..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <kbd>↵</kbd>
      </form>
      <div className="topbar__actions">
        {isAuthenticated ? (
          <>
            <Link className="topbar__profile" to="/profile">
              <span className="avatar">{user?.username.slice(0, 1).toUpperCase()}</span>
              <span>{user?.username}</span>
            </Link>
            <button className="text-button" type="button" onClick={logout}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link className="topbar__signin" to="/login">
              <UserRound size={16} />
              <span>Sign in</span>
            </Link>
            <Link className="button button--primary topbar__signup" to="/register">
              Get started
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
