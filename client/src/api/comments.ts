import { api } from "./client";
import type { Comment } from "../types";

export const commentsApi = {
  list: (eventId: string) => api.get<Comment[]>(`/api/events/${eventId}/comments`),
  create: (eventId: string, body: string) =>
    api.post<Comment>(`/api/events/${eventId}/comments`, { body }),
  remove: (id: string) => api.delete<void>(`/api/comments/${id}`),
};
