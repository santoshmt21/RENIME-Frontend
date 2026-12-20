import type { AuthResponse, User } from "../types";
import { api, TOKEN_STORAGE_KEY } from "./api";

const USER_STORAGE_KEY = "renime_user";

function saveSession(session: AuthResponse): AuthResponse {
  window.localStorage.setItem(TOKEN_STORAGE_KEY, session.access_token);
  window.localStorage.setItem(
    USER_STORAGE_KEY,
    JSON.stringify(session.user),
  );
  return session;
}

export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/users/login", {
      email,
      password,
    });
    return saveSession(data);
  },

  async register(
    username: string,
    email: string,
    password: string,
  ): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/users/register", {
      username,
      email,
      password,
    });
    return saveSession(data);
  },

  async getMe(): Promise<User> {
    const { data } = await api.get<User>("/users/me");
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
    return data;
  },

  logout(): void {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
  },

  getStoredUser(): User | null {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;

    try {
      return JSON.parse(raw) as User;
    } catch {
      window.localStorage.removeItem(USER_STORAGE_KEY);
      return null;
    }
  },
};
