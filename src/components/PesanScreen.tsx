import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Download,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Share2,
  ShieldAlert,
  Sticker,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { LocalMediaItem, SavedMessageEntity } from '../types/saverly';
import {
  exportNativeChatText,
  isNativeAndroid,
  openNativeVideoPlayer,
  shareNativeText,
} from '../services/nativeBridge';
import { saveMediaItemResult, shareMediaItem } from '../utils/mediaStore';
import {
  cleanInvisibleAndCount,
  isAllowedWhatsAppPackage,
  isOwnAccountSender,
  normalizeConversationKey,
  normalizeThreadTitle,
  parseEmbeddedGroupSender,
} from '../services/notificationProcessor';
import { VideoPlayerModal } from './VideoPlayerModal';
import { VideoThumbnail } from './VideoThumbnail';
import { ZoomableImage } from './ZoomableImage';

export { normalizeThreadTitle };

interface PesanScreenProps {
  messages: SavedMessageEntity[];
  mediaItems: LocalMediaItem[];
  mediaPermGranted: boolean;
  highlightedWords: string[];
  onClearConversations: (titles: string[]) => void;
  onDeleteThread: (conversationTitle: string, isGroup: boolean) => void;
  onAttachMessageMedia?: (
    messageId: number,
    mediaPath: string,
    mediaUrl: string,
    mediaType: 'PHOTO' | 'VIDEO' | 'STICKER'
  ) => void;
  onRequestMediaPermission?: () => void;
  onOpenCaptureModal?: () => void;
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
  lastMediaType: 'PHOTO' | 'VIDEO' | 'STICKER' | null;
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

function isStickerPathOrName(value?: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    lower.endsWith('.webp') ||
    lower.includes('.webp?') ||
    lower.includes('whatsapp stickers') ||
    lower.includes('whatsapp business stickers') ||
    lower.includes('.stickers') ||
    lower.includes('/stickers')
  );
}

function isStickerMediaItem(item: LocalMediaItem): boolean {
  if (item.category === 'STICKER') return true;
  if ((item.mimeType || '').toLowerCase().includes('webp')) return true;
  return isStickerPathOrName(item.filePath) || isStickerPathOrName(item.name);
}

function isVideoPathOrName(value?: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.mkv') ||
    lower.endsWith('.3gp') ||
    lower.endsWith('.webm') ||
    lower.includes('.mp4?') ||
    lower.includes('whatsapp video')
  );
}

function isPhotoPathOrName(value?: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.includes('.jpg?') ||
    lower.includes('.jpeg?') ||
    lower.includes('.png?')
  );
}

function detectMessageMediaType(
  msg: SavedMessageEntity
): 'PHOTO' | 'VIDEO' | 'STICKER' | null {
  // Strict extension priority: .webp = STICKER, .mp4/.mkv/.3gp/.webm = VIDEO, .jpg/.jpeg/.png = PHOTO
  if (isStickerPathOrName(msg.mediaPath) || isStickerPathOrName(msg.mediaUrl)) {
    return 'STICKER';
  }
  if (isVideoPathOrName(msg.mediaPath) || isVideoPathOrName(msg.mediaUrl)) {
    return 'VIDEO';
  }
  if (isPhotoPathOrName(msg.mediaPath) || isPhotoPathOrName(msg.mediaUrl)) {
    return 'PHOTO';
  }

  const text = msg.text || '';
  const lower = text.toLowerCase();

  if (
    /stiker|sticker|webp/i.test(lower) ||
    text.includes('🖼️') ||
    text.includes('🏷') ||
    text.includes('💟')
  ) {
    return 'STICKER';
  }

  if (msg.mediaType) return msg.mediaType;

  if (
    /\bvideo\b|mengirim video|memutar video|\.mp4|\.mkv|\.3gp|\.webm/i.test(lower) ||
    text.includes('🎥') ||
    text.includes('📹')
  ) {
    return 'VIDEO';
  }
  if (
    /\bfoto\b|\bimage\b|\bgambar\b|\bphoto\b|mengirim foto|mengirim gambar|\.jpg|\.jpeg|\.png/i.test(lower) ||
    text.includes('📷')
  ) {
    return 'PHOTO';
  }
  return null;
}

function formatDurationLabel(seconds?: number): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function isMediaCaptionPlaceholder(text: string): boolean {
  const cleaned = text
    .replace(/[📷🎥📹🖼️🏷️🏷💟]/g, '')
    .replace(/^\(\d+[:.]\d+\)\s*/, '')
    .trim()
    .toLowerCase();
  return (
    cleaned === '' ||
    cleaned === 'foto' ||
    cleaned === 'photo' ||
    cleaned === 'image' ||
    cleaned === 'gambar' ||
    cleaned === 'mengirim foto' ||
    cleaned === 'mengirim gambar' ||
    cleaned === 'video' ||
    cleaned === 'mengirim video' ||
    cleaned === 'stiker' ||
    cleaned === 'sticker' ||
    cleaned === 'mengirim stiker' ||
    /^\d+\s+(foto|photo|image|video|stiker|sticker)$/i.test(cleaned)
  );
}

const MAX_TIMESTAMP_DIFF_MS = 60 * 1000; // 60 seconds strict tolerance
const STICKER_FALLBACK_DIFF_MS = 15 * 1000;

function resolveMediaMapForThread(
  threadMessages: SavedMessageEntity[],
  mediaItems: LocalMediaItem[]
): Map<number, { media?: LocalMediaItem; type: 'PHOTO' | 'VIDEO' | 'STICKER' | null }> {
  const result = new Map<
    number,
    { media?: LocalMediaItem; type: 'PHOTO' | 'VIDEO' | 'STICKER' | null }
  >();

  // Filter out status items; prioritize SAVERLY copies if present so no duplicates
  const chatMediaCandidates = mediaItems.filter((item) => !item.isStatus);
  const usedIds = new Set<string>();

  for (const msg of threadMessages) {
    const type = detectMessageMediaType(msg);
    if (!type) {
      result.set(msg.id, { type: null });
      continue;
    }

    // 1. Already linked and saved in DB
    if (msg.mediaUrl) {
      const existingItem = chatMediaCandidates.find(
        (item) =>
          item.filePath === msg.mediaPath || item.dataUrl === msg.mediaUrl
      );
      if (existingItem) {
        usedIds.add(existingItem.id);
        const finalType: 'PHOTO' | 'VIDEO' | 'STICKER' =
          isStickerMediaItem(existingItem) ? 'STICKER' : type;
        result.set(msg.id, { media: existingItem, type: finalType });
        continue;
      }
      const fallbackSticker =
        type === 'STICKER' ||
        isStickerPathOrName(msg.mediaPath) ||
        isStickerPathOrName(msg.mediaUrl);
      const resolvedType: 'PHOTO' | 'VIDEO' | 'STICKER' = fallbackSticker
        ? 'STICKER'
        : type;
      result.set(msg.id, {
        media: {
          id: `saved_msg_${msg.id}`,
          name:
            msg.mediaPath?.split('/').pop() ||
            `SAVERLY_${msg.id}.${resolvedType === 'VIDEO' ? 'mp4' : resolvedType === 'STICKER' ? 'webp' : 'jpg'}`,
          dataUrl: msg.mediaUrl,
          filePath: msg.mediaPath,
          mimeType:
            resolvedType === 'VIDEO'
              ? 'video/mp4'
              : resolvedType === 'STICKER'
                ? 'image/webp'
                : 'image/jpeg',
          isVideo: resolvedType === 'VIDEO',
          isStatus: false,
          category: resolvedType,
          sizeBytes: 0,
          lastModifiedMs: msg.timestamp,
        },
        type: resolvedType,
      });
      continue;
    }

    // 2. Timestamp match (max 60 seconds difference), picking closest/newest matching category
    let bestMatch: LocalMediaItem | undefined;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of chatMediaCandidates) {
      if (usedIds.has(item.id)) continue;

      const isItemVideo = item.isVideo || item.category === 'VIDEO';
      const isItemSticker = isStickerMediaItem(item);
      const isItemPhoto =
        !isItemVideo &&
        !isItemSticker &&
        (item.category === 'PHOTO' || item.category === undefined);

      const typeMatches =
        (type === 'PHOTO' && isItemPhoto) ||
        (type === 'VIDEO' && isItemVideo) ||
        (type === 'STICKER' && isItemSticker);
      if (!typeMatches) continue;

      const diff = Math.abs(item.lastModifiedMs - msg.timestamp);
      if (diff > MAX_TIMESTAMP_DIFF_MS) continue;

      const isSavedInSaverly = (item.filePath || '').toLowerCase().includes('/saverly');
      const score = diff - (isSavedInSaverly ? 500 : 0);

      if (score < bestScore) {
        bestScore = score;
        bestMatch = item;
      }
    }

    // If a generic image notification matched no photo, check if a WhatsApp sticker arrived within 15s
    if (!bestMatch && type === 'PHOTO' && !/\.(jpg|jpeg|png)\b/i.test(msg.text || '')) {
      for (const item of chatMediaCandidates) {
        if (usedIds.has(item.id) || !isStickerMediaItem(item)) continue;
        const diff = Math.abs(item.lastModifiedMs - msg.timestamp);
        if (diff <= STICKER_FALLBACK_DIFF_MS && diff < bestScore) {
          bestScore = diff;
          bestMatch = item;
        }
      }
    }

    if (bestMatch) {
      usedIds.add(bestMatch.id);
    }

    const finalType: 'PHOTO' | 'VIDEO' | 'STICKER' =
      bestMatch && isStickerMediaItem(bestMatch) ? 'STICKER' : type;

    result.set(msg.id, { media: bestMatch, type: finalType });
  }

  return result;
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
  mediaPermGranted,
  highlightedWords,
  onClearConversations,
  onDeleteThread,
  onAttachMessageMedia,
  onRequestMediaPermission,
  onOpenCaptureModal,
  onRefresh,
  onShowToast,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'ALL' | 'DELETED'>('ALL');
  const [selectedThreadKey, setSelectedThreadKey] = useState<string | null>(null);
  const [fullscreenMedia, setFullscreenMedia] = useState<LocalMediaItem | null>(null);
  const [savedMediaIds, setSavedMediaIds] = useState<Record<string, boolean>>({});
  const [savingMediaIds, setSavingMediaIds] = useState<Record<string, boolean>>({});
  const [durationsById, setDurationsById] = useState<Record<string, number>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const persistedLinksRef = useRef<Set<number>>(new Set());

  const threads = useMemo(() => {
    const threadMap = new Map<string, ConversationThread>();
    const seenMsgKeysByThread = new Map<string, Set<string>>();

    for (const rawMsg of messages) {
      // 3. FILTER HANYA WHATSAPP
      if (!isAllowedWhatsAppPackage(rawMsg.packageName)) continue;

      // 4. FILTER PESAN KELUAR (VERSI AMAN - cek pengirim saja, bukan isi pesan)
      if (isOwnAccountSender(rawMsg.sender)) continue;

      // Parse embedded "~Fahmi: N11" if message text includes group member prefix
      const embedded = parseEmbeddedGroupSender(rawMsg.text || '');
      const effectiveSender = embedded
        ? embedded.sender
        : cleanInvisibleAndCount(rawMsg.sender || 'Kontak');
      const effectiveText = embedded ? embedded.body : rawMsg.text;

      if (isOwnAccountSender(effectiveSender)) continue;

      const rawConvTitle = normalizeThreadTitle(
        rawMsg.conversationTitle || rawMsg.sender || 'Kontak'
      );
      const effectiveIsGroup = Boolean(rawMsg.isGroup || embedded);
      const threadKey = normalizeConversationKey(rawConvTitle) || 'kontak';

      const normalizedMsg: SavedMessageEntity = {
        ...rawMsg,
        sender: effectiveSender,
        conversationTitle: rawConvTitle || 'Kontak',
        text: effectiveText,
        isGroup: effectiveIsGroup,
      };

      const dedupMsgKey = `${normalizedMsg.id}_${normalizedMsg.timestamp}_${normalizedMsg.notificationKey}`;
      let seenSet = seenMsgKeysByThread.get(threadKey);
      if (!seenSet) {
        seenSet = new Set<string>();
        seenMsgKeysByThread.set(threadKey, seenSet);
      }
      if (seenSet.has(dedupMsgKey)) continue;
      seenSet.add(dedupMsgKey);

      const mediaType = detectMessageMediaType(normalizedMsg);
      const displayPreview =
        mediaType === 'STICKER' && isMediaCaptionPlaceholder(normalizedMsg.text)
          ? '🏷️ Mengirim stiker'
          : mediaType === 'PHOTO' && isMediaCaptionPlaceholder(normalizedMsg.text)
            ? '📷 Mengirim foto'
            : mediaType === 'VIDEO' && isMediaCaptionPlaceholder(normalizedMsg.text)
              ? '🎥 Mengirim video'
              : normalizedMsg.text;

      const existing = threadMap.get(threadKey);
      if (!existing) {
        threadMap.set(threadKey, {
          threadKey,
          conversationTitle: rawConvTitle || 'Kontak',
          isGroup: effectiveIsGroup,
          lastMessage: displayPreview,
          lastSender: normalizedMsg.sender,
          count: 1,
          timestamp: normalizedMsg.timestamp,
          isDeleted: Boolean(normalizedMsg.isDeleted),
          isMedia: mediaType !== null,
          lastMediaType: mediaType,
          avatarUrl:
            normalizedMsg.avatarUrl && normalizedMsg.avatarUrl.trim().length > 0
              ? normalizedMsg.avatarUrl
              : undefined,
          messages: [normalizedMsg],
        });
      } else {
        existing.messages.push(normalizedMsg);
        existing.count = existing.messages.length;
        if (effectiveIsGroup) {
          existing.isGroup = true;
        }
        if (normalizedMsg.isDeleted) {
          existing.isDeleted = true;
        }
        if (normalizedMsg.timestamp >= existing.timestamp) {
          existing.timestamp = normalizedMsg.timestamp;
          existing.lastMessage = displayPreview;
          existing.lastSender = normalizedMsg.sender;
          existing.isMedia = mediaType !== null;
          existing.lastMediaType = mediaType;
          if (rawConvTitle) {
            existing.conversationTitle = rawConvTitle;
          }
          if (normalizedMsg.avatarUrl && normalizedMsg.avatarUrl.trim().length > 0) {
            existing.avatarUrl = normalizedMsg.avatarUrl;
          }
        } else if (
          !existing.avatarUrl &&
          normalizedMsg.avatarUrl &&
          normalizedMsg.avatarUrl.trim().length > 0
        ) {
          existing.avatarUrl = normalizedMsg.avatarUrl;
        }
      }
    }

    const list = Array.from(threadMap.values());
    for (const thread of list) {
      thread.messages.sort((a, b) => a.timestamp - b.timestamp);
    }

    // 5. SORTING: urutkan daftar dari yang paling baru secara otomatis
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [messages]);

  const selectedThread = useMemo(() => {
    if (!selectedThreadKey) return null;
    return threads.find((t) => t.threadKey === selectedThreadKey) || null;
  }, [threads, selectedThreadKey]);

  const resolvedThreadMedia = useMemo(() => {
    if (!selectedThread) {
      return new Map<
        number,
        { media?: LocalMediaItem; type: 'PHOTO' | 'VIDEO' | 'STICKER' | null }
      >();
    }
    return resolveMediaMapForThread(selectedThread.messages, mediaItems);
  }, [selectedThread, mediaItems]);

  const hasUnresolvedMedia = useMemo(() => {
    for (const entry of resolvedThreadMedia.values()) {
      if (entry.type && !entry.media) return true;
    }
    return false;
  }, [resolvedThreadMedia]);

  // Persist newly matched message-to-media links (and auto-correct sticker mediaType) in local DB
  useEffect(() => {
    if (!selectedThread || !onAttachMessageMedia) return;
    for (const msg of selectedThread.messages) {
      const resolved = resolvedThreadMedia.get(msg.id);
      if (!resolved?.media || !resolved.type) continue;
      const needsUpdate = !msg.mediaUrl || msg.mediaType !== resolved.type;
      const cacheKey = `${msg.id}_${resolved.type}`;
      if (!needsUpdate || persistedLinksRef.current.has(msg.id) && msg.mediaType === resolved.type) {
        continue;
      }
      if (persistedLinksRef.current.has(msg.id) && !needsUpdate) continue;
      void cacheKey;
      persistedLinksRef.current.add(msg.id);
      onAttachMessageMedia(
        msg.id,
        resolved.media.filePath || resolved.media.dataUrl,
        resolved.media.dataUrl,
        resolved.type
      );
    }
  }, [selectedThread, resolvedThreadMedia, onAttachMessageMedia]);

  // Refresh media immediately when opening a conversation thread
  useEffect(() => {
    if (!selectedThreadKey) return;
    onRefresh();
  }, [selectedThreadKey, onRefresh]);

  // Auto-refresh every 2.5 seconds while viewing a chat with unresolved media
  useEffect(() => {
    if (!selectedThread || !hasUnresolvedMedia) return;
    const intervalId = window.setInterval(() => {
      onRefresh();
    }, 2500);
    return () => window.clearInterval(intervalId);
  }, [selectedThread, hasUnresolvedMedia, onRefresh]);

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

  const handleOpenWhatsApp = () => {
    try {
      window.location.href = 'whatsapp://';
    } catch {
      // Ignore fallback when not on mobile browser
    }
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

  const handleOpenVideoPlayer = async (media: LocalMediaItem) => {
    const targetPath = media.filePath || media.dataUrl;
    if (!targetPath) {
      onShowToast('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
      return;
    }
    if (isNativeAndroid()) {
      const opened = await openNativeVideoPlayer(targetPath, media.name);
      if (opened) return;
    }
    setFullscreenMedia(media);
  };

  const handleSaveThreadMedia = async (
    e: React.MouseEvent | null,
    media: LocalMediaItem,
    mediaType: 'PHOTO' | 'VIDEO' | 'STICKER'
  ) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (savingMediaIds[media.id]) return;
    setSavingMediaIds((prev) => ({ ...prev, [media.id]: true }));
    try {
      const folder =
        mediaType === 'STICKER'
          ? 'SAVERLY/Stickers'
          : mediaType === 'VIDEO'
            ? 'SAVERLY/Video'
            : 'SAVERLY/Foto';
      const res = await saveMediaItemResult(media, folder);
      if (res.ok) {
        setSavedMediaIds((prev) => ({ ...prev, [media.id]: true }));
        onShowToast('Berhasil disimpan');
      } else {
        onShowToast(res.message);
      }
    } finally {
      setSavingMediaIds((prev) => ({ ...prev, [media.id]: false }));
    }
  };

  const handleSaveAllThreadMedia = async (thread: ConversationThread) => {
    let savedCount = 0;
    const seenMediaIds = new Set<string>();
    for (const m of thread.messages) {
      const match = resolvedThreadMedia.get(m.id);
      if (match?.media && !seenMediaIds.has(match.media.id)) {
        seenMediaIds.add(match.media.id);
        try {
          const folder =
            match.type === 'STICKER'
              ? 'SAVERLY/Stickers'
              : match.type === 'VIDEO'
                ? 'SAVERLY/Video'
                : 'SAVERLY/Foto';
          const res = await saveMediaItemResult(match.media, folder);
          if (res.ok) {
            setSavedMediaIds((prev) => ({ ...prev, [match.media!.id]: true }));
            savedCount++;
          }
        } catch {
          // ignore individual error
        }
      }
    }
    if (savedCount > 0) {
      onShowToast(`Berhasil menyimpan ${savedCount} file`);
    } else {
      onShowToast('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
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

        {/* Permission Notice Banner if media permission denied while thread has media */}
        {!mediaPermGranted && hasUnresolvedMedia && (
          <div className="rounded-[14px] bg-[#121212] border border-[#FF6B00]/40 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldAlert className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <p className="text-xs text-[#CCCCCC] leading-snug">
                Izinkan akses foto &amp; media perangkat untuk menampilkan foto WhatsApp secara otomatis.
              </p>
            </div>
            {onRequestMediaPermission && (
              <button
                type="button"
                onClick={onRequestMediaPermission}
                className="h-8 px-3 rounded-lg bg-white text-black text-[11px] font-bold hover:bg-neutral-200 cursor-pointer shrink-0 whitespace-nowrap"
              >
                Beri Izin
              </button>
            )}
          </div>
        )}

        {/* Message Bubbles (oldest -> newest) */}
        <div className="flex-1 rounded-[16px] bg-[#050505] border border-[#1E1E1E] p-3 space-y-2.5">
          {selectedThread.messages.map((msg) => {
            const timeStr = formatIndonesianTimestamp(msg.timestamp);
            const resolved = resolvedThreadMedia.get(msg.id);
            const media = resolved?.media;
            const mediaType = resolved?.type || null;
            const isSaved = media ? Boolean(savedMediaIds[media.id]) : false;
            const showCaption =
              Boolean(msg.text) && !isMediaCaptionPlaceholder(msg.text);

            return (
              <div
                key={`${msg.id}_${msg.timestamp}_${msg.notificationKey}`}
                className="flex justify-start"
              >
                <div
                  className={`max-w-[85%] md:max-w-[72%] ${
                    mediaType === 'STICKER'
                      ? 'bg-transparent border-none px-1 py-1 shadow-none'
                      : 'px-3.5 py-2.5 rounded-2xl border bg-[#0D0D0D] border-[#222222] rounded-tl-sm'
                  }`}
                >
                  {selectedThread.isGroup &&
                    mediaType !== 'STICKER' && (
                      <p className="text-[11px] font-bold text-[#FF6B00] mb-1 break-words">
                        {msg.sender}
                      </p>
                    )}

                  {/* Media Rendering */}
                  {mediaType === 'PHOTO' && media ? (
                    <div className="space-y-1.5">
                      <div
                        onClick={() => setFullscreenMedia(media)}
                        className="relative rounded-[12px] overflow-hidden bg-[#121212] border border-[#262626] cursor-pointer group"
                      >
                        <img
                          src={media.dataUrl}
                          alt={media.name}
                          loading="lazy"
                          className="w-full h-auto max-h-[320px] object-contain rounded-[12px] bg-black"
                        />
                        <div className="absolute top-2 right-2">
                          <button
                            type="button"
                            disabled={Boolean(savingMediaIds[media.id])}
                            onClick={(e) => void handleSaveThreadMedia(e, media, 'PHOTO')}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-md cursor-pointer ${
                              isSaved
                                ? 'bg-emerald-600 text-white'
                                : 'bg-black/70 backdrop-blur-sm text-white hover:bg-black/90'
                            }`}
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              {savingMediaIds[media.id]
                                ? 'Menyimpan...'
                                : isSaved
                                  ? 'Tersimpan ✓'
                                  : 'Simpan'}
                            </span>
                          </button>
                        </div>
                      </div>
                      {showCaption ? (
                        <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                          {renderHighlightedMessage(msg.text, highlightedWords)}
                        </p>
                      ) : (
                        <p className="text-[12px] text-[#CCCCCC]">
                          📷 Mengirim foto
                        </p>
                      )}
                    </div>
                  ) : mediaType === 'VIDEO' && media ? (
                    <div className="space-y-1.5">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleOpenVideoPlayer(media)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleOpenVideoPlayer(media);
                          }
                        }}
                        className="relative rounded-[12px] overflow-hidden bg-[#141414] border border-[#262626] aspect-video min-w-[220px] cursor-pointer group"
                      >
                        <VideoThumbnail
                          item={media}
                          className="w-full h-full object-cover pointer-events-none"
                          onDurationDetected={(dur) => {
                            if (
                              Number.isFinite(dur) &&
                              dur > 0 &&
                              media.durationSec == null &&
                              durationsById[media.id] == null
                            ) {
                              setDurationsById((prev) => ({
                                ...prev,
                                [media.id]: dur,
                              }));
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
                          <div className="w-10 h-10 rounded-full bg-black/75 border border-white/30 flex items-center justify-center text-white shadow-lg">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </div>
                        {formatDurationLabel(
                          media.durationSec ?? durationsById[media.id]
                        ) && (
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono font-semibold text-white tabular-nums pointer-events-none">
                            {formatDurationLabel(
                              media.durationSec ?? durationsById[media.id]
                            )}
                          </span>
                        )}
                        <div className="absolute top-2 right-2 z-20">
                          <button
                            type="button"
                            disabled={Boolean(savingMediaIds[media.id])}
                            onClick={(e) => void handleSaveThreadMedia(e, media, 'VIDEO')}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-md cursor-pointer transition-colors ${
                              isSaved
                                ? 'bg-emerald-600 text-white'
                                : 'bg-black/75 backdrop-blur-sm text-white hover:bg-black/95'
                            }`}
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              {savingMediaIds[media.id]
                                ? 'Menyimpan...'
                                : isSaved
                                  ? 'Tersimpan ✓'
                                  : 'Simpan'}
                            </span>
                          </button>
                        </div>
                      </div>
                      {showCaption ? (
                        <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                          {renderHighlightedMessage(msg.text, highlightedWords)}
                        </p>
                      ) : (
                        <p className="text-[12px] text-[#CCCCCC]">
                          🎥 Mengirim video
                        </p>
                      )}
                    </div>
                  ) : mediaType === 'STICKER' && media ? (
                    <div className="relative group p-0.5 bg-transparent">
                      {selectedThread.isGroup && (
                        <p className="text-[11px] font-bold text-[#FF6B00] mb-1 break-words">
                          {msg.sender}
                        </p>
                      )}
                      <div
                        onClick={() => setFullscreenMedia(media)}
                        className="w-[152px] h-[152px] sm:w-[172px] sm:h-[172px] max-w-[180px] max-h-[180px] cursor-pointer flex items-center justify-center bg-transparent"
                      >
                        <img
                          src={media.dataUrl}
                          alt={media.name}
                          loading="lazy"
                          className="w-full h-full max-w-[180px] max-h-[180px] object-contain drop-shadow-md bg-transparent"
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="text-[12px] text-[#CCCCCC]">
                          🏷️ Mengirim stiker
                        </p>
                        <button
                          type="button"
                          disabled={Boolean(savingMediaIds[media.id])}
                          onClick={(e) => void handleSaveThreadMedia(e, media, 'STICKER')}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            isSaved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#1A1A1A] border border-[#333333] text-white hover:bg-[#262626]'
                          }`}
                        >
                          <Download className="w-3 h-3" />
                          <span>
                            {savingMediaIds[media.id]
                              ? 'Menyimpan...'
                              : isSaved
                                ? 'Tersimpan ✓'
                                : 'Simpan Stiker'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : mediaType ? (
                    // Media belum terunduh di WhatsApp -> Blurred placeholder + auto refresh
                    <div className="space-y-1.5">
                      {selectedThread.isGroup && mediaType === 'STICKER' && (
                        <p className="text-[11px] font-bold text-[#FF6B00] mb-1 break-words">
                          {msg.sender}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onShowToast('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
                          handleOpenWhatsApp();
                        }}
                        className={`relative rounded-[12px] overflow-hidden border border-[#262626] flex flex-col items-center justify-center gap-2 p-3 text-center cursor-pointer group ${
                          mediaType === 'STICKER'
                            ? 'w-[160px] h-[160px] max-w-[180px] max-h-[180px] bg-transparent'
                            : 'w-52 sm:w-60 h-36 bg-[#141414]'
                        }`}
                      >
                        <div
                          className={`absolute inset-0 backdrop-blur-md ${
                            mediaType === 'STICKER'
                              ? 'bg-white/5'
                              : 'bg-gradient-to-br from-[#262626]/60 via-[#121212]/90 to-[#0A0A0A]'
                          }`}
                        />
                        <div className="relative z-10 w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white/85">
                          {mediaType === 'VIDEO' ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : mediaType === 'STICKER' ? (
                            <Sticker className="w-5 h-5" />
                          ) : (
                            <ImageIcon className="w-5 h-5" />
                          )}
                        </div>
                        <span className="relative z-10 text-[11px] font-medium text-[#BBBBBB] leading-snug">
                          {mediaType === 'VIDEO'
                            ? 'Video belum diunduh - Buka WhatsApp untuk mengunduh'
                            : mediaType === 'STICKER'
                              ? 'Stiker - Buka WhatsApp untuk mengunduh'
                              : 'Foto - Buka WhatsApp untuk mengunduh'}
                        </span>
                      </button>
                      {mediaType === 'STICKER' ? (
                        <p className="text-[12px] text-[#CCCCCC]">
                          🏷️ Mengirim stiker
                        </p>
                      ) : showCaption ? (
                        <p className="text-[13px] text-white leading-relaxed whitespace-pre-wrap break-words">
                          {renderHighlightedMessage(msg.text, highlightedWords)}
                        </p>
                      ) : mediaType === 'PHOTO' ? (
                        <p className="text-[12px] text-[#CCCCCC]">
                          📷 Mengirim foto
                        </p>
                      ) : mediaType === 'VIDEO' ? (
                        <p className="text-[12px] text-[#CCCCCC]">
                          🎥 Mengirim video
                        </p>
                      ) : null}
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
          <div className="flex items-center gap-2">
            {onOpenCaptureModal && (
              <button
                type="button"
                onClick={onOpenCaptureModal}
                aria-label="Impor Chat"
                title="Impor chat .txt"
                className="h-10 px-3 rounded-full bg-[#0A0A0A] border border-[#222222] flex items-center gap-1.5 text-xs font-semibold text-[#CCCCCC] hover:text-white cursor-pointer shrink-0"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Impor .txt</span>
              </button>
            )}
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
            const showSenderPrefix =
              item.isGroup &&
              item.lastSender.trim().length > 0 &&
              normalizeConversationKey(item.lastSender) !== item.threadKey;
            const previewText = showSenderPrefix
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
                      item.lastMediaType === 'STICKER' ? (
                        <Sticker className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                      ) : item.lastMediaType === 'VIDEO' ? (
                        <Video className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                      )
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
        <div
          className={`fixed inset-0 z-50 flex flex-col justify-between p-4 ${
            isStickerMediaItem(fullscreenMedia)
              ? 'bg-black/85 backdrop-blur-md'
              : 'bg-black/95'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#222222] pb-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {fullscreenMedia.name}
              </p>
              <p className="text-[11px] font-mono text-[#888888]">
                {formatIndonesianTimestamp(fullscreenMedia.lastModifiedMs)}
                {fullscreenMedia.sizeBytes > 0
                  ? ` · ${Math.round(fullscreenMedia.sizeBytes / 1024)} KB`
                  : ''}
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
            <ZoomableImage
              src={fullscreenMedia.dataUrl}
              alt={fullscreenMedia.name}
              transparent={isStickerMediaItem(fullscreenMedia)}
            />
          </div>

          <div className="w-full max-w-lg mx-auto grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={Boolean(savingMediaIds[fullscreenMedia.id])}
              onClick={(e) =>
                void handleSaveThreadMedia(
                  e,
                  fullscreenMedia,
                  isStickerMediaItem(fullscreenMedia) ? 'STICKER' : 'PHOTO'
                )
              }
              className={`h-12 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg whitespace-nowrap transition-colors ${
                savedMediaIds[fullscreenMedia.id]
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>
                {savingMediaIds[fullscreenMedia.id]
                  ? 'MENYIMPAN...'
                  : savedMediaIds[fullscreenMedia.id]
                    ? 'TERSIMPAN ✓'
                    : isStickerMediaItem(fullscreenMedia)
                      ? 'SIMPAN STIKER'
                      : 'SIMPAN'}
              </span>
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
