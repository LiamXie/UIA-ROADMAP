import { useEffect, useState } from "react";
import { useAuthStore } from "./store/authStore";
import { useEventsStore } from "./store/eventsStore";
import { useCategoriesStore } from "./store/categoriesStore";
import { useConnectionsStore } from "./store/connectionsStore";
import { useSocket } from "./hooks/useSocket";
import { AuthForms } from "./components/AuthForms";
import { Timeline } from "./components/Timeline";
import { EventDetailPanel } from "./components/EventDetailPanel";
import { EventFormModal } from "./components/EventFormModal";
import { CategoryManager } from "./components/CategoryManager";
import type { TimelineEvent, EventInput, EventType } from "./types";
import "./App.css";

type EventFormState =
  | { mode: "create"; defaults?: { categoryId: string; type?: EventType; startDate?: string; endDate?: string; posX?: number; posY?: number } }
  | { mode: "edit"; event: TimelineEvent };

function App() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const init = useAuthStore((s) => s.init);
  const logout = useAuthStore((s) => s.logout);

  const events = useEventsStore((s) => s.events);
  const eventsStatus = useEventsStore((s) => s.status);
  const selectedEventId = useEventsStore((s) => s.selectedEventId);
  const selectEvent = useEventsStore((s) => s.selectEvent);
  const fetchEvents = useEventsStore((s) => s.fetchAll);
  const createEvent = useEventsStore((s) => s.createEvent);
  const updateEvent = useEventsStore((s) => s.updateEvent);
  const deleteEvent = useEventsStore((s) => s.deleteEvent);

  const categories = useCategoriesStore((s) => s.categories);
  const categoriesStatus = useCategoriesStore((s) => s.status);
  const fetchCategories = useCategoriesStore((s) => s.fetchAll);

  const connections = useConnectionsStore((s) => s.connections);
  const connectionsStatus = useConnectionsStore((s) => s.status);
  const fetchConnections = useConnectionsStore((s) => s.fetchAll);
  const createConnection = useConnectionsStore((s) => s.createConnection);
  const deleteConnection = useConnectionsStore((s) => s.deleteConnection);

  const [eventFormState, setEventFormState] = useState<EventFormState | null>(null);
  const [selectedEventPosition, setSelectedEventPosition] = useState<{ x: number; y: number } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TimelineEvent | null>(null);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [pendingConnection, setPendingConnection] = useState<{ fromEventId: string; toEventId: string } | null>(null);
  const [connectionLabel, setConnectionLabel] = useState("");
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (status === "authenticated") {
      fetchEvents();
      fetchCategories();
      fetchConnections();
    }
  }, [status, fetchEvents, fetchCategories, fetchConnections]);

  useEffect(() => {
    if (selectedConnectionId && !connections.some((connection) => connection.id === selectedConnectionId)) {
      setSelectedConnectionId(null);
    }
  }, [connections, selectedConnectionId]);

  useSocket(status === "authenticated");

  if (status === "loading") {
    return <div className="centered">Loading…</div>;
  }

  if (status === "unauthenticated") {
    return <AuthForms />;
  }

  const isAdmin = user?.role === "ADMIN";
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;
  const activeEventFormDefaults =
    eventFormState?.mode === "create"
      ? eventFormState.defaults ?? {
          categoryId: categories[0]?.id ?? "",
          type: "EVENT",
          startDate: new Date().toISOString().slice(0, 10),
          posX: new Date("2026-01-01").getTime(),
          posY: 77,
        }
      : undefined;

  async function handleFormSubmit(input: EventInput) {
    if (eventFormState?.mode === "edit") {
      await updateEvent(eventFormState.event.id, input);
    } else {
      await createEvent(input);
    }
    setEventFormState(null);
  }

  async function handleUpdateEventPosition(id: string, posX: number, posY: number) {
    await updateEvent(id, { posX, posY });
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    await deleteEvent(pendingDelete.id);
    setPendingDelete(null);
  }

  async function handleDeleteConnection(id: string) {
    await deleteConnection(id);
    if (selectedConnectionId === id) {
      setSelectedConnectionId(null);
    }
  }

  async function handleConnectionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingConnection) return;

    setConnectionError(null);
    try {
      await createConnection({
        fromEventId: pendingConnection.fromEventId,
        toEventId: pendingConnection.toEventId,
        label: connectionLabel.trim() || null,
      });
      setPendingConnection(null);
      setConnectionLabel("");
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : "Failed to create connection");
    }
  }

  function handleAddEventAt(defaults: { categoryId: string; type: EventType; startDate?: string; endDate?: string; posX?: number; posY?: number }) {
    if (!isAdmin) return;
    setSelectedConnectionId(null);
    setEventFormState({ mode: "create", defaults });
  }

  function handleOpenCreateEvent() {
    if (!isAdmin) return;
    setSelectedConnectionId(null);
    setEventFormState({
      mode: "create",
      defaults: {
        categoryId: categories[0]?.id ?? "",
        type: "EVENT",
        startDate: new Date().toISOString().slice(0, 10),
        posX: new Date("2026-01-01").getTime(),
        posY: 77,
      },
    });
  }

  function handleSelectEvent(id: string, position: { x: number; y: number }) {
    setSelectedConnectionId(null);
    setSelectedEventPosition(position);
    selectEvent(id);
  }

  function handleSelectConnection(id: string) {
    setSelectedConnectionId(id);
  }

  const showTimeline = eventsStatus === "loaded" && categoriesStatus === "loaded" && connectionsStatus !== "error";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <div>
          <h1>UIA Roadmap 2026-2029</h1>
            <p>Mapping the work in motion</p>
          </div>
        </div>
        <div className="app-header-actions">
          {isAdmin && (
            <button onClick={handleOpenCreateEvent} disabled={categories.length === 0}>
              + Add event
            </button>
          )}
          {isAdmin && <button onClick={() => setCategoryManagerOpen(true)}>Manage categories</button>}
          <span className="user-badge">
            {user?.name} · {user?.role}
          </span>
          <button onClick={() => logout()}>Log out</button>
        </div>
      </header>

      <main className="app-main">
        {(eventsStatus === "loading" || categoriesStatus === "loading") && <div className="centered">Loading timeline…</div>}
        {(eventsStatus === "error" || categoriesStatus === "error") && (
          <div className="centered error">Failed to load timeline data.</div>
        )}
        {showTimeline && (
          <Timeline
            events={events}
            categories={categories}
            connections={connections}
            selectedEventId={selectedEventId}
            selectedConnectionId={selectedConnectionId}
            isAdmin={Boolean(isAdmin)}
            onSelectEvent={handleSelectEvent}
            onSelectConnection={handleSelectConnection}
            onDeleteConnection={handleDeleteConnection}
            onAddEventAt={handleAddEventAt}
            onUpdateEventPosition={handleUpdateEventPosition}
            onRequestConnection={(fromEventId, toEventId) => {
              setPendingConnection({ fromEventId, toEventId });
              setConnectionLabel("");
              setConnectionError(null);
            }}
          />
        )}

        {selectedEvent && (
          <EventDetailPanel
            event={selectedEvent}
            onClose={() => {
              setSelectedEventPosition(null);
              selectEvent(null);
            }}
            onEdit={(event) => setEventFormState({ mode: "edit", event })}
            onDelete={(event) => setPendingDelete(event)}
            position={selectedEventPosition ?? undefined}
          />
        )}
      </main>

      {eventFormState && (
        <EventFormModal
          initial={eventFormState.mode === "edit" ? eventFormState.event : null}
          categories={categories}
          defaultCategoryId={activeEventFormDefaults?.categoryId}
          defaultStartDate={activeEventFormDefaults?.startDate}
          defaultEndDate={activeEventFormDefaults?.endDate}
          defaultPosX={activeEventFormDefaults?.posX}
          defaultPosY={activeEventFormDefaults?.posY}
          defaultType={activeEventFormDefaults?.type}
          onSubmit={handleFormSubmit}
          onCancel={() => setEventFormState(null)}
        />
      )}

      {pendingDelete && (
        <div className="modal-backdrop" onClick={() => setPendingDelete(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Delete "{pendingDelete.title}"?</h2>
            <p>This will permanently remove the event and its comments.</p>
            <div className="modal-actions">
              <button onClick={() => setPendingDelete(null)}>Cancel</button>
              <button className="danger" onClick={handleConfirmDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingConnection && (
        <div className="modal-backdrop" onClick={() => setPendingConnection(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleConnectionSubmit}>
            <h2>Add connection label</h2>
            <p className="connection-summary">
              {events.find((event) => event.id === pendingConnection.fromEventId)?.title} →{" "}
              {events.find((event) => event.id === pendingConnection.toEventId)?.title}
            </p>
            <label>
              Optional label
              <input
                value={connectionLabel}
                onChange={(e) => setConnectionLabel(e.target.value)}
                placeholder="e.g. influenced"
                maxLength={120}
              />
            </label>
            {connectionError && <p className="form-error">{connectionError}</p>}
            <div className="modal-actions">
              <button type="button" onClick={() => setPendingConnection(null)}>
                Cancel
              </button>
              <button type="submit">Create connection</button>
            </div>
          </form>
        </div>
      )}

      {categoryManagerOpen && <CategoryManager onClose={() => setCategoryManagerOpen(false)} />}
    </div>
  );
}

export default App;
