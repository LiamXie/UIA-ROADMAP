import { api } from "./client";
import type { TimelineEvent, EventInput } from "../types";

export const eventsApi = {
  list: () => api.get<TimelineEvent[]>("/api/events"),
  create: (input: EventInput) => api.post<TimelineEvent>("/api/events", input),
  update: (id: string, input: Partial<EventInput>) =>
    api.put<TimelineEvent>(`/api/events/${id}`, input),
  remove: (id: string) => api.delete<void>(`/api/events/${id}`),
};
