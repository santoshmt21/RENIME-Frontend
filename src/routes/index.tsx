import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { MainLayout } from "../layouts/MainLayout";
import { AIChat } from "../pages/AIChat";
import { Analytics } from "../pages/Analytics";
import { AnimeDetails } from "../pages/AnimeDetails";
import { Explore } from "../pages/Explore";
import { ForYou } from "../pages/ForYou";
import { Home } from "../pages/Home";
import { Login } from "../pages/Login";
import { MyLibrary } from "../pages/MyLibrary";
import { NotFound } from "../pages/NotFound";
import { Profile } from "../pages/Profile";
import { Register } from "../pages/Register";
import { useAuth } from "../hooks/useAuth";

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<Home />} />
        <Route path="explore" element={<Explore />} />
        <Route path="anime/:id" element={<AnimeDetails />} />
        <Route path="for-you" element={<ForYou />} />
        <Route
          path="library"
          element={<RequireAuth><MyLibrary /></RequireAuth>}
        />
        <Route path="ai-chat" element={<AIChat />} />
        <Route path="analytics" element={<Analytics />} />
        <Route
          path="profile"
          element={<RequireAuth><Profile /></RequireAuth>}
        />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
