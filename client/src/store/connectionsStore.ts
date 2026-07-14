import { create } from "zustand";
import type { Connection, ConnectionInput } from "../types";
import { connectionsApi } from "../api/connections";

interface ConnectionsState {
  connections: Connection[];
  status: "loading" | "loaded" | "error";
  fetchAll: () => Promise<void>;
  createConnection: (input: ConnectionInput) => Promise<void>;
  deleteConnection: (id: string) => Promise<void>;
  applyCreated: (connection: Connection) => void;
  applyDeleted: (id: string) => void;
}

export const useConnectionsStore = create<ConnectionsState>((set, get) => ({
  connections: [],
  status: "loading",

  fetchAll: async () => {
    set({ status: "loading" });
    try {
      const connections = await connectionsApi.list();
      set({ connections, status: "loaded" });
    } catch {
      set({ status: "error" });
    }
  },

  createConnection: async (input) => {
    const connection = await connectionsApi.create(input);
    get().applyCreated(connection);
  },

  deleteConnection: async (id) => {
    await connectionsApi.remove(id);
    get().applyDeleted(id);
  },

  applyCreated: (connection) =>
    set((state) =>
      state.connections.some((c) => c.id === connection.id)
        ? state
        : { connections: [...state.connections, connection] }
    ),

  applyDeleted: (id) =>
    set((state) => ({
      connections: state.connections.filter((c) => c.id !== id),
    })),
}));
