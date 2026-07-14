import { api } from "./client";
import type { User } from "../types";

export interface Credentials {
  email: string;
  password: string;
}

export interface RegisterInput extends Credentials {
  name: string;
}

export const authApi = {
  me: () => api.get<User>("/api/auth/me"),
  login: (input: Credentials) => api.post<User>("/api/auth/login", input),
  register: (input: RegisterInput) => api.post<User>("/api/auth/register", input),
  logout: () => api.post<void>("/api/auth/logout"),
};
