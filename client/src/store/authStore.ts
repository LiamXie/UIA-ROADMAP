import { create } from "zustand";
import type { User } from "../types";
import { authApi, type Credentials, type RegisterInput } from "../api/auth";
import { ApiError } from "../api/client";

interface AuthState {
  user: User | null;
  status: "loading" | "authenticated" | "unauthenticated";
  error: string | null;
  init: () => Promise<void>;
  login: (input: Credentials) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: "loading",
  error: null,

  init: async () => {
    try {
      const user = await authApi.me();
      set({ user, status: "authenticated" });
    } catch {
      set({ user: null, status: "unauthenticated" });
    }
  },

  login: async (input) => {
    set({ error: null });
    try {
      const user = await authApi.login(input);
      set({ user, status: "authenticated" });
    } catch (err) {
      set({ error: err instanceof ApiError ? err.message : "Login failed" });
      throw err;
    }
  },

  register: async (input) => {
    set({ error: null });
    try {
      const user = await authApi.register(input);
      set({ user, status: "authenticated" });
    } catch (err) {
      set({ error: err instanceof ApiError ? err.message : "Registration failed" });
      throw err;
    }
  },

  logout: async () => {
    await authApi.logout();
    set({ user: null, status: "unauthenticated" });
  },
}));
