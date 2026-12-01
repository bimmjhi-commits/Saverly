import {
  ActivityLogEntity,
  SavedMessageEntity,
  SaverlySettingsState,
} from '../types/saverly';
import {
  findDuplicateRecent,
  findLatestNonDeleted,
  formatDateKey,
} from '../data/saverlyDatabase';

export interface NotificationPayloadInput {
  rawTitle: string;
  rawText: string;
  packageName: 'com.whatsapp' | 'com.whatsapp.w4b';
  conversationTitle?: string;
  isGroupExtra?: boolean;
  postTimeMs?: number;
}

export interface ProcessNotificationResult {
  messages: SavedMessageEntity[];
  logs: ActivityLogEntity[];
  status: 'saved' | 'marked_deleted' | 'ignored';
  alert?: {
    title: string;
    body: string;
  };
}

export function cleanInvisibleAndCount(raw: string): string {
  return (raw || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/\s*\(\d+\s+(?:pesan|messages?)\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeThreadTitle(raw: string): string {
  const cleaned = cleanInvisibleAndCount(raw);
  const colonTildeMatch = cleaned.match(/^(.+?):\s*~.+$/);
  if (colonTildeMatch && colonTildeMatch[1]?.trim()) {
    return colonTildeMatch[1].trim();
  }
  return cleaned;
}

export function normalizeConversationKey(raw: string): string {
  const cleaned = normalizeThreadTitle(raw);
  if (!cleaned) return '';
  const noEmoji = cleaned
    .replace(
      /[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0E\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]/gu,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  const base = noEmoji.length > 0 ? noEmoji : cleaned;
  return base.toLowerCase().trim();
}

export function isAllowedWhatsAppPackage(packageName?: string): boolean {
  return packageName === 'com.whatsapp' || packageName === 'com.whatsapp.w4b';
}

export function isOwnAccountSender(sender?: string): boolean {
  if (!sender) return false;
  let clean = cleanInvisibleAndCount(sender);
  if (clean.startsWith('~')) {
    clean = clean.slice(1).trim();
  }
  const lower = clean.toLowerCase();
  return (
    lower === 'anda' ||
    lower === 'you' ||
    lower === 'me' ||
    lower === 'saya' ||
    lower === 'anda (auto response)'
  );
}

export function parseEmbeddedGroupSender(
  text: string
): { sender: string; body: string } | null {
  const cleaned = cleanInvisibleAndCount(text);
  const match = cleaned.match(/^~([^:\r\n]{1,60}):\s*([\s\S]+)$/);
  if (!match) return null;
  const senderName = cleanInvisibleAndCount(match[1]);
  const body = match[2].trim();
  if (!senderName || /^https?:\/\//i.test(senderName) || !body) {
    return null;
  }
  return { sender: `~${senderName}`, body };
}

export function isDeletedNotificationText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('pesan ini telah dihapus') ||
    lower.includes('this message was deleted') ||
    lower.includes('you deleted this message') ||
    lower.includes('anda menghapus pesan ini')
  );
}

export function isIgnoredPlaceholder(title: string, text: string): boolean {
  const lowerText = text.toLowerCase();
  const lowerTitle = title.toLowerCase();
  if (
    lowerTitle === 'whatsapp' ||
    lowerTitle === 'whatsapp business' ||
    lowerTitle === 'whatsapp web'
  ) {
    if (
      /^\d+\s+(new\s+)?messages?(\s+from\s+\d+\s+chats?)?$/.test(lowerText) ||
      /^\d+\s+pesan(\s+baru)?(\s+dari\s+\d+\s+chat)?$/.test(lowerText) ||
      lowerText.includes('checking for new messages') ||
      lowerText.includes('memeriksa pesan baru') ||
      lowerText.includes('backing up') ||
      lowerText.includes('mencadangkan') ||
      lowerText.includes('cadangan') ||
      lowerText.includes('restoring') ||
      lowerText.includes('memulihkan') ||
      lowerText.includes('currently active') ||
      lowerText.includes('sedang aktif') ||
      lowerText.includes('perangkat tertaut') ||
      lowerText.includes('linked devices')
    ) {
      return true;
    }
  }
  return false;
}

export function playKeywordAlertSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function triggerKeywordVibration(enabled: boolean): void {
  if (!enabled) return;
  try {
    if (
      typeof window !== 'undefined' &&
      window.navigator &&
      typeof window.navigator.vibrate === 'function'
    ) {
      window.navigator.vibrate([200, 100, 200, 100, 400, 200, 400]);
    }
  } catch {
    // Ignore vibration restrictions
  }
}

export function processNotificationEvent(
  input: NotificationPayloadInput,
  currentMessages: SavedMessageEntity[],
  currentLogs: ActivityLogEntity[],
  settings: SaverlySettingsState
): ProcessNotificationResult {
  if (!settings.listenerEnabled || !settings.saveMessages) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }
  if (!isAllowedWhatsAppPackage(input.packageName)) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }
  if (
    settings.sourcePackage !== 'all' &&
    settings.sourcePackage !== input.packageName
  ) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  const rawTitle = cleanInvisibleAndCount(input.rawTitle);
  let rawText = cleanInvisibleAndCount(input.rawText);
  if (!rawTitle || !rawText) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }
  if (isIgnoredPlaceholder(rawTitle, rawText)) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  const convTitle = normalizeThreadTitle(input.conversationTitle ?? '');
  let isGroup =
    Boolean(input.isGroupExtra) ||
    (convTitle.length > 0 &&
      normalizeConversationKey(convTitle) !== normalizeConversationKey(rawTitle)) ||
    rawTitle.includes(':');

  let normalizedSender = rawTitle;
  let normalizedConversation = convTitle || normalizeThreadTitle(rawTitle);
  if (rawTitle.includes(':')) {
    const idx = rawTitle.indexOf(':');
    const before = normalizeThreadTitle(rawTitle.slice(0, idx));
    const after = cleanInvisibleAndCount(rawTitle.slice(idx + 1));
    const isSameAsConv =
      convTitle.length > 0 &&
      normalizeConversationKey(convTitle) === normalizeConversationKey(rawTitle) &&
      !after.startsWith('~');
    if (before && !isSameAsConv) {
      if (!convTitle) {
        normalizedConversation = before;
      }
      normalizedSender = after || normalizedConversation;
      isGroup = true;
    }
  }

  const embedded = parseEmbeddedGroupSender(rawText);
  if (embedded) {
    isGroup = true;
    normalizedConversation = convTitle || normalizeThreadTitle(rawTitle);
    normalizedSender = embedded.sender;
    rawText = embedded.body;
  }

  if (!isGroup) {
    normalizedSender = normalizeThreadTitle(normalizedSender);
    normalizedConversation = normalizedSender;
  } else if (!normalizedConversation) {
    normalizedConversation = normalizeThreadTitle(normalizedSender);
  }

  if (isGroup && !settings.saveGroupMessages) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  if (isOwnAccountSender(normalizedSender) || isOwnAccountSender(rawTitle)) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  const now =
    input.postTimeMs && input.postTimeMs > 0 ? input.postTimeMs : Date.now();
  const dateKey = formatDateKey(now);

  let nextMessages = [...currentMessages];
  let nextLogs = [...currentLogs];

  if (settings.autoDeleteOld) {
    const cutoff = now - settings.autoDeleteDays * 24 * 60 * 60 * 1000;
    nextMessages = nextMessages.filter((m) => m.timestamp >= cutoff);
  }

  if (isDeletedNotificationText(rawText)) {
    const existing = findLatestNonDeleted(
      nextMessages,
      normalizedSender,
      normalizedConversation
    );
    if (!existing) {
      return { messages: nextMessages, logs: nextLogs, status: 'ignored' };
    }
    nextMessages = nextMessages.map((m) =>
      m.id === existing.id ? { ...m, isDeleted: true } : m
    );
    nextLogs = [
      {
        id: now + Math.floor(Math.random() * 1000),
        dateKey,
        actionType: 'dihapus',
        detail: `Pesan dari ${normalizedSender} dihapus`,
        timestamp: now,
      },
      ...nextLogs,
    ];
    return {
      messages: nextMessages,
      logs: nextLogs,
      status: 'marked_deleted',
      alert: {
        title: 'Pesan Dihapus Terdeteksi',
        body: `${normalizedSender}: ${existing.text}`,
      },
    };
  }

  const dup = findDuplicateRecent(
    nextMessages,
    normalizedSender,
    rawText,
    now - 3000
  );
  if (dup) {
    return { messages: nextMessages, logs: nextLogs, status: 'ignored' };
  }

  const newId =
    nextMessages.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const newMsg: SavedMessageEntity = {
    id: newId,
    sender: normalizedSender,
    conversationTitle: normalizedConversation,
    text: rawText,
    packageName: input.packageName,
    isGroup,
    isDeleted: false,
    isPinned: false,
    timestamp: now,
    notificationKey: `web_${now}_${newId}`,
  };
  nextMessages = [newMsg, ...nextMessages];

  const logId =
    nextLogs.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  nextLogs = [
    {
      id: logId,
      dateKey,
      actionType: 'pesan',
      detail: `Pesan tersimpan dari ${normalizedSender}`,
      timestamp: now,
    },
    ...nextLogs,
  ];

  const matchedKeyword = settings.keywordNotifications.find(
    (kw) =>
      kw.trim().length > 0 &&
      rawText.toLowerCase().includes(kw.toLowerCase())
  );

  if (matchedKeyword) {
    playKeywordAlertSound();
    if (settings.keywordVibrationEnabled) {
      triggerKeywordVibration(true);
    }
  }

  return {
    messages: nextMessages,
    logs: nextLogs,
    status: 'saved',
    alert: matchedKeyword
      ? {
          title: `Kata Kunci: ${matchedKeyword}`,
          body: `${normalizedSender}: ${rawText}`,
        }
      : undefined,
  };
}

export function parseWhatsAppChatExport(
  content: string,
  packageName: 'com.whatsapp' | 'com.whatsapp.w4b'
): NotificationPayloadInput[] {
  const lines = content.split(/\r?\n/);
  const results: NotificationPayloadInput[] = [];
  const linePattern =
    /^(?:\[?(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[APMapm]{2})?)\]?\s*-?\s*)([^:]+):\s*(.+)$/;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const match = trimmed.match(linePattern);
    if (match) {
      const [, dateStr, timeStr, sender, text] = match;
      const parsedTs = parseExportTimestamp(dateStr, timeStr);
      results.push({
        rawTitle: sender.trim(),
        rawText: text.trim(),
        packageName,
        conversationTitle: sender.trim(),
        postTimeMs: parsedTs,
      });
    } else if (results.length > 0) {
      const prev = results[results.length - 1];
      prev.rawText = `${prev.rawText}\n${trimmed}`;
    }
  }
  return results;
}

function parseExportTimestamp(dateStr: string, timeStr: string): number {
  const dateParts = dateStr.split('/').map((n) => parseInt(n, 10));
  if (dateParts.length !== 3 || dateParts.some(Number.isNaN)) {
    return Date.now();
  }
  const [day, month, rawYear] = dateParts;
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  const cleanTime = timeStr.replace(/\./g, ':').replace(/\s?[APMapm]{2}$/, '');
  const timeParts = cleanTime.split(':').map((n) => parseInt(n, 10));
  let hours = timeParts[0] || 0;
  const mins = timeParts[1] || 0;
  const secs = timeParts[2] || 0;
  if (/pm$/i.test(timeStr) && hours < 12) hours += 12;
  if (/am$/i.test(timeStr) && hours === 12) hours = 0;
  const dt = new Date(year, month - 1, day, hours, mins, secs);
  return Number.isNaN(dt.getTime()) ? Date.now() : dt.getTime();
}

export function triggerWebNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore
    }
  }
}
