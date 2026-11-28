import React, { useMemo, useState } from 'react';
import { ActivityPoint } from '../types';

interface ActivityChartProps {
  data: ActivityPoint[];
}

type SeriesKey = 'pesan' | 'dihapus' | 'media' | 'status';

const SERIES_META: { key: SeriesKey; label: string; color: string }[] = [
  { key: 'pesan', label: 'Pesan', color: '#FF6B00' },
  { key: 'dihapus', label: 'Dihapus', color: '#FFFFFF' },
  { key: 'media', label: 'Media', color: '#888888' },
  { key: 'status', label: 'Status', color: '#4B4B4B' },
];

export const ActivityChart: React.FC<ActivityChartProps> = ({ data }) => {
  const [visible, setVisible] = useState<Record<SeriesKey, boolean>>({
    pesan: true,
    dihapus: true,
    media: false,
    status: false,
  });
  const [selectedIndex, setSelectedIndex] = useState<number>(data.length - 1);

  const width = 340;
  const height = 132;
  const padX = 16;
  const padTop = 12;
  const padBottom = 10;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const maxVal = useMemo(() => {
    let m = 10;
    data.forEach((pt) => {
      SERIES_META.forEach((s) => {
        if (visible[s.key]) {
          m = Math.max(m, pt[s.key]);
        }
      });
    });
    return Math.ceil(m * 1.15);
  }, [data, visible]);

  const getPointCoords = (index: number, val: number) => {
    const x = padX + (index / Math.max(1, data.length - 1)) * innerW;
    const y = padTop + innerH - (val / maxVal) * innerH;
    return { x, y };
  };

  const toggleSeries = (key: SeriesKey) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) {
        return prev;
      }
      return next;
    });
  };

  const activePoint = data[selectedIndex] ?? data[data.length - 1];

  return (
    <div className="bg-[#141414] border border-[#222222] rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="text-[14px] font-semibold text-white">
          Sabtu, 28 November 2026
        </div>
        {activePoint && (
          <div className="text-[11px] font-mono text-[#888888] tabular-nums">
            {activePoint.dayShort} {activePoint.dayNum}:{' '}
            <span className="text-[#FF6B00] font-semibold">{activePoint.pesan}</span> pesan
            {activePoint.dihapus > 0 ? ` · ${activePoint.dihapus} hapus` : ''}
          </div>
        )}
      </div>

      {/* SVG Line Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[138px] overflow-visible select-none"
          role="img"
          aria-label="Grafik aktivitas mingguan SAVERLY"
        >
          {/* Horizontal hairlines */}
          {[0.25, 0.6, 1].map((ratio, idx) => {
            const y = padTop + innerH * (1 - ratio);
            return (
              <line
                key={idx}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#222222"
                strokeWidth="1"
              />
            );
          })}

          {/* Baseline */}
          <line
            x1={padX}
            y1={padTop + innerH}
            x2={width - padX}
            y2={padTop + innerH}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />

          {/* Vertical active indicator */}
          {activePoint && (
            <line
              x1={getPointCoords(selectedIndex, 0).x}
              y1={padTop}
              x2={getPointCoords(selectedIndex, 0).x}
              y2={padTop + innerH}
              stroke="#2A2A2A"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          )}

          {/* Render lines in reverse order so primary orange sits on top */}
          {[...SERIES_META].reverse().map((s) => {
            if (!visible[s.key]) return null;
            const coords = data.map((pt, idx) => getPointCoords(idx, pt[s.key]));
            const pathD = coords
              .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
              .join(' ');

            return (
              <g key={s.key}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.key === 'pesan' ? '2.1' : '1.6'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {coords.map((c, idx) => (
                  <circle
                    key={idx}
                    cx={c.x}
                    cy={c.y}
                    r={idx === selectedIndex ? 4 : 2.6}
                    fill={s.color}
                    stroke="#141414"
                    strokeWidth="1.2"
                  />
                ))}
              </g>
            );
          })}

          {/* Invisible hit columns for easy tap/hover */}
          {data.map((_, idx) => {
            const colW = innerW / Math.max(1, data.length - 1);
            const x = getPointCoords(idx, 0).x - colW / 2;
            return (
              <rect
                key={idx}
                x={Math.max(0, x)}
                y={0}
                width={colW}
                height={height}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => setSelectedIndex(idx)}
                onMouseEnter={() => setSelectedIndex(idx)}
              />
            );
          })}
        </svg>
      </div>

      {/* X-axis day labels */}
      <div className="grid grid-cols-8 gap-1 mt-1.5 px-1">
        {data.map((pt, idx) => {
          const isSel = idx === selectedIndex;
          return (
            <button
              key={pt.dayNum + pt.dayShort}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className="flex flex-col items-center text-center py-0.5 rounded transition-colors"
            >
              <span
                className={`text-[10px] font-mono leading-tight ${
                  isSel ? 'text-white font-semibold' : 'text-[#888888]'
                }`}
              >
                {pt.dayShort}
              </span>
              <span
                className={`text-[10px] font-mono leading-tight tabular-nums ${
                  isSel ? 'text-[#FF6B00] font-semibold' : 'text-[#666666]'
                }`}
              >
                {pt.dayNum}
              </span>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3.5 pt-2">
        {SERIES_META.map((s) => {
          const isOn = visible[s.key];
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggleSeries(s.key)}
              className={`flex items-center gap-1.5 text-[11px] font-medium transition-opacity ${
                isOn ? 'opacity-100 text-[#D4D4D4]' : 'opacity-45 text-[#666666]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
