import type { PointerEvent } from "react";
import type { TimelineEvent } from "../types";
import type { EventGeometry } from "../lib/timeline";

interface EventNodeProps {
  event: TimelineEvent;
  geometry: EventGeometry;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onConnectionStart?: (id: string) => void;
  onConnectionHover?: (id: string | null) => void;
  onTargetDragStart?: (id: string, event: PointerEvent<SVGGElement>) => void;
  connectionMode?: boolean;
  categoryColor?: string;
  zoomScale?: number;
}

const DEFAULT_MILESTONE_COLOR = "#d97706";
const DEFAULT_EVENT_COLOR = "#2563eb";

function getTitleInitials(title: string): string {
  return title
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase() || "?";
}

export function EventNode({
  event,
  geometry,
  isSelected,
  onSelect,
  onConnectionStart,
  onConnectionHover,
  onTargetDragStart,
  connectionMode,
  categoryColor,
  zoomScale = 1,
}: EventNodeProps) {
  const { x, y, width, height } = geometry;
  const color = event.color || categoryColor || (event.type === "MILESTONE" ? DEFAULT_MILESTONE_COLOR : DEFAULT_EVENT_COLOR);
  const strokeWidth = isSelected ? 3 : 1;

  if (event.type === "TARGET") {
    const title = event.title.trim() || "Untitled target";
    const boxWidth = Math.min(220, Math.max(92, title.length * 7 + 34));
    const boxHeight = 34;
    const boxX = x - boxWidth / 2;
    const boxY = y - boxHeight / 2;
    return (
      <g
        data-event-id={event.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(event.id)}
        onPointerDown={(e) => onTargetDragStart?.(event.id, e)}
        onKeyDown={(e) => e.key === "Enter" && onSelect(event.id)}
        style={{ cursor: "grab" }}
      >
        <title>{`${title}${event.description ? `: ${event.description}` : ""}`}</title>
        <rect
          x={boxX}
          y={boxY}
          width={boxWidth}
          height={boxHeight}
          fill="#fffdf8"
          stroke={color}
          strokeWidth={isSelected ? 2 : 1}
        />
        <rect x={boxX} y={boxY} width={0} height={boxHeight} fill={color} />
        {/* <text x={boxX + 14} y={y - 3} fontSize={9} fontWeight={300} letterSpacing="0.12em" fill={color}>
          TARGET
        </text> */}
        <text x={boxX + 14} y={y+5} fontSize={11} fontWeight={500} fill="#1f2937">
          {title.length > 26 ? `${title.slice(0, 23).trimEnd()}…` : title}
        </text>
      </g>
    );
  }

  if (event.type === "MILESTONE") {
    const zoomLevel = zoomScale < 1.5 ? "small" : zoomScale < 4 ? "medium" : "large";
    const title = event.title.trim() || "Untitled milestone";
    const initial = getTitleInitials(title);
    const description = event.description?.trim() || "No details";
    const titleWidth = Math.min(170, Math.max(52, title.length * 7 + 24));
    const detailWidth = Math.min(260, Math.max(titleWidth, Math.max(120, description.length * 3.8 + 36)));
    const tagWidth = zoomLevel === "small" ? 28 : zoomLevel === "medium" ? titleWidth : detailWidth;
    const tagHeight = zoomLevel === "large" ? 38 : zoomLevel === "medium" ? 28 : 24;
    const tagX = x - tagWidth / 2;
    const tagY = y - tagHeight / 2;
    const tagPath = `M 9 0 H ${tagWidth - 8} Q ${tagWidth} 0 ${tagWidth} 8 V ${tagHeight - 8} Q ${tagWidth} ${tagHeight} ${tagWidth - 8} ${tagHeight} H 9 L 0 ${tagHeight / 2} Z`;
    const detailLines = description.length > 70
      ? [`${description.slice(0, 67).trimEnd()}…`]
      : [description];

    return (
      <g
        data-event-id={event.id}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!connectionMode) onSelect(event.id);
        }}
        onPointerDown={(e) => {
          if (!onConnectionStart) return;
          e.preventDefault();
          e.stopPropagation();
          onConnectionStart(event.id);
        }}
        onMouseDown={(e) => {
          if (!onConnectionStart) return;
          e.preventDefault();
          e.stopPropagation();
          onConnectionStart(event.id);
        }}
        onPointerEnter={() => {
          if (connectionMode && onConnectionHover) onConnectionHover(event.id);
        }}
        onPointerLeave={() => {
          if (connectionMode && onConnectionHover) onConnectionHover(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && onSelect(event.id)}
        style={{ cursor: "pointer" }}
      >
        <title>{`${title}${event.description ? `: ${event.description}` : ""}`}</title>
        <path
          d={tagPath}
          transform={`translate(${tagX}, ${tagY})`}
          fill={color}
          stroke={isSelected ? "#111" : "#fff"}
          strokeWidth={strokeWidth}
        />
        {zoomLevel === "small" && (
          <text className="event-tag-label" x={x} y={y + 5} textAnchor="middle" fontSize={13} fontWeight={300} fill="#fff">
            {initial}
          </text>
        )}
        {zoomLevel === "medium" && (
          <text className="event-tag-label" x={x + 4} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={300} fill="#fff">
            {title.length > 23 ? `${title.slice(0, 20).trimEnd()}…` : title}
          </text>
        )}
        {zoomLevel === "large" && (
          <g className="event-tag-label" transform={`translate(${tagX + 14}, ${tagY + 14})`} fill="#fff">
            <text fontSize={11} fontWeight={300}>
              {title.length > 31 ? `${title.slice(0, 28).trimEnd()}…` : title}
            </text>
            <text y={14} fontSize={9} opacity={0.9}>
              {detailLines[0].length > 49 ? `${detailLines[0].slice(0, 46).trimEnd()}…` : detailLines[0]}
            </text>
          </g>
        )}
      </g>
    );
  }

  const zoomLevel = zoomScale < 1.5 ? "small" : zoomScale < 4 ? "medium" : "large";
  const title = event.title.trim() || "Untitled event";
  const initials = getTitleInitials(title);
  const description = event.description?.trim() || "No details";
  const titleWidth = Math.min(190, Math.max(64, title.length * 7 + 20));
  const detailWidth = Math.min(280, Math.max(titleWidth, Math.max(150, description.length * 3.8 + 32)));
  const barWidth = zoomLevel === "small" ? Math.max(width, 34) : zoomLevel === "medium" ? Math.max(width, titleWidth) : Math.max(width, detailWidth);
  const barHeight = zoomLevel === "large" ? Math.max(height, 38) : zoomLevel === "medium" ? Math.max(height, 28) : height;
  const clipId = `clip-${event.id}`;

  return (
    <g
      data-event-id={event.id}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (!connectionMode) onSelect(event.id);
      }}
      onPointerDown={(e) => {
        if (!onConnectionStart) return;
        e.preventDefault();
        e.stopPropagation();
        onConnectionStart(event.id);
      }}
      onMouseDown={(e) => {
        if (!onConnectionStart) return;
        e.preventDefault();
        e.stopPropagation();
        onConnectionStart(event.id);
      }}
      onPointerEnter={() => {
        if (connectionMode && onConnectionHover) onConnectionHover(event.id);
      }}
      onPointerLeave={() => {
        if (connectionMode && onConnectionHover) onConnectionHover(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && onSelect(event.id)}
      style={{ cursor: "pointer" }}
    >
      <title>{`${title}${event.description ? `: ${event.description}` : ""}`}</title>
      <clipPath id={clipId}>
        <rect x={x} y={y - barHeight / 2} width={barWidth} height={barHeight} />
      </clipPath>
      <rect
        x={x}
        y={y - barHeight / 2}
        width={barWidth}
        height={barHeight}
        rx={4}
        fill={color}
        stroke={isSelected ? "#111" : "none"}
        strokeWidth={strokeWidth}
        opacity={0.9}
      />
      {zoomLevel === "small" && (
        <text className="event-tag-label" x={x + barWidth / 2} y={y + 5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">
          {initials}
        </text>
      )}
      {zoomLevel === "medium" && (
        <text className="event-tag-label" x={x + 6} y={y + 4} fontSize={11} fill="#fff" clipPath={`url(#${clipId})`}>
          {title.length > 28 ? `${title.slice(0, 25).trimEnd()}…` : title}
        </text>
      )}
      {zoomLevel === "large" && (
        <g className="event-tag-label" transform={`translate(${x + 8}, ${y - 11})`} fill="#fff" pointerEvents="none">
          <text fontSize={11} fontWeight={700}>
            {title.length > 35 ? `${title.slice(0, 32).trimEnd()}…` : title}
          </text>
          <text y={14} fontSize={9} opacity={0.9}>
            {description.length > 54 ? `${description.slice(0, 51).trimEnd()}…` : description}
          </text>
        </g>
      )}
    </g>
  );
}
