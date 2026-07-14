import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { TimelineEvent } from "../types";
import { useCommentsStore } from "../store/commentsStore";
import { useAuthStore } from "../store/authStore";

const EMPTY_COMMENTS: never[] = [];

interface EventDetailPanelProps {
  event: TimelineEvent;
  onClose: () => void;
  onEdit: (event: TimelineEvent) => void;
  onDelete: (event: TimelineEvent) => void;
  position?: { x: number; y: number };
}

export function EventDetailPanel({ event, onClose, onEdit, onDelete, position }: EventDetailPanelProps) {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const comments = useCommentsStore((s) => s.byEventId[event.id] ?? EMPTY_COMMENTS);
  const loadingEventId = useCommentsStore((s) => s.loadingEventId);
  const fetchForEvent = useCommentsStore((s) => s.fetchForEvent);
  const addComment = useCommentsStore((s) => s.addComment);
  const removeComment = useCommentsStore((s) => s.removeComment);

  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function handleOutsidePointerDown(pointerEvent: PointerEvent) {
      if (panelRef.current && !panelRef.current.contains(pointerEvent.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [onClose]);

  useEffect(() => {
    fetchForEvent(event.id);
  }, [event.id, fetchForEvent]);

  async function handleSubmitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSubmitting(true);
    try {
      await addComment(event.id, draft.trim());
      setDraft("");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteComment(id: string) {
    await removeComment(id, event.id);
  }

  const dateLabel = event.type === "TARGET"
    ? "Free-position target"
    : !event.startDate
    ? "No date"
    : event.endDate
    ? `${new Date(event.startDate).toLocaleDateString()} – ${new Date(event.endDate).toLocaleDateString()}`
    : new Date(event.startDate).toLocaleDateString();

  return (
    <aside
      ref={panelRef}
      className="detail-panel"
      style={
        position
          ? ({ "--panel-x": `${position.x}px`, "--panel-y": `${position.y}px` } as CSSProperties)
          : undefined
      }
    >
      <div className="detail-panel-header">
        <div>
          <span className="detail-panel-type">{event.type}</span>
          <h2>{event.title}</h2>
          <p className="detail-panel-date">{dateLabel}</p>
        </div>
        <button aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>

      {event.description && <p className="detail-panel-description">{event.description}</p>}
      {event.location && <p className="detail-panel-location">Location: {event.location}</p>}

      {isAdmin && (
        <div className="detail-panel-admin-actions">
          <button onClick={() => onEdit(event)}>Edit</button>
          <button className="danger" onClick={() => onDelete(event)}>
            Delete
          </button>
        </div>
      )}

      <section className="comments-section">
        <h3>Comments ({comments.length})</h3>
        {loadingEventId === event.id && comments.length === 0 && <p>Loading comments…</p>}
        <ul className="comments-list">
          {comments.map((comment) => {
            const canDelete = isAdmin || comment.authorId === user?.id;
            return (
              <li key={comment.id}>
                <div className="comment-meta">
                  <strong>{comment.author.name}</strong>
                  <span>{new Date(comment.createdAt).toLocaleString()}</span>
                </div>
                <p>{comment.body}</p>
                {canDelete && (
                  <button className="link-button" onClick={() => handleDeleteComment(comment.id)}>
                    Delete
                  </button>
                )}
              </li>
            );
          })}
          {comments.length === 0 && loadingEventId !== event.id && <li className="empty">No comments yet.</li>}
        </ul>

        <form onSubmit={handleSubmitComment} className="comment-form">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a comment…"
            rows={3}
            maxLength={2000}
          />
          <button type="submit" disabled={submitting || !draft.trim()}>
            {submitting ? "Posting…" : "Post comment"}
          </button>
        </form>
      </section>
    </aside>
  );
}
