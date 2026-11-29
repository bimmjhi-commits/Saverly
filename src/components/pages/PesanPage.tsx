import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Trash2,
  User,
  Camera,
  X,
  Plus,
  RotateCcw,
  Send,
  Upload,
  Pin,
  Download,
} from 'lucide-react';
import { ChatThread, HighlightColorKey, HighlightWordRule } from '../../types';
import { triggerFileDownload } from '../../utils/filesystem';
import { LangCode, tr } from '../../utils/i18n';

interface PesanPageProps {
  chats: ChatThread[];
  lang?: LangCode;
  activePackage: string;
  highlightedWords: (string | HighlightWordRule)[];
  initialFilterDeleted?: boolean;
  focusSearchTrigger?: number;
  onMarkMessageDeleted: (chatId: string, msgId: string) => void;
  onDeleteMessage: (chatId: string, msgId: string) => void;
  onTogglePinChat: (chatId: string) => void;
  onTogglePinMessage: (chatId: string, msgId: string) => void;
  onAddMessage: (chatId: string, text: string) => void;
  onAddNewChat: (name: string, message: string) => void;
  onImportChatFile: (file: File) => void;
  onDeleteChat: (chatId: string) => void;
  onClearAllDeleted: () => void;
}

type ChatFilter = 'semua' | 'dihapus' | 'disematkan';

const COLOR_CLASS_MAP: Record<HighlightColorKey, string> = {
  orange: 'text-[#FF6B00] font-semibold bg-[#FF6B00]/15 px-1 rounded',
  red: 'text-[#EF4444] font-semibold bg-[#EF4444]/15 px-1 rounded',
  yellow: 'text-[#FACC15] font-semibold bg-[#FACC15]/15 px-1 rounded',
  white: 'text-white font-semibold underline decoration-white/80',
};

export const PesanPage: React.FC<PesanPageProps> = ({
  chats,
  lang = 'id',
  activePackage,
  highlightedWords,
  initialFilterDeleted = false,
  focusSearchTrigger = 0,
  onMarkMessageDeleted,
  onDeleteMessage,
  onTogglePinChat,
  onTogglePinMessage,
  onAddMessage,
  onAddNewChat,
  onImportChatFile,
  onDeleteChat,
  onClearAllDeleted,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>(
    initialFilterDeleted ? 'dihapus' : 'semua'
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatActionTargetId, setChatActionTargetId] = useState<string | null>(null);
  const [msgActionTargetId, setMsgActionTargetId] = useState<string | null>(null);
  const [newMsgText, setNewMsgText] = useState('');
  const [showNewChatForm, setShowNewChatForm] = useState(false);
  const [newSender, setNewSender] = useState('');
  const [newFirstMsg, setNewFirstMsg] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    setFilter(initialFilterDeleted ? 'dihapus' : 'semua');
  }, [initialFilterDeleted]);

  useEffect(() => {
    if (focusSearchTrigger > 0) {
      setActiveChatId(null);
      setFilter('semua');
      searchInputRef.current?.focus();
    }
  }, [focusSearchTrigger]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const normalizedRules = useMemo<HighlightWordRule[]>(() => {
    return highlightedWords
      .map((item) =>
        typeof item === 'string'
          ? { word: item.trim(), color: 'orange' as HighlightColorKey }
          : { word: item.word.trim(), color: item.color }
      )
      .filter((r) => r.word.length > 0);
  }, [highlightedWords]);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats
      .filter((chat) => {
        const hasDeleted = chat.messages.some((m) => m.deleted);
        if (filter === 'dihapus' && !hasDeleted) return false;
        if (
          filter === 'disematkan' &&
          !chat.pinned &&
          !chat.messages.some((m) => m.pinned)
        ) {
          return false;
        }
        if (!q) return true;
        const nameMatch = chat.name.toLowerCase().includes(q);
        const msgMatch = chat.messages.some((m) => m.text.toLowerCase().includes(q));
        return nameMatch || msgMatch;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        return b.updatedAt - a.updatedAt;
      });
  }, [chats, filter, query]);

  const renderHighlightedText = (text: string) => {
    if (normalizedRules.length === 0) return text;
    const escaped = normalizedRules.map((r) =>
      r.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, idx) => {
      const matchedRule = normalizedRules.find(
        (r) => r.word.toLowerCase() === part.toLowerCase()
      );
      if (matchedRule) {
        return (
          <span key={idx} className={COLOR_CLASS_MAP[matchedRule.color]}>
            {part}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPress = (onLongPress: () => void) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      onLongPress();
    }, 480);
  };

  const handleExportThreadTxt = (chat: ChatThread) => {
    const lines = chat.messages.map((m) => {
      const dateStr = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(m.timestamp));
      const sender = m.fromMe ? 'Saya' : chat.name;
      const deletedNote = m.deleted ? ' [DIHAPUS]' : '';
      return `${dateStr}, ${m.time} - ${sender}:${deletedNote} ${m.text}`;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName = chat.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'chat';
    triggerFileDownload(url, `saverly-chat-${safeName}.txt`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="pb-8 space-y-4">
      <input
        ref={importInputRef}
        type="file"
        accept=".txt,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onImportChatFile(file);
          }
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="pt-1 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
            PESAN MASUK · {activePackage}
          </div>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
            {tr(lang, 'pesan_title')}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            aria-label="Impor ekspor chat WhatsApp"
            title="Impor chat WhatsApp (.txt)"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#FF6B00]/60 flex items-center justify-center text-white transition-colors"
          >
            <Upload size={15} />
          </button>
          <button
            type="button"
            onClick={() => setShowNewChatForm(true)}
            aria-label="Catat pesan baru"
            title="Catat pesan baru"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#FF6B00]/60 flex items-center justify-center text-white transition-colors"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            onClick={onClearAllDeleted}
            aria-label="Bersihkan pesan terhapus"
            title="Bersihkan pesan terhapus"
            className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] hover:border-[#333333] flex items-center justify-center text-white transition-colors"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#666666] pointer-events-none"
        />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr(lang, 'pesan_search_placeholder')}
          className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#141414] border border-[#222222] focus:border-[#FF6B00] focus:outline-none text-sm text-white placeholder:text-[#666666] transition-colors"
        />
      </div>

      {/* Filter Pills */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(['semua', 'dihapus', 'disematkan'] as ChatFilter[]).map((key) => {
            const label =
              key === 'semua'
                ? tr(lang, 'pesan_all')
                : key === 'dihapus'
                ? tr(lang, 'pesan_deleted')
                : tr(lang, 'pesan_pinned');
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-[#141414] border border-[#222222] text-[#888888] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {filteredChats.length > 0 && (
          <span className="text-[10px] font-mono text-[#666666] shrink-0">
            Tahan lama opsi
          </span>
        )}
      </div>

      {/* Empty State or Real Chat List */}
      {filteredChats.length === 0 ? (
        <div className="bg-[#141414] border border-[#222222] rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-white">
            {tr(lang, 'pesan_empty_title')}
          </p>
          <p className="text-xs text-[#888888] max-w-xs mx-auto leading-relaxed">
            {filter === 'dihapus'
              ? 'Belum ada pesan terhapus untuk versi WhatsApp aktif.'
              : filter === 'disematkan'
              ? 'Belum ada percakapan atau pesan yang disematkan.'
              : 'Belum ada pesan tersimpan untuk versi WhatsApp aktif. Impor file ekspor chat WhatsApp (.txt) atau catat pesan secara manual.'}
          </p>
          {filter === 'semua' && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                <Upload size={14} />
                <span>Impor Chat (.txt)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewChatForm(true)}
                className="h-10 px-4 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] text-white font-medium text-xs inline-flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Catat Pesan</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredChats.map((chat) => {
            const lastMsg = chat.messages[chat.messages.length - 1];
            const deletedInThread = chat.messages.filter((m) => m.deleted).length;
            const showActions = chatActionTargetId === chat.id;

            return (
              <div
                key={chat.id}
                className={`bg-[#141414] border rounded-2xl transition-colors ${
                  chat.pinned ? 'border-[#FF6B00]/50' : 'border-[#222222]'
                }`}
              >
                <button
                  type="button"
                  onPointerDown={() =>
                    startLongPress(() => setChatActionTargetId(chat.id))
                  }
                  onPointerUp={clearLongPress}
                  onPointerMove={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setChatActionTargetId(chat.id);
                  }}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    setChatActionTargetId(null);
                    setMsgActionTargetId(null);
                    setActiveChatId(chat.id);
                  }}
                  className="w-full p-3.5 flex items-center gap-3.5 text-left select-none"
                >
                  <div className="w-11 h-11 rounded-full bg-[#1E1E1E] border border-[#2C2C2C] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {chat.initials || <User size={18} />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0">
                        {chat.pinned && (
                          <Pin size={12} className="text-[#FF6B00] shrink-0" />
                        )}
                        <span className="text-[15px] font-semibold text-white truncate">
                          {chat.name}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono text-[#666666] whitespace-nowrap shrink-0 tabular-nums">
                        {chat.dateLabel}
                      </span>
                    </div>

                    <div className="mt-0.5 text-xs text-[#A3A3A3] truncate flex items-center gap-1.5">
                      {lastMsg?.isMediaLabel && (
                        <Camera size={13} className="text-[#888888] shrink-0" />
                      )}
                      <span className="truncate">
                        {lastMsg ? renderHighlightedText(lastMsg.text) : 'Tidak ada pesan'}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[#666666] tabular-nums">
                      <span>{chat.messages.length} pesan</span>
                      {deletedInThread > 0 && (
                        <span className="text-[#FF6B00]">
                          · {deletedInThread} dihapus
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {showActions && (
                  <div className="px-3.5 pb-3 pt-2 border-t border-[#1E1E1E] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onTogglePinChat(chat.id);
                          setChatActionTargetId(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#2A2A2A] hover:border-[#FF6B00] text-xs font-medium text-white inline-flex items-center gap-1.5"
                      >
                        <Pin size={12} className="text-[#FF6B00]" />
                        <span>{chat.pinned ? 'Lepas Sematan' : 'Sematkan Chat'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteChat(chat.id);
                          setChatActionTargetId(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#FF6B00]/50 text-xs font-medium text-[#FF6B00] inline-flex items-center gap-1.5"
                      >
                        <Trash2 size={12} />
                        <span>Hapus</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChatActionTargetId(null)}
                      className="text-xs font-mono text-[#888888] hover:text-white px-2 py-1"
                    >
                      Tutup
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Chat Thread Detail Modal */}
      {activeChat && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setMsgActionTargetId(null);
            setActiveChatId(null);
          }}
        >
          <div
            className="w-full sm:max-w-md bg-[#141414] border border-[#222222] rounded-t-3xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#222222] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#1E1E1E] border border-[#2C2C2C] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {activeChat.initials}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                    {activeChat.pinned && <Pin size={12} className="text-[#FF6B00] shrink-0" />}
                    <span className="truncate">{activeChat.name}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#888888]">
                    {activeChat.messages.length} pesan · Tahan pesan untuk opsi
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleExportThreadTxt(activeChat)}
                  title="Ekspor percakapan (.txt)"
                  aria-label="Ekspor percakapan"
                  className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white hover:text-[#FF6B00]"
                >
                  <Download size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePinChat(activeChat.id)}
                  title={activeChat.pinned ? 'Lepas sematan' : 'Sematkan chat'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    activeChat.pinned
                      ? 'bg-[#FF6B00] text-black'
                      : 'bg-[#1C1C1C] text-[#888888] hover:text-white'
                  }`}
                >
                  <Pin size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteChat(activeChat.id);
                    setActiveChatId(null);
                  }}
                  title="Hapus percakapan"
                  className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-[#888888] hover:text-[#FF6B00]"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChatId(null)}
                  className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {activeChat.messages.some((m) => m.pinned) && (
              <div className="px-4 py-2 bg-[#111111] border-b border-[#222222] flex items-center gap-2">
                <Pin size={12} className="text-[#FF6B00] shrink-0" />
                <span className="text-[11px] text-[#D4D4D4] truncate">
                  Disematkan: {activeChat.messages.find((m) => m.pinned)?.text}
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 saverly-grid-bg">
              {activeChat.messages.map((msg) => {
                const showMsgActions = msgActionTargetId === msg.id;
                return (
                  <div
                    key={msg.id}
                    onPointerDown={() =>
                      startLongPress(() => setMsgActionTargetId(msg.id))
                    }
                    onPointerUp={clearLongPress}
                    onPointerMove={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMsgActionTargetId(msg.id);
                    }}
                    className={`rounded-xl p-3 border select-none ${
                      msg.deleted
                        ? 'bg-[#1A1008] border-[#FF6B00]/50'
                        : msg.pinned
                        ? 'bg-[#141414] border-white/40'
                        : 'bg-[#141414] border-[#222222]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-white leading-relaxed whitespace-pre-wrap break-words">
                        {renderHighlightedText(msg.text)}
                      </p>
                      <span className="text-[10px] font-mono text-[#666666] shrink-0 tabular-nums">
                        {msg.time}
                      </span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#222222]/80 flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-mono uppercase flex items-center gap-1.5 ${
                          msg.deleted ? 'text-[#FF6B00]' : 'text-[#888888]'
                        }`}
                      >
                        {msg.pinned && <Pin size={10} className="text-[#FF6B00]" />}
                        <span>
                          {msg.deleted
                            ? 'Dihapus (Tersimpan)'
                            : msg.fromMe
                            ? 'Auto Balas'
                            : 'Tersimpan'}
                        </span>
                      </span>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onTogglePinMessage(activeChat.id, msg.id)}
                          className={`text-[11px] font-mono flex items-center gap-1 ${
                            msg.pinned ? 'text-[#FF6B00]' : 'text-[#888888] hover:text-white'
                          }`}
                        >
                          <Pin size={11} />
                          <span>{msg.pinned ? 'Lepas' : 'Sematkan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkMessageDeleted(activeChat.id, msg.id)}
                          className="text-[11px] font-mono text-[#888888] hover:text-white flex items-center gap-1"
                        >
                          {msg.deleted ? (
                            <>
                              <RotateCcw size={11} />
                              <span>Pulihkan</span>
                            </>
                          ) : (
                            <>
                              <Trash2 size={11} />
                              <span>Tandai Dihapus</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {showMsgActions && (
                      <div className="mt-2 pt-2 border-t border-[#242424] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMessage(activeChat.id, msg.id);
                            setMsgActionTargetId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0A0A0A] border border-[#FF6B00]/50 text-[11px] font-medium text-[#FF6B00] inline-flex items-center gap-1"
                        >
                          <Trash2 size={11} />
                          <span>Hapus Permanen Pesan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMsgActionTargetId(null)}
                          className="text-[11px] font-mono text-[#888888] hover:text-white"
                        >
                          Tutup
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newMsgText.trim()) return;
                onAddMessage(activeChat.id, newMsgText.trim());
                setNewMsgText('');
              }}
              className="p-3 border-t border-[#222222] flex items-center gap-2 bg-[#141414]"
            >
              <input
                type="text"
                value={newMsgText}
                onChange={(e) => setNewMsgText(e.target.value)}
                placeholder="Tambah catatan pesan..."
                className="flex-1 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs flex items-center gap-1.5"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* New Chat Modal */}
      {showNewChatForm && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowNewChatForm(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSender.trim() || !newFirstMsg.trim()) return;
              onAddNewChat(newSender.trim(), newFirstMsg.trim());
              setNewSender('');
              setNewFirstMsg('');
              setShowNewChatForm(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#141414] border border-[#222222] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Catat Pesan</h2>
              <button
                type="button"
                onClick={() => setShowNewChatForm(false)}
                className="text-[#888888] hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              value={newSender}
              onChange={(e) => setNewSender(e.target.value)}
              placeholder="Nama kontak"
              className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
              required
            />
            <textarea
              value={newFirstMsg}
              onChange={(e) => setNewFirstMsg(e.target.value)}
              placeholder="Isi pesan..."
              rows={3}
              className="w-full p-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00] resize-none"
              required
            />
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
            >
              Simpan ke localStorage
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
