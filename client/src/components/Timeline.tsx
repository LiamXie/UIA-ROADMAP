import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { scaleTime } from "d3-scale";
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomBehavior } from "d3-zoom";
import { select } from "d3-selection";
import "d3-transition";
import type { Category, Connection, TimelineEvent, EventType } from "../types";
import {
  buildCircuitPath,
  computeGridLayout,
  getAxisTicks,
  getDomainForEvents,
  getEventGeometry,
  getCategoryColor,
  GRID_ROW_COUNT,
  type Point,
} from "../lib/timeline";
import { useElementSize } from "../hooks/useElementSize";
import { TimeAxis } from "./TimeAxis";
import { EventNode } from "./EventNode";
import { ConnectionWire } from "./ConnectionWire";

interface TimelineProps {
  events: TimelineEvent[];
  categories: Category[];
  connections: Connection[];
  selectedEventId: string | null;
  selectedConnectionId: string | null;
  isAdmin: boolean;
  onSelectEvent: (id: string, position: Point) => void;
  onSelectConnection: (id: string) => void;
  onDeleteConnection: (id: string) => Promise<void>;
  onAddEventAt: (defaults: {
    categoryId: string;
    type: EventType;
    startDate?: string;
    endDate?: string;
    posX?: number;
    posY?: number;
  }) => void;
  onUpdateEventPosition: (id: string, posX: number, posY: number) => Promise<void>;
  onRequestConnection: (fromEventId: string, toEventId: string) => void;
}

const AXIS_Y = 30;
const ROW_HEIGHT = 38;
const BAND_GAP = 0;
const GRID_TOP = AXIS_Y + 28;
const LABEL_COLUMN_WIDTH = 180;
const LEFT_MARGIN = LABEL_COLUMN_WIDTH + 24;
const RIGHT_MARGIN = 36;

interface ConnectionDraft {
  fromEventId: string;
  pointer: Point;
  hoveredEventId: string | null;
}

interface GridPointDraft {
  categoryId: string;
  row: number;
  tick: Date;
  startX: number;
  startY: number;
  dragging: boolean;
}

function toSvgPoint(svg: SVGSVGElement | null, clientX: number, clientY: number): Point {
  if (!svg) return { x: clientX, y: clientY };
  const rect = svg.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

function toDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function Timeline({
  events,
  categories,
  connections,
  selectedEventId,
  selectedConnectionId,
  isAdmin,
  onSelectEvent,
  onSelectConnection,
  onDeleteConnection,
  onAddEventAt,
  onUpdateEventPosition,
  onRequestConnection,
}: TimelineProps) {
  const { ref: containerRef, size } = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [transform, setTransform] = useState(zoomIdentity);
  const [connectionDraft, setConnectionDraft] = useState<ConnectionDraft | null>(null);
  const connectionDraftRef = useRef<ConnectionDraft | null>(null);
  const isDragging = connectionDraft !== null;
  const [gridPointDraft, setGridPointDraft] = useState<GridPointDraft | null>(null);
  const gridPointDraftRef = useRef<GridPointDraft | null>(null);
  const [targetDrag, setTargetDrag] = useState<{ id: string; point: Point } | null>(null);
  const targetDragRef = useRef<{ id: string; point: Point } | null>(null);

  const width = size.width || 960;
  const contentWidth = Math.max(width, 960);

  const baseDomain = useMemo(() => getDomainForEvents(events), [events]);
  const baseScale = useMemo(
    () => scaleTime().domain(baseDomain).range([LEFT_MARGIN, Math.max(contentWidth - RIGHT_MARGIN, LEFT_MARGIN + 120)]),
    [baseDomain, contentWidth]
  );
  const xScale = useMemo(() => transform.rescaleX(baseScale), [transform, baseScale]);

  const layout = useMemo(
    () => computeGridLayout(events, categories, ROW_HEIGHT, BAND_GAP),
    [events, categories]
  );

  const adjustedPositions = useMemo(() => {
    const positions = new Map<string, { categoryId: string; bandTop: number; lane: number }>();
    for (const [eventId, position] of layout.positions.entries()) {
      positions.set(eventId, { ...position, bandTop: position.bandTop + GRID_TOP });
    }
    return positions;
  }, [layout.positions]);

  const eventGeometries = useMemo(() => {
    const geometries = new Map<string, ReturnType<typeof getEventGeometry>>();
    for (const event of events) {
      const targetBand = event.type === "TARGET"
        ? layout.bands.find((band) => band.category.id === event.categoryId)
        : undefined;
      const position = adjustedPositions.get(event.id) ?? (targetBand
        ? { categoryId: event.categoryId, bandTop: GRID_TOP + targetBand.top, lane: 0 }
        : event.type === "TARGET"
        ? { categoryId: event.categoryId, bandTop: GRID_TOP, lane: 0 }
        : undefined);
      if (!position) continue;
      geometries.set(event.id, getEventGeometry(event, position, xScale, ROW_HEIGHT));
    }
    return geometries;
  }, [adjustedPositions, events, layout.bands, xScale]);

  function startTargetDrag(id: string, event: ReactPointerEvent<SVGGElement>) {
    if (!isAdmin) return;
    event.preventDefault();
    event.stopPropagation();
    const point = toSvgPoint(svgRef.current, event.clientX, event.clientY);
    const next = { id, point };
    targetDragRef.current = next;
    setTargetDrag(next);
  }

  const ticks = useMemo(() => getAxisTicks(xScale, contentWidth), [xScale, contentWidth]);

  const svgHeight = Math.max(280, GRID_TOP + layout.totalHeight + 56);
  const gridBottom = GRID_TOP + layout.totalHeight;

  useEffect(() => {
    if (!targetDrag) return;
    const handleMove = (event: PointerEvent) => {
      const point = toSvgPoint(svgRef.current, event.clientX, event.clientY);
      const next = { ...targetDragRef.current!, point };
      targetDragRef.current = next;
      setTargetDrag(next);
    };
    const handleUp = async () => {
      const draft = targetDragRef.current;
      targetDragRef.current = null;
      setTargetDrag(null);
      if (!draft) return;
      const boundedY = Math.max(20, Math.min(svgHeight - 20, draft.point.y));
      await onUpdateEventPosition(draft.id, xScale.invert(draft.point.x).getTime(), boundedY);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [onUpdateEventPosition, targetDrag, svgHeight, xScale]);

  useEffect(() => {
    if (!svgRef.current) return;
    const svgSel = select(svgRef.current);

    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 8000])
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        setTransform(event.transform);
      });

    zoomBehaviorRef.current = behavior;
    svgSel.call(behavior);

    return () => {
      svgSel.on(".zoom", null);
    };
  }, []);

  useEffect(() => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svgSel = select(svgRef.current);
    if (isDragging) {
      svgSel.on(".zoom", null);
    } else {
      svgSel.call(zoomBehaviorRef.current);
    }
  }, [isDragging]);

  useEffect(() => {
    if (!isDragging) return;
    let completed = false;

    function handleMove(event: { clientX: number; clientY: number }) {
      setConnectionDraft((state) => {
        if (!state) return state;
        const next = { ...state, pointer: toSvgPoint(svgRef.current, event.clientX, event.clientY) };
        connectionDraftRef.current = next;
        return next;
      });
    }

    function handleUp(event: { clientX: number; clientY: number }) {
      if (completed) return;
      completed = true;

      const targetElement = document.elementFromPoint(event.clientX, event.clientY);
      const targetNode = targetElement?.closest("[data-event-id]") as HTMLElement | null;
      const targetId = targetNode?.dataset.eventId ?? null;

      const state = connectionDraftRef.current;
      const resolvedTargetId = targetId ?? state?.hoveredEventId ?? null;
      const shouldRequest = Boolean(state && resolvedTargetId && resolvedTargetId !== state.fromEventId);
      const requestFromId = state?.fromEventId ?? "";
      const requestToId = resolvedTargetId ?? "";

      connectionDraftRef.current = null;
      setConnectionDraft(null);

      if (shouldRequest) {
        onRequestConnection(requestFromId, requestToId);
      }
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [isDragging, onRequestConnection]);

  useEffect(() => {
    if (!gridPointDraft) return;
    let completed = false;

    function handleMove(event: { clientX: number; clientY: number }) {
      const draft = gridPointDraftRef.current;
      if (!draft || completed) return;
      const point = toSvgPoint(svgRef.current, event.clientX, event.clientY);
      const moved = Math.hypot(point.x - draft.startX, point.y - draft.startY) >= 6;
      if (moved !== draft.dragging) {
        const next = { ...draft, dragging: moved };
        gridPointDraftRef.current = next;
        setGridPointDraft(next);
      }
    }

    function handleUp(event: { clientX: number; clientY: number }) {
      if (completed) return;
      completed = true;
      const draft = gridPointDraftRef.current;
      const point = toSvgPoint(svgRef.current, event.clientX, event.clientY);
      gridPointDraftRef.current = null;
      setGridPointDraft(null);
      if (!draft) return;

      if (!draft.dragging) {
        const band = layout.bands.find((candidate) => candidate.category.id === draft.categoryId);
        onAddEventAt({
          categoryId: draft.categoryId,
          type: "MILESTONE",
          startDate: toDateInputValue(draft.tick),
          posX: draft.tick.getTime(),
          posY: band ? GRID_TOP + band.top + draft.row * ROW_HEIGHT + ROW_HEIGHT / 2 : draft.startY,
        });
        return;
      }

      const band = layout.bands.find((candidate) => candidate.category.id === draft.categoryId);
      if (!band) return;
      const bandTop = GRID_TOP + band.top;
      const row = Math.round((point.y - (bandTop + ROW_HEIGHT / 2)) / ROW_HEIGHT);
      if (row !== draft.row || row < 0 || row >= GRID_ROW_COUNT) return;
      const targetTick = ticks.reduce((closest, tick) =>
        Math.abs(xScale(tick) - point.x) < Math.abs(xScale(closest) - point.x) ? tick : closest
      , ticks[0]);
      if (!targetTick || targetTick.getTime() === draft.tick.getTime()) return;

      const start = Math.min(draft.tick.getTime(), targetTick.getTime());
      const end = Math.max(draft.tick.getTime(), targetTick.getTime());
      onAddEventAt({
        categoryId: draft.categoryId,
        type: "EVENT",
        startDate: toDateInputValue(new Date(start)),
        endDate: toDateInputValue(new Date(end)),
        posX: draft.tick.getTime(),
        posY: bandTop + draft.row * ROW_HEIGHT + ROW_HEIGHT / 2,
      });
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [gridPointDraft, layout.bands, onAddEventAt, ticks, xScale]);

  function startConnection(eventId: string) {
    const geometry = eventGeometries.get(eventId);
    if (!geometry) return;
    const draft: ConnectionDraft = {
      fromEventId: eventId,
      pointer: { x: geometry.centerX, y: geometry.centerY },
      hoveredEventId: null,
    };
    connectionDraftRef.current = draft;
    setConnectionDraft(draft);
  }

  function selectEventAtPosition(eventId: string) {
    const geometry = eventGeometries.get(eventId);
    const svg = svgRef.current;
    const container = containerRef.current;
    if (!geometry || !svg || !container) {
      onSelectEvent(eventId, { x: 24, y: 24 });
      return;
    }
    const svgRect = svg.getBoundingClientRect();
    const canvas = container.closest(".app-main") as HTMLElement | null;
    const canvasRect = canvas?.getBoundingClientRect() ?? container.getBoundingClientRect();
    const eventX = svgRect.left - canvasRect.left + geometry.centerX;
    const eventY = svgRect.top - canvasRect.top + geometry.centerY;
    const panelWidth = 360;
    const gap = 28;
    const panelX = eventX < canvasRect.width - panelWidth - gap
      ? eventX + gap
      : eventX - panelWidth - gap;
    onSelectEvent(eventId, {
      x: panelX,
      y: Math.max(16, eventY - 56),
    });
  }

  function hoverConnectionTarget(eventId: string | null) {
    setConnectionDraft((state) => {
      if (!state) return state;
      const next = { ...state, hoveredEventId: eventId };
      connectionDraftRef.current = next;
      return next;
    });
  }

  function startGridPoint(categoryId: string, row: number, tick: Date, event: React.PointerEvent<SVGElement>) {
    if (!isAdmin || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const point = toSvgPoint(svgRef.current, event.clientX, event.clientY);
    const draft = { categoryId, row, tick, startX: point.x, startY: point.y, dragging: false };
    gridPointDraftRef.current = draft;
    setGridPointDraft(draft);
  }

  const connectionMode = isDragging;

  return (
    <div className="timeline-container" ref={containerRef} style={{ width: "100%" }}>
      <svg ref={svgRef} className="timeline-board" width="100%" height={svgHeight} style={{ display: "block", touchAction: "none" }}>
        <defs>
          <filter id="wire-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x={0} y={0} width={contentWidth} height={svgHeight} fill="transparent" />

        <TimeAxis xScale={xScale} width={contentWidth} xStart={LEFT_MARGIN} xEnd={contentWidth - RIGHT_MARGIN} y={AXIS_Y} />

        {layout.bands.map((band, index) => {
          const bandTop = GRID_TOP + band.top;
          return (
            <g key={band.category.id}>
              <rect
                x={0}
                y={bandTop}
                width={contentWidth}
                height={band.height}
                className={index % 2 === 0 ? "category-band-even" : "category-band-odd"}
              />
            </g>
          );
        })}

              {ticks.map((tick) => {
                const x = xScale(tick);
                return (
                  <line
                    key={tick.getTime()}
                    x1={x}
                    y1={AXIS_Y + 12}
                    x2={x}
                    y2={gridBottom + 12}
                    className="timeline-grid-line"
                  />
                );
              })}

              {isAdmin && layout.bands.flatMap((band) =>
                Array.from({ length: GRID_ROW_COUNT }, (_, row) =>
                  ticks.map((tick) => {
                    const x = xScale(tick);
                    const y = GRID_TOP + band.top + row * ROW_HEIGHT + ROW_HEIGHT / 2;
                    return (
                      <rect
                        key={`${band.category.id}-${row}-${tick.getTime()}`}
                        x={x - 2}
                        y={y - 3}
                        width={4}
                        height={4}
                        rx={2}
                        className="grid-dot"
                        style={{ "--category-color": getCategoryColor(layout.bands.indexOf(band)) } as React.CSSProperties}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(event) => startGridPoint(band.category.id, row, tick, event)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onAddEventAt({ categoryId: band.category.id, type: "MILESTONE", startDate: tick.toISOString() });
                          }
                        }}
                      />
                    );
                  })
                )
              )}

        {connections.map((connection) => {
          const fromGeometry = eventGeometries.get(connection.fromEventId);
          const toGeometry = eventGeometries.get(connection.toEventId);
          if (!fromGeometry || !toGeometry) return null;

          const fromEvent = events.find((event) => event.id === connection.fromEventId);
          const fromCategoryIndex = categories.findIndex((category) => category.id === fromEvent?.categoryId);
          const connectionColor = fromEvent?.color || getCategoryColor(fromCategoryIndex < 0 ? 0 : fromCategoryIndex);

          const selected = connection.id === selectedConnectionId;
          return (
            <ConnectionWire
              key={connection.id}
              connection={connection}
              from={{ x: fromGeometry.centerX, y: fromGeometry.centerY }}
              to={{ x: toGeometry.centerX, y: toGeometry.centerY }}
              selected={selected}
              onSelect={onSelectConnection}
              onDelete={onDeleteConnection}
              color={connectionColor}
            />
          );
        })}

        {connectionDraft && (() => {
          const origin = eventGeometries.get(connectionDraft.fromEventId);
          if (!origin) return null;
          return (
            <path
              d={buildCircuitPath({ x: origin.centerX, y: origin.centerY }, connectionDraft.pointer)}
              className="connection-wire-preview"
              filter="url(#wire-glow)"
            />
          );
        })()}

        {layout.bands.flatMap((band) =>
          band.laidOut.map(({ event }) => {
            const geometry = eventGeometries.get(event.id);
            if (!geometry) return null;
            return (
              <EventNode
                key={event.id}
                event={event}
                geometry={geometry}
                isSelected={event.id === selectedEventId}
                onSelect={selectEventAtPosition}
                connectionMode={connectionMode && isAdmin}
                onConnectionStart={isAdmin ? startConnection : undefined}
                onConnectionHover={isAdmin ? hoverConnectionTarget : undefined}
                categoryColor={getCategoryColor(categories.findIndex((category) => category.id === event.categoryId))}
                zoomScale={transform.k}
                onTargetDragStart={startTargetDrag}
              />
            );
          })
        )}

        {events.filter((event) => event.type === "TARGET").map((event) => {
          const geometry = eventGeometries.get(event.id);
          if (!geometry) return null;
          return (
            <EventNode
              key={event.id}
              event={event}
              geometry={geometry}
              isSelected={event.id === selectedEventId}
              onSelect={selectEventAtPosition}
              categoryColor={getCategoryColor(categories.findIndex((category) => category.id === event.categoryId))}
              onTargetDragStart={startTargetDrag}
            />
          );
        })}

        {/* Keep category titles readable when timeline elements move into the label column. */}
        {layout.bands.map((band, index) => {
          const bandTop = GRID_TOP + band.top;
          const bandCenterY = bandTop + band.height / 2;
          return (
            <g key={`title-${band.category.id}`} className="category-title-overlay">
              <rect
                x={0}
                y={bandTop}
                width={LEFT_MARGIN}
                height={band.height}
                className="category-title-backdrop"
                style={{ fill: getCategoryColor(index) }}
              />
              <text
                x={54}
                y={bandCenterY + 5}
                className="category-label"
                style={{ fill: getCategoryColor(index) }}
              >
                {band.category.name}
              </text>
            </g>
          );
        })}

      </svg>
    </div>
  );
}

