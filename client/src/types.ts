export type Role = "ADMIN" | "VIEWER";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type EventType = "EVENT" | "MILESTONE" | "TARGET";

export interface Category {
  id: string;
  name: string;
  order: number;
  createdAt: string;
}

export interface TimelineEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  type: EventType;
  startDate: string | null; // ISO date string, absent for targets
  endDate: string | null;
  posX: number | null;
  posY: number | null;
  color: string | null;
  categoryId: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  _count: { comments: number };
}

export interface Connection {
  id: string;
  fromEventId: string;
  toEventId: string;
  label: string | null;
  createdById: string;
  createdAt: string;
}

export interface CommentAuthor {
  id: string;
  name: string;
  role: Role;
}

export interface Comment {
  id: string;
  body: string;
  eventId: string;
  authorId: string;
  createdAt: string;
  author: CommentAuthor;
}

export interface EventInput {
  title: string;
  description?: string | null;
  location?: string | null;
  type: EventType;
  startDate: string | null;
  endDate?: string | null;
  posX?: number | null;
  posY?: number | null;
  color?: string | null;
  categoryId: string;
}

export interface CategoryInput {
  name: string;
  order?: number;
}

export interface ConnectionInput {
  fromEventId: string;
  toEventId: string;
  label?: string | null;
}
