import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL } from "../api/client";
import { useEventsStore } from "../store/eventsStore";
import { useCommentsStore } from "../store/commentsStore";
import { useCategoriesStore } from "../store/categoriesStore";
import { useConnectionsStore } from "../store/connectionsStore";
import type { TimelineEvent, Comment, Category, Connection } from "../types";

let socket: Socket | null = null;

/** Connects to the realtime server once authenticated and wires broadcasts into the stores. */
export function useSocket(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    socket = io(API_URL, { withCredentials: true });

    const events = useEventsStore.getState();
    const comments = useCommentsStore.getState();
    const categories = useCategoriesStore.getState();
    const connections = useConnectionsStore.getState();

    const onEventCreated = (event: TimelineEvent) => events.applyCreated(event);
    const onEventUpdated = (event: TimelineEvent) => events.applyUpdated(event);
    const onEventDeleted = ({ id }: { id: string }) => events.applyDeleted(id);
    const onCommentCreated = (comment: Comment) => {
      comments.applyCreated(comment);
      events.bumpCommentCount(comment.eventId, 1);
    };
    const onCommentDeleted = ({ id, eventId }: { id: string; eventId: string }) => {
      comments.applyDeleted(id, eventId);
      events.bumpCommentCount(eventId, -1);
    };
    const onCategoryCreated = (category: Category) => categories.applyCreated(category);
    const onCategoryUpdated = (category: Category) => categories.applyUpdated(category);
    const onCategoryDeleted = ({ id }: { id: string }) => categories.applyDeleted(id);
    const onConnectionCreated = (connection: Connection) => connections.applyCreated(connection);
    const onConnectionDeleted = ({ id }: { id: string }) => connections.applyDeleted(id);

    socket.on("event:created", onEventCreated);
    socket.on("event:updated", onEventUpdated);
    socket.on("event:deleted", onEventDeleted);
    socket.on("comment:created", onCommentCreated);
    socket.on("comment:deleted", onCommentDeleted);
    socket.on("category:created", onCategoryCreated);
    socket.on("category:updated", onCategoryUpdated);
    socket.on("category:deleted", onCategoryDeleted);
    socket.on("connection:created", onConnectionCreated);
    socket.on("connection:deleted", onConnectionDeleted);

    return () => {
      socket?.disconnect();
      socket = null;
    };
  }, [enabled]);
}
