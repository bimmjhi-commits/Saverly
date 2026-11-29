import React, { useMemo, useState } from 'react';
import {
  Copy,
  Pin,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { SavedMessageEntity } from '../types/saverly';

type MessageFilter = 'ALL' | 'DELETED' | 'PINNED';

interface PesanScreenProps {
  messages: SavedMessageEntity[];
  highlightedWords: string[];
  onTogglePin: (id: number, pinned: boolean) => void;
  onDeleteMessage: (id: number) => void;
  onShowToast: (msg: string) => void;
}

const FILTER_TABS: { key: MessageFilter; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'DELETED', label: 'Dihapus' },
  { key: 'PINNED', label: 'Disematkan' },
];

export const PesanScreen: React.FC<PesanScreenProps> = ({
  messages,
  highlightedWords,
  onTogglePin,
  onDeleteMessage,
  onShowToast,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MessageFilter>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return messages.filter((msg) => {
      const matchesFilter =
        filter === 'ALL'
          ? true
          : filter === 'DELETED'
            ? msg.isDeleted
            : msg.isPinned;
      const matchesQuery =
        q === '' ||
        msg.sender.toLowerCase().includes(q) ||
        msg.conversationTitle.toLowerCase().includes(q) ||
        msg.text.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [messages, query, filter]);

  const handleExportTxt = () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const lines = [
      'SAVERLY - Ekspor Pesan Tersimpan',
      `Total: ${filtered.length} pesan`,
      '====================================',
    ];
    for (const m of filtered) {
      const d = new Date(m.timestamp);
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
        d.getDate()
      )} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      const flag = m.isDeleted ? ' [DIHAPUS]' : '';
      lines.push(`[${stamp}] ${m.sender}${flag}: ${m.text}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SAVERLY-pesan-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast('File ekspor .txt diunduh');
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[22px] font-bold text-white">Pesan</h1>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleExportTxt}
            aria-label="Ekspor pesan"
            title="Ekspor pesan (.txt)"
            className="w-[40px] h-[40px] rounded-[10px] bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
          >
            <Share2 className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari pengirim atau isi pesan..."
          className="w-full h-12 pl-10 pr-4 rounded-[14px] bg-[#121212] border border-[#262626] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white transition-colors"
        />
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-2">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[40px] rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap px-2 ${
                active
                  ? 'bg-white text-black border-white'
                  : 'bg-[#121212] text-[#888888] border-[#262626] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#121212] border border-[#262626] p-8 text-center flex flex-col items-center justify-center min-h-[280px]">
          <p className="text-[15px] font-semibold text-white">
            Belum ada pesan tersimpan
          </p>
          <p className="mt-1.5 text-xs text-[#888888] max-w-md leading-relaxed">
            Pesan WhatsApp yang ditangkap atau diimpor melalui menu Akses Notifikasi WhatsApp di Beranda akan otomatis tersimpan di penyimpanan lokal perangkat secara offline.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((msg) => (
            <MessageRowCard
              key={msg.id}
              msg={msg}
              highlightedWords={highlightedWords}
              onCopy={async () => {
                try {
                  await navigator.clipboard.writeText(msg.text);
                  onShowToast('Pesan disalin ke clipboard');
                } catch {
                  onShowToast('Gagal menyalin pesan');
                }
              }}
              onTogglePin={() => onTogglePin(msg.id, !msg.isPinned)}
              onDelete={() => onDeleteMessage(msg.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface MessageRowCardProps {
  msg: SavedMessageEntity;
  highlightedWords: string[];
  onCopy: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
}

const MessageRowCard: React.FC<MessageRowCardProps> = ({
  msg,
  highlightedWords,
  onCopy,
  onTogglePin,
  onDelete,
}) => {
  const timeStr = useMemo(() => {
    const d = new Date(msg.timestamp);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [msg.timestamp]);

  const sourceLabel =
    msg.packageName === 'com.whatsapp.w4b' ? 'WA Business' : 'WhatsApp';

  return (
    <div
      className={`rounded-[14px] bg-[#121212] border p-3.5 flex flex-col justify-between gap-2 ${
        msg.isDeleted ? 'border-[#EF4444]/50' : 'border-[#262626]'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              {msg.sender}
              {msg.isGroup && msg.conversationTitle !== msg.sender
                ? ` · ${msg.conversationTitle}`
                : ''}
            </p>
            <p className="text-[10px] font-mono text-[#888888] tabular-nums">
              {sourceLabel} · {timeStr}
            </p>
          </div>

          {msg.isDeleted && (
            <span className="text-[10px] font-mono font-bold text-[#EF4444] tracking-wider shrink-0">
              DIHAPUS
            </span>
          )}
        </div>

        <HighlightedMessageText text={msg.text} keywords={highlightedWords} />
      </div>

      <div className="flex items-center justify-end gap-1 pt-1">
        <button
          type="button"
          onClick={onCopy}
          aria-label="Salin"
          title="Salin pesan"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#888888] hover:text-white hover:bg-[#181818] cursor-pointer"
        >
          <Copy className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePin}
          aria-label="Sematkan"
          title={msg.isPinned ? 'Lepas sematan' : 'Sematkan pesan'}
          className={`w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#181818] cursor-pointer ${
            msg.isPinned ? 'text-[#FF6B00]' : 'text-[#888888] hover:text-white'
          }`}
        >
          <Pin className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Hapus"
          title="Hapus pesan"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const HighlightedMessageText: React.FC<{
  text: string;
  keywords: string[];
}> = ({ text, keywords }) => {
  const activeKeywords = keywords.filter((k) => k.trim().length > 0);
  if (activeKeywords.length === 0) {
    return (
      <p className="text-[13px] text-white leading-[19px] whitespace-pre-wrap break-words">
        {text}
      </p>
    );
  }

  const segments: { str: string; highlight: boolean }[] = [];
  const lower = text.toLowerCase();
  let idx = 0;

  while (idx < text.length) {
    let bestStart = -1;
    let bestLen = 0;
    for (const kw of activeKeywords) {
      const found = lower.indexOf(kw.toLowerCase(), idx);
      if (found !== -1 && (bestStart === -1 || found < bestStart)) {
        bestStart = found;
        bestLen = kw.length;
      }
    }
    if (bestStart === -1) {
      segments.push({ str: text.slice(idx), highlight: false });
      break;
    }
    if (bestStart > idx) {
      segments.push({ str: text.slice(idx, bestStart), highlight: false });
    }
    segments.push({
      str: text.slice(bestStart, bestStart + bestLen),
      highlight: true,
    });
    idx = bestStart + bestLen;
  }

  return (
    <p className="text-[13px] text-white leading-[19px] whitespace-pre-wrap break-words">
      {segments.map((seg, i) =>
        seg.highlight ? (
          <mark
            key={i}
            className="bg-[#FF6B00]/20 text-[#FF6B00] font-bold px-0.5 rounded"
          >
            {seg.str}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.str}</React.Fragment>
        )
      )}
    </p>
  );
};
