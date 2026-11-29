import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SaverlyLogEntry } from '../types';
import { LangCode, tr } from '../utils/i18n';

interface ActivityTimelineProps {
  logs: SaverlyLogEntry[];
  lang?: LangCode;
}

function getDateFromOffset(offsetDays: number): Date {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  return new Date(base.getTime() + offsetDays * 86400000);
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(d: Date): string {
  const dayNum = d.getDate();
  const monthShort = new Intl.DateTimeFormat('id-ID', { month: 'short' })
    .format(d)
    .replace('.', '')
    .toUpperCase();
  return `${dayNum} ${monthShort}`;
}

function formatFullDayDate(d: Date): string {
  const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long' })
    .format(d)
    .toUpperCase();
  return `${weekday}, ${formatShortDate(d)}`;
}

function formatMonthLabel(d: Date): string {
  return new Intl.DateTimeFormat('id-ID', { month: 'long' })
    .format(d)
    .toUpperCase();
}

function formatLogTime(ts: number): string {
  return new Date(ts)
    .toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace('.', ':');
}

function resolveLogKind(log: SaverlyLogEntry): 'status' | 'pesan' | 'dihapus' {
  if (log.type === 'status' || log.type === 'pesan' || log.type === 'dihapus') {
    return log.type;
  }
  if (log.action === 'status') return 'status';
  if (log.action === 'hapus') return 'dihapus';
  return 'pesan';
}

export const ActivityTimeline: React.FC<ActivityTimelineProps> = ({ logs, lang = 'id' }) => {
  const [minOffset, setMinOffset] = useState(-27);
  const [selectedOffset, setSelectedOffset] = useState<number>(0);
  const [visibleRangeLabel, setVisibleRangeLabel] = useState<string>(() =>
    formatMonthLabel(getDateFromOffset(0))
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollAdjustRef = useRef<number | null>(null);
  const hasInitializedScrollRef = useRef(false);

  const offsets = useMemo(() => {
    const arr: number[] = [];
    for (let i = minOffset; i <= 0; i++) {
      arr.push(i);
    }
    return arr;
  }, [minOffset]);

  const statsByDate = useMemo(() => {
    const map = new Map<
      string,
      { status: number; pesan: number; dihapus: number; logs: SaverlyLogEntry[] }
    >();
    for (const log of logs) {
      const existing = map.get(log.date) ?? {
        status: 0,
        pesan: 0,
        dihapus: 0,
        logs: [],
      };
      const kind = resolveLogKind(log);
      if (kind === 'status') existing.status += 1;
      else if (kind === 'dihapus') existing.dihapus += 1;
      else existing.pesan += 1;
      existing.logs.push(log);
      map.set(log.date, existing);
    }
    for (const val of map.values()) {
      val.logs.sort((a, b) => b.timestamp - a.timestamp);
    }
    return map;
  }, [logs]);

  const maxCount = useMemo(() => {
    let m = 1;
    for (const offset of offsets) {
      const key = toDateKey(getDateFromOffset(offset));
      const stat = statsByDate.get(key);
      if (stat) {
        m = Math.max(m, stat.status, stat.pesan);
      }
    }
    return m;
  }, [offsets, statsByDate]);

  const updateVisibleMonthFromScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth <= 0 || offsets.length === 0) return;
    const itemWidth = el.scrollWidth / offsets.length;
    if (itemWidth <= 0) return;
    const firstIdx = Math.max(0, Math.floor(el.scrollLeft / itemWidth));
    const lastIdx = Math.min(
      offsets.length - 1,
      Math.floor((el.scrollLeft + el.clientWidth - 1) / itemWidth)
    );
    const firstDate = getDateFromOffset(offsets[firstIdx]);
    const lastDate = getDateFromOffset(offsets[lastIdx]);
    const firstMonth = formatMonthLabel(firstDate);
    const lastMonth = formatMonthLabel(lastDate);
    setVisibleRangeLabel(
      firstMonth === lastMonth ? firstMonth : `${firstMonth} – ${lastMonth}`
    );
  };

  // Scroll to the rightmost 7 days (ending at today) on initial mount
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!hasInitializedScrollRef.current) {
      el.scrollLeft = el.scrollWidth - el.clientWidth;
      hasInitializedScrollRef.current = true;
      updateVisibleMonthFromScroll();
      return;
    }
    if (pendingScrollAdjustRef.current !== null) {
      el.scrollLeft += el.scrollWidth - pendingScrollAdjustRef.current;
      pendingScrollAdjustRef.current = null;
      updateVisibleMonthFromScroll();
    }
  }, [offsets.length]);

  useEffect(() => {
    if (selectedOffset < minOffset) {
      setSelectedOffset(minOffset);
    }
  }, [minOffset, selectedOffset]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollLeft < 80) {
      pendingScrollAdjustRef.current = el.scrollWidth;
      setMinOffset((prev) => prev - 14);
    }
    updateVisibleMonthFromScroll();
  };

  const scrollToToday = () => {
    const el = scrollRef.current;
    setSelectedOffset(0);
    if (!el) return;
    el.scrollTo({
      left: el.scrollWidth - el.clientWidth,
      behavior: 'smooth',
    });
  };

  const shiftWindow = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const stepPx = el.clientWidth;
    if (direction === -1 && el.scrollLeft - stepPx < 80) {
      pendingScrollAdjustRef.current = el.scrollWidth;
      setMinOffset((prev) => prev - 14);
      setTimeout(() => {
        scrollRef.current?.scrollBy({ left: -stepPx, behavior: 'smooth' });
      }, 30);
      return;
    }
    el.scrollBy({ left: direction * stepPx, behavior: 'smooth' });
  };

  const selectedDate = getDateFromOffset(selectedOffset);
  const selectedKey = toDateKey(selectedDate);
  const selectedStat = statsByDate.get(selectedKey) ?? {
    status: 0,
    pesan: 0,
    dihapus: 0,
    logs: [],
  };
  const selectedTotal =
    selectedStat.status + selectedStat.pesan + selectedStat.dihapus;
  const lastThreeLogs = selectedStat.logs.slice(0, 3);

  const getBarHeightPx = (count: number) => {
    if (count <= 0) return 4;
    return Math.max(10, Math.round((count / maxCount) * 120));
  };

  return (
    <div className="space-y-2.5">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
          {tr(lang, 'act_title')}
        </div>
        <button
          type="button"
          onClick={scrollToToday}
          className="px-2.5 py-1 rounded-lg bg-[#141414] border border-[#222222] hover:border-[#F97316] text-[10px] font-mono text-white transition-colors"
        >
          {tr(lang, 'act_today')}
        </button>
      </div>

      {/* Main Chart Container */}
      <div className="bg-[#121212] border border-[#222222] rounded-[16px] p-4 space-y-4">
        {/* Top Controls inside chart card: < > 7-day shift arrows */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-[#888888]">
            {formatShortDate(selectedDate)}:{' '}
            {selectedTotal > 0 ? (
              <span className="text-white">
                {selectedStat.status} Status, {selectedStat.pesan} {tr(lang, 'nav_pesan')},{' '}
                {selectedStat.dihapus} {tr(lang, 'pesan_deleted')}
              </span>
            ) : (
              <span>{tr(lang, 'act_none')}</span>
            )}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => shiftWindow(-1)}
              aria-label="Geser 7 hari ke belakang"
              className="w-7 h-7 rounded-lg bg-[#1A1A1A] border border-[#282828] hover:border-[#F97316] flex items-center justify-center text-white transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => shiftWindow(1)}
              aria-label="Geser 7 hari ke depan"
              className="w-7 h-7 rounded-lg bg-[#1A1A1A] border border-[#282828] hover:border-[#F97316] flex items-center justify-center text-white transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* 7-Day Horizontal Scrollable Mini Bar Chart */}
        <div className="relative">
          <div
            className="absolute inset-x-0 top-0 h-[120px] flex flex-col justify-between pointer-events-none"
            aria-hidden="true"
          >
            <div className="border-t border-[#1E1E1E] w-full" />
            <div className="border-t border-[#1E1E1E] w-full" />
            <div className="border-t border-[#1E1E1E] w-full" />
            <div className="border-t border-[#262626] w-full" />
          </div>

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="relative z-10 flex flex-row overflow-x-auto touch-pan-x no-scrollbar scroll-smooth snap-x snap-mandatory"
          >
            {offsets.map((offset) => {
              const d = getDateFromOffset(offset);
              const key = toDateKey(d);
              const stat = statsByDate.get(key) ?? {
                status: 0,
                pesan: 0,
                dihapus: 0,
                logs: [],
              };
              const isSelected = offset === selectedOffset;
              const isToday = offset === 0;
              const statusH = getBarHeightPx(stat.status);
              const pesanH = getBarHeightPx(stat.pesan);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedOffset(offset)}
                  className="w-[calc(100%/7)] min-w-[42px] shrink-0 snap-start flex flex-col items-center focus:outline-none group"
                >
                  <div className="h-[120px] w-full flex items-end justify-center gap-1 pb-[1px]">
                    <span
                      style={{ height: `${statusH}px` }}
                      className={`w-[8px] sm:w-[10px] rounded-t-[3px] bg-[#F5F5F0] transition-all duration-200 ${
                        isSelected ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                      }`}
                    />
                    <span
                      style={{ height: `${pesanH}px` }}
                      className={`w-[8px] sm:w-[10px] rounded-t-[3px] bg-[#F97316] transition-all duration-200 ${
                        isSelected ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                      }`}
                    />
                  </div>

                  <span
                    className={`mt-2 w-7 h-6 rounded-md text-[11px] font-mono tabular-nums flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-[#F97316] text-black font-bold'
                        : isToday
                        ? 'text-white font-semibold underline decoration-[#F97316]'
                        : 'text-[#888888] group-hover:text-white'
                    }`}
                  >
                    {d.getDate()}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 text-center text-[10px] font-mono tracking-[0.22em] text-[#888888] uppercase">
            {visibleRangeLabel}
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-5 pt-1 border-t border-[#1D1D1D]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#D4D4D4]">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F5F5F0]" />
            <span>STATUS</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#D4D4D4]">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F97316]" />
            <span>PESAN</span>
          </div>
        </div>

        {/* Selected Date Detail Card */}
        <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-white tracking-tight">
              {formatFullDayDate(selectedDate)}
            </span>
            <span className="text-[11px] font-mono text-[#888888] tabular-nums">
              STATUS: <strong className="text-[#F5F5F0]">{selectedStat.status}</strong> | PESAN:{' '}
              <strong className="text-[#F97316]">{selectedStat.pesan}</strong> | DIHAPUS:{' '}
              <strong className="text-white">{selectedStat.dihapus}</strong>
            </span>
          </div>

          <div className="pt-2 border-t border-[#1A1A1A]">
            {lastThreeLogs.length === 0 ? (
              <p className="text-xs text-[#666666]">
                {selectedOffset === 0
                  ? tr(lang, 'act_empty_today')
                  : tr(lang, 'act_empty_other')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {lastThreeLogs.map((item, idx) => (
                  <li
                    key={`${item.timestamp}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-[#D4D4D4] truncate">{item.detail}</span>
                    <span className="text-[10px] font-mono text-[#666666] shrink-0 tabular-nums">
                      {formatLogTime(item.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
