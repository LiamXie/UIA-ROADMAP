import { create } from "zustand";
import type { Comment } from "../types";
import { commentsApi } from "../api/comments";

interface CommentsState {
  byEventId: Record<string, Comment[]>;
  loadingEventId: string | null;
  fetchForEvent: (eventId: string) => Promise<void>;
  addComment: (eventId: string, body: string) => Promise<void>;
  removeComment: (id: string, eventId: string) => Promise<void>;
  applyCreated: (comment: Comment) => void;
  applyDeleted: (id: string, eventId: string) => void;
}

export const useCommentsStore = create<CommentsState>((set, get) => ({
  byEventId: {},
  loadingEventId: null,

  fetchForEvent: async (eventId) => {
    set({ loadingEventId: eventId });
    try {
      const comments = await commentsApi.list(eventId);
      set((state) => ({
        byEventId: { ...state.byEventId, [eventId]: comments },
        loadingEventId: null,
      }));
    } catch {
      set({ loadingEventId: null });
    }
  },

  addComment: async (eventId, body) => {
    const comment = await commentsApi.create(eventId, body);
    get().applyCreated(comment);
  },

  removeComment: async (id, eventId) => {
    await commentsApi.remove(id);
    get().applyDeleted(id, eventId);
  },

  applyCreated: (comment) =>
    set((state) => {
      const existing = state.byEventId[comment.eventId] ?? [];
      if (existing.some((c) => c.id === comment.id)) return state;
      return {
        byEventId: { ...state.byEventId, [comment.eventId]: [...existing, comment] },
      };
    }),

  applyDeleted: (id, eventId) =>
    set((state) => ({
      byEventId: {
        ...state.byEventId,
        [eventId]: (state.byEventId[eventId] ?? []).filter((c) => c.id !== id),
      },
    })),
}));
