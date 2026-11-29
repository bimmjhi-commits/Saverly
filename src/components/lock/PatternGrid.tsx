import React, { useRef, useState } from 'react';

interface PatternGridProps {
  disabled?: boolean;
  error?: boolean;
  onComplete: (pattern: string) => void;
}

const DOT_COORDS: Record<number, { x: number; y: number }> = {
  1: { x: 45, y: 45 },
  2: { x: 135, y: 45 },
  3: { x: 225, y: 45 },
  4: { x: 45, y: 135 },
  5: { x: 135, y: 135 },
  6: { x: 225, y: 135 },
  7: { x: 45, y: 225 },
  8: { x: 135, y: 225 },
  9: { x: 225, y: 225 },
};

const MIDPOINTS: Record<string, number> = {
  '1-3': 2,
  '3-1': 2,
  '4-6': 5,
  '6-4': 5,
  '7-9': 8,
  '9-7': 8,
  '1-7': 4,
  '7-1': 4,
  '2-8': 5,
  '8-2': 5,
  '3-9': 6,
  '9-3': 6,
  '1-9': 5,
  '9-1': 5,
  '3-7': 5,
  '7-3': 5,
};

export const PatternGrid: React.FC<PatternGridProps> = ({
  disabled = false,
  error = false,
  onComplete,
}) => {
  const [selected, setSelected] = useState<number[]>([]);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const selectedRef = useRef<number[]>([]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 270,
      y: ((clientY - rect.top) / rect.height) * 270,
    };
  };

  const appendDotIfHit = (x: number, y: number) => {
    const HIT_RADIUS = 30;
    for (let id = 1; id <= 9; id++) {
      const c = DOT_COORDS[id];
      const dist = Math.hypot(x - c.x, y - c.y);
      if (dist <= HIT_RADIUS) {
        const cur = selectedRef.current;
        if (cur.includes(id)) return;
        const next = [...cur];
        if (cur.length > 0) {
          const prev = cur[cur.length - 1];
          const mid = MIDPOINTS[`${prev}-${id}`];
          if (mid && !next.includes(mid)) {
            next.push(mid);
          }
        }
        next.push(id);
        selectedRef.current = next;
        setSelected(next);
        return;
      }
    }
  };

  const finishDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setPointerPos(null);
    const pattern = selectedRef.current.join('');
    selectedRef.current = [];
    setSelected([]);
    if (pattern.length > 0) {
      onComplete(pattern);
    }
  };

  const strokeColor = error ? '#FF6B00' : '#FF6B00';

  return (
    <div className="flex flex-col items-center select-none">
      <svg
        ref={svgRef}
        viewBox="0 0 270 270"
        className={`w-[250px] h-[250px] touch-none rounded-2xl bg-[#121212] border ${
          error ? 'border-[#FF6B00]' : 'border-[#242424]'
        } ${disabled ? 'opacity-40 pointer-events-none' : 'cursor-pointer'}`}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const pt = toSvgCoords(e.clientX, e.clientY);
          if (!pt) return;
          selectedRef.current = [];
          setSelected([]);
          setIsDrawing(true);
          setPointerPos(pt);
          appendDotIfHit(pt.x, pt.y);
        }}
        onPointerMove={(e) => {
          if (!isDrawing || disabled) return;
          const pt = toSvgCoords(e.clientX, e.clientY);
          if (!pt) return;
          setPointerPos(pt);
          appendDotIfHit(pt.x, pt.y);
        }}
        onPointerUp={finishDraw}
        onPointerCancel={finishDraw}
      >
        {/* Connecting segments */}
        {selected.length > 1 &&
          selected.slice(1).map((dotId, idx) => {
            const from = DOT_COORDS[selected[idx]];
            const to = DOT_COORDS[dotId];
            return (
              <line
                key={`${selected[idx]}-${dotId}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={strokeColor}
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.9"
              />
            );
          })}

        {/* Active trailing line to pointer */}
        {isDrawing && selected.length > 0 && pointerPos && (
          <line
            x1={DOT_COORDS[selected[selected.length - 1]].x}
            y1={DOT_COORDS[selected[selected.length - 1]].y}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={strokeColor}
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.55"
          />
        )}

        {/* 9 Grid Nodes */}
        {Object.entries(DOT_COORDS).map(([rawId, pos]) => {
          const id = Number(rawId);
          const active = selected.includes(id);
          return (
            <g key={id}>
              <circle
                cx={pos.x}
                cy={pos.y}
                r={active ? 20 : 16}
                fill={active ? 'rgba(255, 107, 0, 0.16)' : '#1A1A1A'}
                stroke={active ? '#FF6B00' : '#2E2E2E'}
                strokeWidth={active ? '2' : '1.5'}
              />
              <circle
                cx={pos.x}
                cy={pos.y}
                r={active ? 7 : 5}
                fill={active ? '#FF6B00' : '#777777'}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
