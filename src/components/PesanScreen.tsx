import React, { useMemo, useState } from 'react';
import { Camera, Search, Trash2 } from 'lucide-react';
import { SavedMessageEntity } from '../types/saverly';

interface PesanScreenProps {
  messages: SavedMessageEntity[];
  highlightedWords: string[];
  onClearConversations: (senders: string[]) => void;
  onShowToast: (msg: string) => void;
}

interface ConversationItem {
  sender: string;
  lastMessage: string;
  count: number;
  timestamp: number;
  isDeleted: boolean;
  isMedia: boolean;
  latestId: number;
}

function formatIndonesianTimestamp(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const day = d.getDate();
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Ags',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const month = months[d.getMonth()] || '';
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month}, ${hours}:${mins}`;
  } catch {
    return '';
  }
}

function renderHighlightedMessage(
  text: string,
  highlightedWords: string[]
): React.ReactNode {
  const validWords = highlightedWords
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
  if (validWords.length === 0) return text;

  const escaped = validWords.map((w) =>
    w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const isMatch = validWords.some(
      (w) => w.toLowerCase() === part.toLowerCase()
    );
    if (isMatch) {
      return (
        <span
          key={idx}
          className="line-through text-[#FF6B00] font-semibold"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const PesanScreen: React.FC<PesanScreenProps> = ({
  messages,
  highlightedWords,
  onClearConversations,
  onShowToast,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'ALL' | 'DELETED'>('ALL');

  const conversations = useMemo(() => {
    const map = new Map<string, SavedMessageEntity[]>();
    for (const m of messages) {
      const key = m.sender;
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key)!.push(m);
    }

    const list: ConversationItem[] = [];
    for (const [sender, items] of map.entries()) {
      const sorted = [...items].sort((a, b) => b.timestamp - a.timestamp);
      const latest = sorted[0];
      const isMedia = /foto|video|media|image|gambar/i.test(latest.text);
      const hasDeleted = sorted.some((i) => i.isDeleted);

      list.push({
        sender,
        lastMessage: latest.text,
        count: sorted.length,
        timestamp: latest.timestamp,
        isDeleted: hasDeleted || latest.isDeleted,
        isMedia,
        latestId: latest.id,
      });
    }

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [messages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      const matchesTab = tab === 'ALL' ? true : c.isDeleted;
      const matchesQuery =
        q === '' ||
        c.sender.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [conversations, tab, query]);

  return (
    <div className="space-y-3 min-h-[70vh]">
      {/* Header & Search */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
              PESAN MASUK
            </p>
            <h1 className="text-[22px] font-bold text-white">Pesan</h1>
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearConversations(filtered.map((c) => c.sender));
                onShowToast('Pesan dibersihkan');
              }}
              aria-label="Hapus pesan"
              title="Hapus pesan"
              className="w-10 h-10 rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center justify-center text-[#888888] hover:text-white cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pesan atau nama..."
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white transition-colors"
          />
        </div>

        {/* 2 Pill Tabs */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('ALL')}
            className={`px-5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'ALL'
                ? 'bg-white text-black font-bold'
                : 'bg-[#1A1A1A] text-[#888888] hover:text-white'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() => setTab('DELETED')}
            className={`px-5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'DELETED'
                ? 'bg-white text-black font-bold'
                : 'bg-[#1A1A1A] text-[#888888] hover:text-white'
            }`}
          >
            Dihapus
          </button>
        </div>
      </div>

      {/* List Pesan */}
      {filtered.length === 0 ? (
        <div className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-12 text-center flex flex-col items-center justify-center">
          <p className="text-[15px] font-semibold text-white">Belum ada pesan</p>
          <p className="mt-1 text-xs text-[#888888]">
            Pesan masuk dari NotificationListenerService atau impor chat akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const initial = item.sender ? item.sender.charAt(0).toUpperCase() : '?';
            const timeStr = formatIndonesianTimestamp(item.timestamp);

            return (
              <div
                key={item.sender}
                className="rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-start gap-3 hover:border-[#333333] transition-colors"
              >
                {/* Left: Avatar 52dp */}
                <div className="w-[52px] h-[52px] rounded-full bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-white font-bold text-lg shrink-0 overflow-hidden">
                  <span>{initial}</span>
                </div>

                {/* Middle: Content */}
                <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[15px] font-bold text-white truncate">
                      {item.sender}
                    </p>
                    <span className="text-[11px] font-mono text-[#888888] shrink-0">
                      {timeStr}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {item.isMedia && (
                      <Camera className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                    )}
                    <p className="text-[13px] text-white/80 truncate">
                      {renderHighlightedMessage(item.lastMessage, highlightedWords)}
                    </p>
                  </div>

                  <p className="text-xs text-[#888888] tabular-nums">
                    {item.count} pesan
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
