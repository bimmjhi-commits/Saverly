import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Download,
  Image as ImageIcon,
  Play,
  Search,
  Share2,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { LocalMediaItem, SavedMessageEntity } from '../types/saverly';
import {
  exportNativeChatText,
  isNativeAndroid,
  shareNativeText,
} from '../services/nativeBridge';
import { downloadMediaItem, shareMediaItem } from '../utils/mediaStore';
import { VideoPlayerModal } from './VideoPlayerModal';

interface PesanScreenProps {
  messages: SavedMessageEntity[];
  mediaItems: LocalMediaItem[];
  highlightedWords: string[];
  onClearConversations: (titles: string[]) => void;
  onDeleteThread: (conversationTitle: string, isGroup: boolean) => void;
  onRefresh: () => void;
  onShowToast: (msg: string) => void;
}

interface ConversationThread {
  threadKey: string;
  conversationTitle: string;
  isGroup: boolean;
  lastMessage: string;
  lastSender: string;
  count: number;
  timestamp: number;
  isDeleted: boolean;
  isMedia: boolean;
  avatarUrl?: string;
  messages: SavedMessageEntity[];
}

const AVATAR_COLORS = [
  '#C2410C',
  '#B45309',
  '#15803D',
  '#0F766E',
  '#1D4ED8',
  '#6D28D9',
  '#BE185D',
  '#374151',
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function normalizeThreadTitle(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\(\d+\s+(?:pesan|messages?)\)\s*$/i, '')
    .trim();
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

function matchMediaItemForMessage(
  msg: SavedMessageEntity,
  mediaItems: LocalMediaItem[]
): { media?: LocalMediaItem; type: 'PHOTO' | 'VIDEO' | 'STICKER' | null } {
  const lower = msg.text.toLowerCase();
  const isVideoMsg = /video|mp4|mkv|3gp|memutar video|mengirim video/i.test(lower);
  const isStickerMsg = /stiker|sticker|webp/i.test(lower);
  const isPhotoMsg = /foto|image|gambar|photo|mengirim foto|mengirim gambar/i.test(lower);

  if (!isVideoMsg && !isStickerMsg && !isPhotoMsg) {
    return { type: null };
  }

  // Find closest media item within 2 minutes (120,000 ms)
  let bestMatch: LocalMediaItem | undefined;
  let minDiff = 120000;

  for (const item of mediaItems) {
    const diff = Math.abs(item.lastModifiedMs - msg.timestamp);
    if (diff <= minDiff) {
      const isItemVideo = item.isVideo;
      const isItemSticker = item.category === 'STICKER';
      const isItemPhoto = !item.isVideo && item.category !== 'STICKER';

      if (
        (isVideoMsg && isItemVideo) ||
        (isStickerMsg && isItemSticker) ||
        (isPhotoMsg && isItemPhoto) ||
        (!isVideoMsg && !isStickerMsg && !isPhotoMsg)
      ) {
        minDiff = diff;
        bestMatch = item;
      }
    }
  }

  // Fallback: if exact category match wasn't found, find any media within 2 min
  if (!bestMatch) {
    for (const item of mediaItems) {
      const diff = Math.abs(item.lastModifiedMs - msg.timestamp);
      if (diff <= 60000) {
        bestMatch = item;
        break;
      }
    }
  }

  const mediaType: 'PHOTO' | 'VIDEO' | 'STICKER' | null = isVideoMsg
    ? 'VIDEO'
    : isStickerMsg
      ? 'STICKER'
      : isPhotoMsg
        ? 'PHOTO'
        : bestMatch
          ? bestMatch.isVideo
            ? 'VIDEO'
            : bestMatch.category === 'STICKER'
              ? 'STICKER'
              : 'PHOTO'
          : null;

  return { media: bestMatch, type: mediaType };
}

const AvatarCircle: React.FC<{
  title: string;
  avatarUrl?: string;
  sizeClass: string;
  textSizeClass: string;
}> = ({ title, avatarUrl, sizeClass, textSizeClass }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initial = title ? title.charAt(0).toUpperCase() : '?';
  const bgColor = getAvatarColor(title || '?');
  const showPhoto = Boolean(avatarUrl && avatarUrl.trim().length > 0 && !imgFailed);

  return (
    <div
      className={`${sizeClass} rounded-full border border-[#262626] flex items-center justify-center text-white font-bold ${textSizeClass} shrink-0 overflow-hidden`}
      style={showPhoto ? undefined : { backgroundColor: bgColor }}
    >
      {showPhoto ? (
        <img
          src={avatarUrl}
          alt={title}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};

export const PesanScreen: React.FC<PesanScreenProps> = ({
  messages,
  mediaItems,
  highlightedWords,
  onClearConversations,
  onDeleteThread,
  onRefresh,
  onShowToast,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'ALL' | 'DELETED'>('ALL');
  const [selectedThreadKey, setSelectedThreadKey] = useState<string | null>(null);
  const [fullscreenMedia, setFullscreenMedia] = useState<LocalMediaItem | null>(null);
  const [savedMediaIds, setSavedMediaIds] = useState<Record<string, boolean>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const threads = useMemo(() => {
    const map = new Map<string, SavedMessageEntity[]>();
    for (const m of messages) {
      const normalizedTitle = normalizeThreadTitle(
        m.conversationTitle || m.sender || 'Kontak'
      );
      const threadKey = `${m.isGroup ? 'group' : 'dm'}::${normalizedTitle}`;
      if (!map.has(threadKey)) {
        map.set(threadKey, []);
      }
      map.get(threadKey)!.push(m);
    }

    const list: ConversationThread[] = [];
    for (const [threadKey, items] of map.entries()) {
      const sortedNewest = [...items].sort((a, b) => b.timestamp - a.timestamp);
      const sortedOldest = [...items].sort((a, b) => a.timestamp - b.timestamp);
      const latest = sortedNewest[0];
      const normalizedTitle = normalizeThreadTitle(
        latest.conversationTitle || latest.sender || 'Kontak'
      );
      const avatarUrl = sortedNewest.find(
        (item) => item.avatarUrl && item.avatarUrl.trim().length > 0
      )?.avatarUrl;
      const isMedia = /foto|video|media|image|gambar|stiker|sticker/i.test(latest.text);
      const hasDeleted = sortedNewest.some((i) => i.isDeleted);

      list.push({
        threadKey,
        conversationTitle: normalizedTitle,
        isGroup: Boolean(latest.isGroup),
        lastMessage: latest.text,
        lastSender: latest.sender,
        count: sortedNewest.length,
        timestamp: latest.timestamp,
        isDeleted: hasDeleted || latest.isDeleted,
        isMedia,
        avatarUrl,
        messages: sortedOldest,
      });
    }

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [messages]);

  const selectedThread = useMemo(() => {
    if (!selectedThreadKey) return null;
    return threads.find((t) => t.threadKey === selectedThreadKey) || null;
  }, [threads, selectedThreadKey]);

  useEffect(() => {
    if (selectedThread) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [selectedThreadKey, selectedThread?.messages.length]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((c) => {
      const matchesTab = tab === 'ALL' ? true : c.isDeleted;
      const matchesQuery =
        q === '' ||
        c.conversationTitle.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q) ||
        c.messages.some(
          (m) =>
            m.text.toLowerCase().includes(q) ||
            m.sender.toLowerCase().includes(q)
        );
      return matchesTab && matchesQuery;
    });
  }, [threads, tab, query]);

  const buildTranscript = (thread: ConversationThread): string => {
    const header = `${thread.conversationTitle}${thread.isGroup ? ' (Grup)' : ''}\nTotal ${thread.messages.length} pesan\n${'='.repeat(32)}\n\n`;
    const body = thread.messages
      .map((m) => {
        const time = formatIndonesianTimestamp(m.timestamp);
        const deletedTag = m.isDeleted ? ' [DIHAPUS]' : '';
        return `[${time}] ${m.sender}${deletedTag}: ${m.text}`;
      })
      .join('\n');
    return header + body;
  };

  const handleShareThread = async (thread: ConversationThread) => {
    const content = buildTranscript(thread);
    const shareTitle = `Chat ${thread.conversationTitle}`;
    try {
      if (isNativeAndroid()) {
        await shareNativeText(shareTitle, content);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: shareTitle, text: content });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(content);
        onShowToast('Isi chat disalin ke clipboard');
        return;
      }
      onShowToast('Fitur bagikan tidak tersedia di perangkat ini');
    } catch {
      onShowToast('Gagal membagikan percakapan');
    }
  };

  const handleDownloadThread = async (thread: ConversationThread) => {
    const content = buildTranscript(thread);
    const safeBase =
      thread.conversationTitle.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'chat';
    const fileName = `SAVERLY_${safeBase}.txt`;
    try {
      if (isNativeAndroid()) {
        const msg = await exportNativeChatText(fileName, content);
        onShowToast(msg || `Tersimpan di Documents/Saverly/${fileName}`);
        return;
      }
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onShowToast(`Chat diunduh: ${fileName}`);
    } catch {
      onShowToast('Gagal mengunduh percakapan');
    }
  };

  const handleSaveAllThreadMedia = async (thread: ConversationThread) => {
    let savedCount = 0;
    for (const m of thread.messages) {
      const match = matchMediaItemForMessage(m, mediaItems);
      if (match.media) {
        try {
          await downloadMediaItem(match.media);
          setSavedMediaIds((prev) => ({ ...prev, [match.media!.id]: true }));
          savedCount++;
        } catch {
          // ignore individual error
        }
      }
    }
    if (savedCount > 0) {
      onShowToast(`Berhasil menyimpan ${savedCount} media dari ${thread.conversationTitle}`);
    } else {
      onShowToast('Tidak ada file media yang ditemukan untuk disimpan.');
    }
  };

  // Detail Chat / Detail Grup View
  if (selectedThread) {
    return (
      <div className="flex flex-col min-h-[75vh] space-y-3">
        {/* Detail Header */}
        <div className="sticky top-0 z-20 rounded-[16px] bg-[#0A0A0A] border border-[#222222] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSelectedThreadKey(null)}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-white hover:bg-[#1E1E1E] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <AvatarCircle
              title={selectedThread.conversationTitle}
              avatarUrl={selectedThread.avatarUrl}
              sizeClass="w-10 h-10"
              textSizeClass="text-sm"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-bold text-white truncate">
                  {selectedThread.conversationTitle}
                </h2>
                {selectedThread.isGroup && (
                  <Users className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-[#888888] tabular-nums">
                {selectedThread.messages.length} pesan
                {selectedThread.isGroup ? ' • Grup' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleSaveAllThreadMedia(selectedThread)}
              aria-label="Simpan Semua Media"
              title="Simpan Semua Media"
              className="h-9 px-3 rounded-xl bg-white text-black font-bold text-xs flex items-center gap-1 hover:bg-neutral-200 cursor-pointer shadow whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Simpan Semua</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareThread(selectedThread)}
              aria-label="Bagikan chat"
              title="Share"
              className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-[#CCCCCC] hover:text-white hover:border-[#444444] cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadThread(selectedThread)}
              aria-label="Unduh chat"
              title="Download"
              className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-[#CCCCCC] hover:text-white hover:border-[#444444] cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteThread(
                  selectedThread.conversationTitle,
                  selectedThread.isGroup
                );
                setSelectedThreadKey(null);
                onShowToast('Percakapan dihapus');
              }}
              aria-label="Hapus chat"
              title="Hapus"
              className="w-9 h-9 rounded-full bg-[#141414] border border-[#222222] flex items-center justify-center text-[#CCCCCC] hover:text-[#FF6B00] hover:border-[#444444] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Bubbles (oldest -> newest) */}
        <div className="flex-1 rounded-[16px] bg-[#050505] border border-[#1E1E1E] p-3 space-y-3">
          {selectedThread.messages.map((msg) => {
            const isAutoSelf = msg.sender === 'Anda (Auto Response)';
            const timeStr = formatIndonesianTimestamp(msg.timestamp);
            const { media, type: mediaType } = matchMediaItemForMessage(msg, mediaItems);
            const isSaved = media ? Boolean(savedMediaIds[media.id]) : false;

            return (
              <div
                key={`${msg.id}_${msg.timestamp}_${msg.notificationKey}`}
                className={`flex ${isAutoSelf ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] md:max-w-[72%] p-3 rounded-2xl border ${
                    mediaType === 'STICKER'
                      ? 'bg-transparent border-none p-1 shadow-none'
                      : isAutoSelf
                        ? 'bg-[#1A1A1A] border-[#333333] rounded-tr-sm'
                        : 'bg-[#0D0D0D] border-[#222222] rounded-tl-sm'
                  }`}
                >
                  {selectedThread.isGroup && !isAutoSelf && mediaType !== 'STICKER' && (
                    <p className="text-[11px] font-bold text-[#FF6B00] mb-1 break-words">
                      {msg.sender}
                    </p>
                  )}

                  {/* Media Rendering */}
                  {mediaType === 'PHOTO' && media ? (
                    <div className="space-y-1.5">
                      <div
                        onClick={() => setFullscreenMedia(media)}
                        className="relative rounded-xl overflow-hidden bg-[#121212] border border-[#262626] max-h-[320px] cursor-pointer group"
                      >
                        <img
                          src={media.dataUrl}
                          alt={media.name}
                          className="w-full h-auto max-h-[300px] object-cover rounded-xl"
                        />
                        <div className="absolute top-2 right-2">
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const msgRes = await downloadMediaItem(media);
                              setSavedMediaIds((prev) => ({ ...prev, [media.id]: true }));
                              onShowToast(msgRes);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-md ${
                              isSaved ? 'bg-emerald-600 text-white' : 'bg-black/70 backdrop-blur-sm text-white hover:bg-black/90'
                            }`}
                          >
                            <Download className="w-3 h-3" />
                            <span>{isSaved ? 'Tersimpan' : 'Simpan'}</span>
                          </button>
                        </div>
                      </div>
                      {msg.text && (
                        <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                          {renderHighlightedMessage(msg.text, highlightedWords)}
                        </p>
                      )}
                    </div>
                  ) : mediaType === 'VIDEO' && media ? (
                    <div className="space-y-1.5">
                      <div
                        onClick={() => setFullscreenMedia(media)}
                        className="relative rounded-xl overflow-hidden bg-[#121212] border border-[#262626] aspect-video cursor-pointer group"
                      >
                        <video
                          src={media.dataUrl}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                          <div className="w-10 h-10 rounded-full bg-black/75 border border-white/30 flex items-center justify-center text-white">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </div>
                        <div className="absolute top-2 right-2">
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              const msgRes = await downloadMediaItem(media);
                              setSavedMediaIds((prev) => ({ ...prev, [media.id]: true }));
                              onShowToast(msgRes);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-md ${
                              isSaved ? 'bg-emerald-600 text-white' : 'bg-black/70 backdrop-blur-sm text-white hover:bg-black/90'
                            }`}
                          >
                            <Download className="w-3 h-3" />
                            <span>{isSaved ? 'Tersimpan' : 'Simpan'}</span>
                          </button>
                        </div>
                      </div>
                      {msg.text && (
                        <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                          {renderHighlightedMessage(msg.text, highlightedWords)}
                        </p>
                      )}
                    </div>
                  ) : mediaType === 'STICKER' && media ? (
                    <div className="relative group p-1">
                      <div
                        onClick={() => setFullscreenMedia(media)}
                        className="w-36 h-36 md:w-44 md:h-44 cursor-pointer flex items-center justify-center"
                      >
                        <img
                          src={media.dataUrl}
                          alt={media.name}
                          className="w-full h-full object-contain drop-shadow-md"
                        />
                      </div>
                      <div className="absolute bottom-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={async () => {
                            const msgRes = await downloadMediaItem(media);
                            setSavedMediaIds((prev) => ({ ...prev, [media.id]: true }));
                            onShowToast(msgRes);
                          }}
                          className="px-2 py-1 rounded-lg bg-black/80 text-white text-[10px] font-bold flex items-center gap-1 shadow"
                        >
                          <Download className="w-3 h-3" />
                          <span>Simpan</span>
                        </button>
                      </div>
                    </div>
                  ) : mediaType ? (
                    // Media expected but file not found -> Fallback placeholder
                    <div className="rounded-xl bg-[#141414] border border-[#262626] p-3 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#222222] flex items-center justify-center text-[#888888] shrink-0">
                        {mediaType === 'VIDEO' ? <Video className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-white">Ketuk untuk memuat media</p>
                        <p className="text-[10px] text-[#888888]">File belum terpindai di folder</p>
                      </div>
                      <button
                        type="button"
                        onClick={onRefresh}
                        className="h-8 px-2.5 rounded-lg bg-white text-black font-bold text-[10px] hover:bg-neutral-200 cursor-pointer shrink-0"
                      >
                        Refresh
                      </button>
                    </div>
                  ) : (
                    <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                      {renderHighlightedMessage(msg.text, highlightedWords)}
                    </p>
                  )}

                  <div className="mt-1 flex items-center justify-end gap-2">
                    {msg.isDeleted && (
                      <span className="text-[9px] font-mono uppercase tracking-wider text-[#FF6B00] border border-[#FF6B00]/40 px-1.5 py-0.5 rounded">
                        Dihapus
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-[#888888] tabular-nums">
                      {timeStr}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      </div>
    );
  }

  // List View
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
                onClearConversations(
                  filtered.map((c) => c.conversationTitle)
                );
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
            const timeStr = formatIndonesianTimestamp(item.timestamp);
            const previewText = item.isGroup
              ? `${item.lastSender}: ${item.lastMessage}`
              : item.lastMessage;

            return (
              <button
                key={item.threadKey}
                type="button"
                onClick={() => setSelectedThreadKey(item.threadKey)}
                className="w-full text-left rounded-[16px] bg-[#0A0A0A] border border-[#222222] p-3 flex items-start gap-3 hover:border-[#444444] active:scale-[0.995] transition-all cursor-pointer"
              >
                {/* Left: Avatar 52dp */}
                <AvatarCircle
                  title={item.conversationTitle}
                  avatarUrl={item.avatarUrl}
                  sizeClass="w-[52px] h-[52px]"
                  textSizeClass="text-lg"
                />

                {/* Middle: Content */}
                <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-[15px] font-bold text-white truncate">
                        {item.conversationTitle}
                      </p>
                      {item.isGroup && (
                        <Users className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-[#888888] shrink-0">
                      {timeStr}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {item.isMedia && (
                      <Camera className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                    )}
                    <p className="text-[13px] text-white/80 truncate">
                      {renderHighlightedMessage(previewText, highlightedWords)}
                    </p>
                  </div>

                  <p className="text-xs text-[#888888] tabular-nums">
                    {item.count} pesan{item.isGroup ? ' • Grup' : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Media Lightbox */}
      {fullscreenMedia && fullscreenMedia.isVideo && (
        <VideoPlayerModal
          item={fullscreenMedia}
          onClose={() => setFullscreenMedia(null)}
          onShowToast={onShowToast}
        />
      )}

      {fullscreenMedia && !fullscreenMedia.isVideo && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4">
          <div className="flex items-center justify-between border-b border-[#222222] pb-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {fullscreenMedia.name}
              </p>
              <p className="text-[11px] font-mono text-[#888888]">
                {formatIndonesianTimestamp(fullscreenMedia.lastModifiedMs)} · {Math.round(fullscreenMedia.sizeBytes / 1024)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenMedia(null)}
              aria-label="Tutup"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-hidden my-4">
            <img
              src={fullscreenMedia.dataUrl}
              alt={fullscreenMedia.name}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
          </div>

          <div className="w-full max-w-lg mx-auto grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                const msg = await downloadMediaItem(fullscreenMedia);
                setSavedMediaIds((prev) => ({ ...prev, [fullscreenMedia.id]: true }));
                onShowToast(msg);
              }}
              className="h-12 rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-2 hover:bg-neutral-200 cursor-pointer shadow-lg whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>SIMPAN</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await shareMediaItem(fullscreenMedia);
                onShowToast(res.message);
              }}
              className="h-12 rounded-xl bg-[#121212] border border-[#262626] text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#1a1a1a] cursor-pointer shadow-lg whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              <span>BAGIKAN</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PesanScreen;
