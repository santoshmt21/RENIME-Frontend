import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Heart, Library, LogOut, Star, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../stores/auth.store";
import { libraryService } from "../services/library.service";
import { Loader } from "../components/common/Loader";

export function Profile() {
  const { user, isAuthenticated } = useAuth();
  const logout = useAuthStore((state) => state.logout);
  const stats = useQuery({
    queryKey: ["library", "stats"],
    queryFn: libraryService.stats,
    enabled: isAuthenticated,
  });

  if (!isAuthenticated || !user) {
    return (
      <div className="auth-prompt panel">
        <span className="page-heading__icon"><UserRound /></span>
        <h1>Your profile awaits.</h1>
        <p>Sign in to see your account and library activity.</p>
        <Link className="button button--primary" to="/login">Sign in</Link>
      </div>
    );
  }

  if (stats.isLoading) return <Loader label="Loading your profile" />;

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div><p className="eyebrow">YOUR RENIME ACCOUNT</p><h1>Profile</h1></div>
        <button className="button button--ghost" type="button" onClick={logout}>
          <LogOut size={16} /> Sign out
        </button>
      </header>
      <section className="profile-card panel">
        <div className="profile-avatar">{user.username.slice(0, 1).toUpperCase()}</div>
        <div>
          <p className="eyebrow">ANIME EXPLORER</p>
          <h2>{user.username}</h2>
          <p>{user.email}</p>
          {user.created_at && (
            <span className="profile-card__joined">
              <CalendarDays size={14} /> Member since {new Date(user.created_at).toLocaleDateString()}
            </span>
          )}
        </div>
      </section>
      {stats.error && <div className="notice notice--error">Could not load library stats.</div>}
      <div className="library-stats">
        <div className="panel library-stat"><Library size={18} /><span>Watchlist</span><strong>{stats.data?.watchlist_total ?? "—"}</strong></div>
        <div className="panel library-stat"><Heart size={18} /><span>Favorites</span><strong>{stats.data?.favorites ?? "—"}</strong></div>
        <div className="panel library-stat"><Star size={18} /><span>Rated anime</span><strong>{stats.data?.rated_anime ?? "—"}</strong></div>
        <div className="panel library-stat"><Star size={18} /><span>Average rating</span><strong>{stats.data?.average_rating?.toFixed(1) ?? "—"}</strong></div>
      </div>
    </div>
  );
}
