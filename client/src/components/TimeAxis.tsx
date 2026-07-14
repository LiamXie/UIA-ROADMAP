import type { ScaleTime } from "d3-scale";
import { timeFormat } from "d3-time-format";
import { getAxisTicks, getTickFormatter } from "../lib/timeline";

interface TimeAxisProps {
  xScale: ScaleTime<number, number>;
  width: number;
  xStart: number;
  xEnd: number;
  y: number;
}

export function TimeAxis({ xScale, width, xStart, xEnd, y }: TimeAxisProps) {
  const [domainStart, domainEnd] = xScale.domain();
  const spanMs = domainEnd.getTime() - domainStart.getTime();
  const format = getTickFormatter(spanMs);
  const yearFormat = timeFormat("%Y");
  const spanDays = spanMs / 86_400_000;
  const monthDateFormat = timeFormat(spanDays > 60 ? "%b" : "%b %d");
  const ticks = getAxisTicks(xScale, width);
  const monthSpacing = ticks.length > 1 ? Math.abs(xScale(ticks[1]) - xScale(ticks[0])) : width;
  const useCompactMonthLabels = spanDays <= 365 * 6 && monthSpacing < 56;

  return (
    <g className="time-axis">
      <rect x={xStart} y={0} width={xEnd - xStart} height={58} className="timeline-axis-background" />
      <line x1={xStart} x2={xEnd} y1={y - 3} y2={y - 3} className="time-axis-line" />
      {ticks.map((tick, index) => {
        const x = xScale(tick);
        const year = tick.getFullYear();
        const previousYear = index > 0 ? ticks[index - 1].getFullYear() : null;
        const showYear = year !== previousYear;
        return (
          <g key={tick.getTime()} transform={`translate(${x}, ${y})`}>
            {showYear && (
              <text y={-14} textAnchor="middle" className="time-axis-year-label">
                {yearFormat(tick)}
              </text>
            )}
            <text
              y={useCompactMonthLabels ? 4 : 8}
              textAnchor="middle"
              dominantBaseline={useCompactMonthLabels ? "middle" : undefined}
              className="time-axis-month-label"
            >
              {useCompactMonthLabels
                ? timeFormat("%b")(tick).charAt(0)
                : monthDateFormat(tick) || format(tick)}
            </text>
          </g>
        );
      })}
    </g>
  );
}
