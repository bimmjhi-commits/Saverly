import { ActivityLogEntity, SavedMessageEntity } from '../types/saverly';

const MESSAGES_KEY = 'saverly_saved_messages';
const LOGS_KEY = 'saverly_activity_logs';

function isValidWhatsAppMessage(m: SavedMessageEntity): boolean {
  if (m.packageName !== 'com.whatsapp' && m.packageName !== 'com.whatsapp.w4b') {
    return false;
  }
  const cleanSender = (m.sender || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/^~/, '')
    .trim()
    .toLowerCase();
  if (
    cleanSender === 'anda' ||
    cleanSender === 'you' ||
    cleanSender === 'me' ||
    cleanSender === 'saya' ||
    cleanSender === 'anda (auto response)'
  ) {
    return false;
  }
  return true;
}

export function loadMessages(): SavedMessageEntity[] {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedMessageEntity[];
    if (!Array.isArray(parsed)) return [];
    return sortMessages(parsed.filter(isValidWhatsAppMessage));
  } catch {
    return [];
  }
}

export function persistMessages(messages: SavedMessageEntity[]): SavedMessageEntity[] {
  const sorted = sortMessages(messages.filter(isValidWhatsAppMessage));
  try {
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  return sorted;
}

export function sortMessages(messages: SavedMessageEntity[]): SavedMessageEntity[] {
  return [...messages].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return b.timestamp - a.timestamp;
  });
}

export function loadActivityLogs(): ActivityLogEntity[] {
  try {
    const raw = localStorage.getItem(LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActivityLogEntity[];
    if (!Array.isArray(parsed)) return [];
    return [...parsed].sort((a, b) => b.timestamp - a.timestamp);
  } catch {
    return [];
  }
}

export function persistActivityLogs(logs: ActivityLogEntity[]): ActivityLogEntity[] {
  const sorted = [...logs].sort((a, b) => b.timestamp - a.timestamp);
  try {
    localStorage.setItem(LOGS_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  return sorted;
}

export function findLatestNonDeleted(
  messages: SavedMessageEntity[],
  sender: string,
  conversationTitle: string
): SavedMessageEntity | undefined {
  return [...messages]
    .filter(
      (m) =>
        m.sender === sender &&
        m.conversationTitle === conversationTitle &&
        !m.isDeleted
    )
    .sort((a, b) => b.timestamp - a.timestamp)[0];
}

export function findDuplicateRecent(
  messages: SavedMessageEntity[],
  sender: string,
  text: string,
  sinceTs: number
): SavedMessageEntity | undefined {
  return [...messages]
    .filter((m) => m.sender === sender && m.text === text && m.timestamp >= sinceTs)
    .sort((a, b) => b.timestamp - a.timestamp)[0];
}

export function formatDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
