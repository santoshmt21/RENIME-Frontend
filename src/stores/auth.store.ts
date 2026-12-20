import { create } from "zustand";
import type { User } from "../types";
import { authService } from "../services/auth.service";
import { TOKEN_STORAGE_KEY } from "../services/api";

interface AuthState {
  token: string | null;
  user: User | null;
  setSession: (token: string, user: User) => void;
  logout: () => void;
}

function loadStoredUser(): User | null {
  return authService.getStoredUser();
}

export const useAuthStore = create<AuthState>((set) => ({
  token:
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(TOKEN_STORAGE_KEY),
  user: typeof window === "undefined" ? null : loadStoredUser(),
  setSession: (token, user) => set({ token, user }),
  logout: () => {
    authService.logout();
    set({ token: null, user: null });
  },
}));
