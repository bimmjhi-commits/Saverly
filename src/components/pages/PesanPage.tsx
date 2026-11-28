import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Trash2,
  User,
  Sparkles,
  Camera,
  X,
  Plus,
  RotateCcw,
  Send,
} from 'lucide-react';
import { ChatThread } from '../../types';

interface PesanPageProps {
  chats: ChatThread[];
  highlightedWords: string[];
  initialFilterDeleted?: boolean;
  focusSearchTrigger?: number;
  onMarkMessageDeleted: (chatId: string, msgId: string) => void;
  onAddMessage: (chatId: string, text: string) => void;
  onAddNewChat: (name: string, message: string) => void;
  onDeleteChat: (chatId: string) => void;
  onClearAllDeleted: () => void;
}

type ChatFilter = 'semua' | 'dihapus';

export const PesanPage: React.FC<PesanPageProps> = ({
  chats,
  highlightedWords,
  initialFilterDeleted = false,
  focusSearchTrigger = 0,
  onMarkMessageDeleted,
  onAddMessage,
  onAddNewChat,
  onDeleteChat,
  onClearAllDeleted,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>(
    initialFilterDeleted ? 'dihapus' : 'semua'
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [newMsgText, setNewMsgText] = useState('');
  const [showNewChatForm, setShowNewChatForm] = useState(false);
  const [newSender, setNewSender] = useState('');
  const [newFirstMsg, setNewFirstMsg] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialFilterDeleted) {
      setFilter('dihapus');
    }
  }, [initialFilterDeleted]);

  useEffect(() => {
    if (focusSearchTrigger > 0) {
      searchInputRef.current?.focus();
    }
  }, [focusSearchTrigger]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((chat) => {
      const hasDeleted = chat.messages.some((m) => m.deleted);
      if (filter === 'dihapus' && !hasDeleted) return false;
      if (!q) return true;
      const nameMatch = chat.name.toLowerCase().includes(q);
      const msgMatch = chat.messages.some((m) => m.text.toLowerCase().includes(q));
      return nameMatch || msgMatch;
    });
  }, [chats, filter, query]);

  const renderHighlightedText = (text: string) => {
    const cleanWords = highlightedWords.map((w) => w.trim()).filter(Boolean);
    if (cleanWords.length === 0) return text;
    const escaped = cleanWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, idx) => {
      const isMatch = cleanWords.some((w) => w.toLowerCase() === part.toLowerCase());
      if (isMatch) {
        return (
          <span key={idx} className="text-[#FF6B00] font-semibold">
            {part}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const renderAvatar = (chat: ChatThread) => {
    if (chat.avatarType === 'photo' && chat.avatarImage) {
      return (
        <img
          src={chat.avatarImage}
          alt={chat.name}
          referrerPolicy="no-referrer"
          className="w-11 h-11 rounded-full object-cover border border-[#2A2A2A] shrink-0"
        />
      );
    }
    if (chat.avatarType === 'brand') {
      return (
        <div className="w-11 h-11 rounded-full bg-white text-black font-bold text-xs flex items-center justify-center shrink-0">
          {chat.initials}
        </div>
      );
    }
    if (chat.avatarType === 'ai') {
      return (
        <div className="w-11 h-11 rounded-full bg-[#1C1C1C] border border-[#FF6B00]/50 text-[#FF6B00] flex items-center justify-center shrink-0">
          <Sparkles size={18} />
        </div>
      );
    }
    return (
      <div className="w-11 h-11 rounded-full bg-[#1E1E1E] border border-[#2C2C2C] text-white flex items-center justify-center shrink-0">
        <User size={18} />
      </div>
    );
  };

  return (
    <div className="pb-8 space-y-4">
      {/* Header */}
      <div className="pt-1 flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono tracking-[0.22em] text-[#888888] uppercase">
            PESAN MASUK
          </div>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white leading-tight">
            Pesan
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewChatForm(true)}
            aria-label="Tambah pesan masuk"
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
          placeholder="Cari pesan atau nama..."
          className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#141414] border border-[#222222] focus:border-[#FF6B00] focus:outline-none text-sm text-white placeholder:text-[#666666] transition-colors"
        />
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        {(['semua', 'dihapus'] as ChatFilter[]).map((key) => {
          const label = key === 'semua' ? 'Semua' : 'Dihapus';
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

      {/* Chat List */}
      {filteredChats.length === 0 ? (
        <div className="bg-[#141414] border border-[#222222] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-white">
            {filter === 'dihapus'
              ? 'Belum ada pesan terhapus'
              : 'Pesan tidak ditemukan'}
          </p>
          <p className="text-xs text-[#888888] mt-1">
            {filter === 'dihapus'
              ? 'Buka salah satu chat lalu tandai pesan sebagai dihapus untuk menguji pemulihan anti-hapus.'
              : 'Coba kata kunci lain atau buat catatan pesan baru.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredChats.map((chat) => {
            const lastMsg = chat.messages[chat.messages.length - 1];
            const deletedInThread = chat.messages.filter((m) => m.deleted).length;

            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => setActiveChatId(chat.id)}
                className="w-full bg-[#141414] border border-[#222222] hover:border-[#333333] rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-colors"
              >
                {renderAvatar(chat)}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-white truncate">
                      {chat.name}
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
            );
          })}
        </div>
      )}

      {/* Chat Thread Detail Modal */}
      {activeChat && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveChatId(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#141414] border border-[#222222] rounded-t-3xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#222222] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {renderAvatar(activeChat)}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {activeChat.name}
                  </div>
                  <div className="text-[11px] font-mono text-[#888888]">
                    {activeChat.messages.length} pesan · {activeChat.dateLabel}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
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

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 saverly-grid-bg">
              {activeChat.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl p-3 border ${
                    msg.deleted
                      ? 'bg-[#1A1008] border-[#FF6B00]/50'
                      : 'bg-[#141414] border-[#222222]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-white leading-relaxed">
                      {renderHighlightedText(msg.text)}
                    </p>
                    <span className="text-[10px] font-mono text-[#666666] shrink-0 tabular-nums">
                      {msg.time}
                    </span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-[#222222]/80 flex items-center justify-between">
                    <span
                      className={`text-[10px] font-mono uppercase ${
                        msg.deleted ? 'text-[#FF6B00]' : 'text-[#888888]'
                      }`}
                    >
                      {msg.deleted ? 'Pesan ditarik (Tersimpan SAVERLY)' : 'Tersimpan'}
                    </span>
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
              ))}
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
                placeholder="Tambah log pesan baru..."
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
              <h2 className="text-base font-semibold text-white">Catat Pesan Masuk</h2>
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
              placeholder="Nama pengirim (misal: Raka)"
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
              Simpan Pesan
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
