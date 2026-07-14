import { api } from "./client";
import type { Connection, ConnectionInput } from "../types";

export const connectionsApi = {
  list: () => api.get<Connection[]>("/api/connections"),
  create: (input: ConnectionInput) => api.post<Connection>("/api/connections", input),
  remove: (id: string) => api.delete<void>(`/api/connections/${id}`),
};
