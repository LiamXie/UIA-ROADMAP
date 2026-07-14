import { create } from "zustand";
import type { TimelineEvent, EventInput } from "../types";
import { eventsApi } from "../api/events";

function eventSortTime(event: TimelineEvent): number {
  return event.startDate ? new Date(event.startDate).getTime() : event.posX ?? Infinity;
}

interface EventsState {
  events: TimelineEvent[];
  status: "loading" | "loaded" | "error";
  error: string | null;
  selectedEventId: string | null;
  fetchAll: () => Promise<void>;
  createEvent: (input: EventInput) => Promise<void>;
  updateEvent: (id: string, input: Partial<EventInput>) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  selectEvent: (id: string | null) => void;
  // applied by realtime socket events
  applyCreated: (event: TimelineEvent) => void;
  applyUpdated: (event: TimelineEvent) => void;
  applyDeleted: (id: string) => void;
  bumpCommentCount: (eventId: string, delta: number) => void;
}

export const useEventsStore = create<EventsState>((set, get) => ({
  events: [],
  status: "loading",
  error: null,
  selectedEventId: null,

  fetchAll: async () => {
    set({ status: "loading", error: null });
    try {
      const events = await eventsApi.list();
      set({ events, status: "loaded" });
    } catch {
      set({ status: "error", error: "Failed to load timeline events" });
    }
  },

  createEvent: async (input) => {
    const event = await eventsApi.create(input);
    get().applyCreated(event);
  },

  updateEvent: async (id, input) => {
    const event = await eventsApi.update(id, input);
    get().applyUpdated(event);
  },

  deleteEvent: async (id) => {
    await eventsApi.remove(id);
    get().applyDeleted(id);
  },

  selectEvent: (id) => set({ selectedEventId: id }),

  applyCreated: (event) =>
    set((state) => ({
      events: state.events.some((e) => e.id === event.id)
        ? state.events
        : [...state.events, event].sort(
            (a, b) => eventSortTime(a) - eventSortTime(b)
          ),
    })),

  applyUpdated: (event) =>
    set((state) => ({
      events: state.events
        .map((e) => (e.id === event.id ? event : e))
        .sort((a, b) => eventSortTime(a) - eventSortTime(b)),
    })),

  applyDeleted: (id) =>
    set((state) => ({
      events: state.events.filter((e) => e.id !== id),
      selectedEventId: state.selectedEventId === id ? null : state.selectedEventId,
    })),

  bumpCommentCount: (eventId, delta) =>
    set((state) => ({
      events: state.events.map((e) =>
        e.id === eventId
          ? { ...e, _count: { comments: Math.max(0, e._count.comments + delta) } }
          : e
      ),
    })),
}));
