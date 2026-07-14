import { timeFormat } from "d3-time-format";
import { timeMonth } from "d3-time";
import type { ScaleTime } from "d3-scale";
import type { TimelineEvent, Category } from "../types";

const MS_DAY = 86_400_000;

export const CATEGORY_COLORS = ["#4357d6", "#e06b8a", "#d99a2b", "#55a88b"];

export function getCategoryColor(index: number): string {
  return CATEGORY_COLORS[((index % CATEGORY_COLORS.length) + CATEGORY_COLORS.length) % CATEGORY_COLORS.length];
}

/** Chooses a date/time format appropriate for the current zoomed-in time span. */
export function getTickFormatter(spanMs: number): (d: Date) => string {
  const spanDays = spanMs / MS_DAY;
  if (spanDays > 365 * 3) return timeFormat("%Y");
  if (spanDays > 60) return timeFormat("%b %Y");
  if (spanDays > 2) return timeFormat("%b %d");
  if (spanDays > 1 / 24) return timeFormat("%b %d %H:%M");
  return timeFormat("%H:%M:%S");
}

/**
 * Shared tick calculation so the axis, vertical grid lines, and clickable
 * add-dots all line up at the same time positions.
 */
export function getAxisTicks(xScale: ScaleTime<number, number>, width: number): Date[] {
  const tickCount = Math.max(2, Math.floor(width / 110));
  const [start, end] = xScale.domain();
  const spanDays = (end.getTime() - start.getTime()) / MS_DAY;

  // Keep monthly structure visible while the timeline is still within a
  // manageable range. The axis decides whether to use compact month labels.
  if (spanDays <= 365 * 6) {
    return xScale.ticks(timeMonth);
  }
  return xScale.ticks(tickCount);
}

export interface LaidOutEvent {
  event: TimelineEvent;
  lane: number;
}

/**
 * Greedy interval-graph lane assignment so overlapping events are stacked
 * into separate rows instead of drawn on top of each other. Milestones are
 * treated as short intervals (padding) purely for overlap detection.
 */
export function assignLanes(events: TimelineEvent[], milestonePaddingMs = MS_DAY * 3): LaidOutEvent[] {
  const sorted = [...events].sort(
    (a, b) => (a.startDate ? new Date(a.startDate).getTime() : Infinity) - (b.startDate ? new Date(b.startDate).getTime() : Infinity)
  );

  const laneEndTimes: number[] = [];
  const result: LaidOutEvent[] = [];

  for (const event of sorted) {
    if (event.type === "TARGET") continue;
    const start = event.startDate ? new Date(event.startDate).getTime() : Infinity;
    const end = event.endDate
      ? new Date(event.endDate).getTime()
      : start + milestonePaddingMs;

    let lane = laneEndTimes.findIndex((endTime) => endTime <= start);
    if (lane === -1) {
      lane = laneEndTimes.length;
      laneEndTimes.push(end);
    } else {
      laneEndTimes[lane] = end;
    }

    result.push({ event, lane });
  }

  return result;
}

export function getDomainForEvents(events: TimelineEvent[]): [Date, Date] {
  if (events.length === 0) {
    return [new Date(2026, 0, 1), new Date(2029, 0, 1)];
  }

  let min = Infinity;
  let max = -Infinity;
  for (const e of events) {
    if (e.type === "TARGET") continue;
    const start = e.startDate ? new Date(e.startDate).getTime() : Infinity;
    const end = e.endDate ? new Date(e.endDate).getTime() : start;
    if (start < min) min = start;
    if (end > max) max = end;
  }

  const padding = Math.max((max - min) * 0.1, MS_DAY * 14);
  const defaultStart = new Date(2026, 0, 1).getTime();
  const defaultEnd = new Date(2029, 0, 1).getTime();
  const domainStart = Math.max(min - padding, defaultStart);
  const domainEnd = Math.max(max + padding, defaultEnd);
  return [new Date(domainStart), new Date(domainEnd)];
}

export interface CategoryBand {
  category: Category;
  top: number;
  height: number;
  subRowCount: number;
  laidOut: LaidOutEvent[];
}

export interface EventPosition {
  categoryId: string;
  lane: number;
  bandTop: number;
}

export interface GridLayout {
  bands: CategoryBand[];
  totalHeight: number;
  /** eventId -> its category band + lane, for positioning nodes and connection wires. */
  positions: Map<string, EventPosition>;
}

export const GRID_ROW_COUNT = 3;

export interface Point {
  x: number;
  y: number;
}

export interface EventGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

/**
 * Lays out events into fixed category bands. Every category always has three
 * rows so grid-point coordinates remain stable when events are added or removed.
 */
export function computeGridLayout(
  events: TimelineEvent[],
  categories: Category[],
  laneHeight: number,
  bandGap: number
): GridLayout {
  const bands: CategoryBand[] = [];
  const positions = new Map<string, EventPosition>();
  let top = 0;

  for (const category of categories) {
    const categoryEvents = events.filter((e) => e.categoryId === category.id);
    const laidOut = assignLanes(categoryEvents);
    const subRowCount = GRID_ROW_COUNT;
    const height = GRID_ROW_COUNT * laneHeight;

    bands.push({ category, top, height, subRowCount, laidOut });
    for (const { event, lane } of laidOut) {
      positions.set(event.id, { categoryId: category.id, lane: Math.min(lane, GRID_ROW_COUNT - 1), bandTop: top });
    }

    top += height + bandGap;
  }

  return { bands, totalHeight: Math.max(0, top - bandGap), positions };
}

export function getEventGeometry(
  event: TimelineEvent,
  position: EventPosition,
  xScale: ScaleTime<number, number>,
  laneHeight: number
): EventGeometry {
  if (event.type === "TARGET") {
    const x = event.posX == null ? xScale(new Date(2026, 0, 1)) : xScale(new Date(event.posX));
    const y = event.posY ?? position.bandTop + laneHeight / 2;
    return { x, y, width: 24, height: 24, centerX: x, centerY: y };
  }

  const y = position.bandTop + position.lane * laneHeight + laneHeight / 2;
  const start = new Date(event.startDate!);
  const x = xScale(start);

  if (event.type === "MILESTONE") {
    const width = 18;
    const height = 18;
    return {
      x,
      y,
      width,
      height,
      centerX: x,
      centerY: y,
    };
  }

  const end = event.endDate ? new Date(event.endDate) : start;
  const xEnd = Math.max(xScale(end), x + 8);
  const width = xEnd - x;
  const height = 18;
  return {
    x,
    y,
    width,
    height,
    centerX: x + width / 2,
    centerY: y,
  };
}

export function buildCircuitPath(from: Point, to: Point): string {
  const midX = from.x + (to.x - from.x) / 2;
  let midY = from.y + (to.y - from.y) / 2;

  // Same-row connections would otherwise produce a flat line running directly
  // through both event nodes (indistinguishable from the nodes themselves,
  // and un-clickable behind them). Detour the elbow vertically so the wire
  // is always visually distinct from the row it connects.
  if (Math.abs(to.y - from.y) < 1) {
    midY = from.y - 24;
  }

  return `M ${from.x} ${from.y} L ${midX} ${from.y} L ${midX} ${midY} L ${to.x} ${midY} L ${to.x} ${to.y}`;
}
