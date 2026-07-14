import { useState, type CSSProperties } from "react";
import type { Category, TimelineEvent, EventInput, EventType } from "../types";
import { getCategoryColor } from "../lib/timeline";

interface EventFormModalProps {
  initial?: TimelineEvent | null;
  categories: Category[];
  defaultCategoryId?: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
  defaultPosX?: number;
  defaultPosY?: number;
  defaultType?: EventType;
  onSubmit: (input: EventInput) => Promise<void>;
  onCancel: () => void;
}

function toDateInputValue(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

export function EventFormModal({
  initial,
  categories,
  defaultCategoryId,
  defaultStartDate,
  defaultEndDate,
  defaultPosX,
  defaultPosY,
  defaultType,
  onSubmit,
  onCancel,
}: EventFormModalProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [type, setType] = useState<EventType>(initial?.type ?? defaultType ?? "EVENT");
  const [categoryId] = useState(initial?.categoryId ?? defaultCategoryId ?? categories[0]?.id ?? "");
  const [startDate, setStartDate] = useState(
    toDateInputValue(initial?.startDate) || toDateInputValue(defaultStartDate) || toDateInputValue(new Date().toISOString())
  );
  const [endDate, setEndDate] = useState(toDateInputValue(initial?.endDate) || toDateInputValue(defaultEndDate));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    if (type === "EVENT" && endDate && endDate < startDate) {
      setError("End date cannot be before start date");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
        type,
        startDate: type === "TARGET" ? null : new Date(startDate).toISOString(),
        endDate: type === "EVENT" && endDate ? new Date(endDate).toISOString() : null,
        posX: type === "TARGET" ? (defaultPosX ?? new Date("2026-01-01").getTime()) : null,
        posY: type === "TARGET" ? (defaultPosY ?? 100) : null,
        color: null,
        categoryId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form
        className="modal event-form-modal"
        style={{
          "--category-color": getCategoryColor(Math.max(0, categories.findIndex((category) => category.id === categoryId))),
        } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2>{initial ? "Edit event" : "Add event"}</h2>

        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
        </label>

        <label>
          Type
          <select value={type} onChange={(e) => setType(e.target.value as EventType)}>
            <option value="EVENT">Event (date range)</option>
            <option value="MILESTONE">Milestone (single date)</option>
            <option value="TARGET">Target (free position)</option>
          </select>
        </label>

        {type !== "TARGET" && <label>
          Start date
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </label>}

        {type === "EVENT" && (
          <label>
            End date (optional)
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        )}

        <label>
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={5000} />
        </label>

        <label>
          Location
          <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={500} placeholder="Where is this event happening?" />
        </label>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" disabled={submitting}>
            {submitting ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
