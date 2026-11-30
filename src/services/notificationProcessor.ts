import {
  ActivityLogEntity,
  AutoResponseHistoryItem,
  SavedMessageEntity,
  SaverlySettingsState,
} from '../types/saverly';
import {
  findDuplicateRecent,
  findLatestNonDeleted,
  formatDateKey,
} from '../data/saverlyDatabase';
import {
  loadAutoResponseCooldowns,
  loadAutoResponseHistory,
  persistAutoResponseHistory,
  saveAutoResponseCooldown,
} from '../data/settingsRepository';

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
  autoReplySent?: AutoResponseHistoryItem;
  alert?: {
    title: string;
    body: string;
  };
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
  if (lowerTitle === 'whatsapp' || lowerTitle === 'whatsapp business') {
    if (
      /^\d+\s+(new\s+)?messages?(\s+from\s+\d+\s+chats?)?$/.test(lowerText) ||
      /^\d+\s+pesan(\s+baru)?(\s+dari\s+\d+\s+chat)?$/.test(lowerText) ||
      lowerText.includes('checking for new messages') ||
      lowerText.includes('memeriksa pesan baru')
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

function parseHhMmToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function isWithinAutoResponseSchedule(
  settings: SaverlySettingsState,
  timestampMs: number
): boolean {
  if (!settings.autoResponseScheduleEnabled) return true;

  const dt = new Date(timestampMs);
  // JS getDay(): 0 = Sun .. 6 = Sat -> convert to 1 = Sen .. 7 = Min
  const jsDay = dt.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  if (!settings.autoResponseDays.includes(isoDay)) {
    return false;
  }

  const nowMin = dt.getHours() * 60 + dt.getMinutes();
  const startMin = parseHhMmToMinutes(settings.autoResponseStartTime);
  const endMin = parseHhMmToMinutes(settings.autoResponseEndTime);

  if (startMin === endMin) return true;
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin <= endMin;
  }
  // Overnight span (e.g. 22:00 - 06:00)
  return nowMin >= startMin || nowMin <= endMin;
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

function looksLikeUnsavedPhoneNumber(sender: string): boolean {
  const trimmed = sender.trim();
  return /^\+?\d[\d\s\-()]{5,}$/.test(trimmed);
}

export function matchesAutoResponseTarget(
  settings: SaverlySettingsState,
  sender: string,
  conversationTitle: string,
  isGroup: boolean
): boolean {
  if (settings.autoResponseTarget === 'ALL') return true;
  if (settings.autoResponseTarget === 'CONTACTS_ONLY') {
    if (isGroup) return false;
    return !looksLikeUnsavedPhoneNumber(sender);
  }
  // SPECIFIC_NUMBERS
  const targets = settings.autoResponseSpecificNumbers;
  if (!targets || targets.length === 0) return false;

  const senderLower = sender.trim().toLowerCase();
  const convLower = conversationTitle.trim().toLowerCase();
  const senderDigits = normalizePhoneDigits(sender);
  const convDigits = normalizePhoneDigits(conversationTitle);

  return targets.some((entry) => {
    const cleanEntry = entry.trim().toLowerCase();
    if (!cleanEntry) return false;
    if (senderLower.includes(cleanEntry) || convLower.includes(cleanEntry)) {
      return true;
    }
    const entryDigits = normalizePhoneDigits(entry);
    if (entryDigits.length >= 6) {
      return (
        senderDigits.endsWith(entryDigits) ||
        entryDigits.endsWith(senderDigits) ||
        convDigits.endsWith(entryDigits)
      );
    }
    return false;
  });
}

export function evaluateAutoResponse(
  incomingText: string,
  sender: string,
  conversationTitle: string,
  isGroup: boolean,
  settings: SaverlySettingsState,
  nowMs: number
): { replyText: string; matchedKeyword?: string } | null {
  if (!settings.autoResponseEnabled) return null;
  if (!isWithinAutoResponseSchedule(settings, nowMs)) return null;
  if (!matchesAutoResponseTarget(settings, sender, conversationTitle, isGroup)) {
    return null;
  }

  const recipientKey = `${conversationTitle.toLowerCase()}__${sender.toLowerCase()}`;
  const cooldowns = loadAutoResponseCooldowns();
  const lastSent = cooldowns[recipientKey] || 0;
  const cooldownMs = settings.autoResponseCooldownMinutes * 60 * 1000;
  if (lastSent > 0 && nowMs - lastSent < cooldownMs) {
    return null;
  }

  const lowerIncoming = incomingText.toLowerCase();
  const matchedRule = (settings.autoResponseRules || []).find(
    (r) =>
      r.active &&
      r.trigger.trim().length > 0 &&
      r.reply.trim().length > 0 &&
      lowerIncoming.includes(r.trigger.trim().toLowerCase())
  );

  if (matchedRule) {
    return {
      replyText: matchedRule.reply.trim(),
      matchedKeyword: matchedRule.trigger.trim(),
    };
  }

  const defaultReply = (settings.autoResponseDefaultReply || '').trim();
  if (defaultReply.length > 0) {
    return {
      replyText: defaultReply,
    };
  }

  return null;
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
  if (
    settings.sourcePackage !== 'all' &&
    settings.sourcePackage !== input.packageName
  ) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  const rawTitle = input.rawTitle.trim();
  const rawText = input.rawText.trim();
  if (!rawTitle || !rawText) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }
  if (isIgnoredPlaceholder(rawTitle, rawText)) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  const convTitle = (input.conversationTitle ?? '')
    .trim()
    .replace(/\s*\(\d+\s+(?:pesan|messages?)\)\s*$/i, '')
    .trim();
  const isGroup =
    Boolean(input.isGroupExtra) ||
    (convTitle.length > 0 && convTitle !== rawTitle) ||
    rawTitle.includes(':');

  if (isGroup && !settings.saveGroupMessages) {
    return { messages: currentMessages, logs: currentLogs, status: 'ignored' };
  }

  let normalizedSender = rawTitle;
  let normalizedConversation = convTitle || rawTitle;
  if (rawTitle.includes(':')) {
    const idx = rawTitle.indexOf(':');
    const before = rawTitle
      .slice(0, idx)
      .trim()
      .replace(/\s*\(\d+\s+(?:pesan|messages?)\)\s*$/i, '')
      .trim();
    const after = rawTitle.slice(idx + 1).trim();
    if (!convTitle && before) {
      normalizedConversation = before;
    }
    normalizedSender = after || normalizedConversation;
  }
  if (!isGroup) {
    normalizedSender = normalizedSender
      .replace(/\s*\(\d+\s+(?:pesan|messages?)\)\s*$/i, '')
      .trim();
    normalizedConversation = normalizedSender;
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

  // Auto Response Logic (schedule + target + cooldown + keyword -> default fallback)
  let autoReplySent: AutoResponseHistoryItem | undefined;
  const evaluatedReply = evaluateAutoResponse(
    rawText,
    normalizedSender,
    normalizedConversation,
    isGroup,
    settings,
    now
  );

  if (evaluatedReply) {
    const recipientKey = `${normalizedConversation.toLowerCase()}__${normalizedSender.toLowerCase()}`;
    saveAutoResponseCooldown(recipientKey, now);

    const replyId =
      nextMessages.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const replyMsg: SavedMessageEntity = {
      id: replyId,
      sender: 'Anda (Auto Response)',
      conversationTitle: normalizedConversation,
      text: evaluatedReply.replyText,
      packageName: input.packageName,
      isGroup,
      isDeleted: false,
      isPinned: false,
      timestamp: now + 200,
      notificationKey: `web_auto_${now}_${replyId}`,
    };
    nextMessages = [replyMsg, ...nextMessages];
    nextLogs = [
      {
        id: logId + 1,
        dateKey,
        actionType: 'auto_response',
        detail: `Auto-response ke ${normalizedSender}: "${evaluatedReply.replyText}"`,
        timestamp: now + 200,
      },
      ...nextLogs,
    ];

    autoReplySent = {
      id: `ar_${now}_${replyId}`,
      recipient: normalizedSender,
      incomingText: rawText,
      replyText: evaluatedReply.replyText,
      matchedKeyword: evaluatedReply.matchedKeyword,
      packageName: input.packageName,
      timestamp: now + 200,
    };
    const existingHist = loadAutoResponseHistory();
    persistAutoResponseHistory([autoReplySent, ...existingHist]);
  }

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
    autoReplySent,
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
