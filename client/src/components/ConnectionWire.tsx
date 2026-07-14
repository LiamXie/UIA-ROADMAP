import { buildCircuitPath, type Point } from "../lib/timeline";
import type { Connection } from "../types";

interface ConnectionWireProps {
  connection: Connection;
  from: Point;
  to: Point;
  selected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  color: string;
}

export function ConnectionWire({ connection, from, to, selected, onSelect, onDelete, color }: ConnectionWireProps) {
  const path = buildCircuitPath(from, to);
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const labelX = midX;
  const labelY = midY - 10;

  return (
    <g className={`connection-wire ${selected ? "selected" : ""}`}>
      <path
        d={path}
        className="connection-wire-glow"
        style={{ stroke: color }}
        onClick={() => onSelect(connection.id)}
        role="button"
        tabIndex={0}
      />
      <path
        d={path}
        className="connection-wire-line"
        style={{ stroke: color }}
        onClick={() => onSelect(connection.id)}
        role="button"
        tabIndex={0}
      />

      {connection.label && (
        <g transform={`translate(${labelX}, ${labelY})`} pointerEvents="none">
          <rect x={-42} y={-11} width={84} height={22} rx={11} className="connection-label-chip" />
          <text x={0} y={4} textAnchor="middle" className="connection-label-text">
            {connection.label}
          </text>
        </g>
      )}

      {selected && (
        <g
          transform={`translate(${midX}, ${midY})`}
          className="connection-delete-chip"
          onClick={() => onDelete(connection.id)}
          role="button"
          tabIndex={0}
        >
          <circle r={11} />
          <text x={0} y={4} textAnchor="middle">
            ×
          </text>
        </g>
      )}
    </g>
  );
}
