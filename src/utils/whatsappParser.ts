import { ChatThread, MessageItem, WhatsAppSource } from '../types';

const LINE_PATTERNS = [
  // Android ID/EN format: 28/11/26, 17.13 - Nama: Pesan (supports AM/PM)
  /^(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:\s?[APap][Mm])?)\s+-\s+([^:]+):\s*(.*)$/,
  // iOS format: [28/11/26, 17:13:07] Nama: Pesan (supports AM/PM)
  /^\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[APap][Mm])?)\]\s+([^:]+):\s*(.*)$/,
];

const DELETED_INDICATORS = [
  'pesan ini telah dihapus',
  'anda telah menghapus pesan ini',
  'this message was deleted',
  'you deleted this message',
];

function detectMonthFirst(lines: string[]): boolean {
  let seenFirstOver12 = false;
  let seenSecondOver12 = false;
  for (const line of lines) {
    for (const pat of LINE_PATTERNS) {
      const m = line.match(pat);
      if (m) {
        const parts = m[1].split('/').map(Number);
        if (parts.length === 3) {
          if (parts[0] > 12) seenFirstOver12 = true;
          if (parts[1] > 12) seenSecondOver12 = true;
        }
        break;
      }
    }
  }
  return !seenFirstOver12 && seenSecondOver12;
}

function parseTimeParts(timeRaw: string): { hh: number; mm: number; display: string } {
  const ampmMatch = timeRaw.match(/([APap][Mm])$/);
  const cleaned = timeRaw.replace(/\s?[APap][Mm]$/, '').replace(/\./g, ':').trim();
  const [hStr, mStr] = cleaned.split(':');
  let hh = Number(hStr) || 0;
  const mm = Number(mStr) || 0;

  if (ampmMatch) {
    const suffix = ampmMatch[1].toUpperCase();
    if (suffix === 'PM' && hh < 12) hh += 12;
    if (suffix === 'AM' && hh === 12) hh = 0;
  }

  const display = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  return { hh, mm, display };
}

function parseDateToTimestamp(
  dateStr: string,
  hh: number,
  mm: number,
  monthFirst: boolean
): number {
  const parts = dateStr.split('/').map(Number);
  if (parts.length === 3) {
    const first = parts[0];
    const second = parts[1];
    const yRaw = parts[2];
    const d = monthFirst ? second : first;
    const m = monthFirst ? first : second;
    const y = yRaw < 100 ? 2000 + yRaw : yRaw;
    const parsed = new Date(y, (m || 1) - 1, d || 1, hh, mm).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'WA'
  );
}

export function parseWhatsAppChatExport(
  rawText: string,
  fileName: string,
  source: WhatsAppSource
): ChatThread[] {
  const lines = rawText.split(/\r?\n/);
  const monthFirst = detectMonthFirst(lines);
  const bySender = new Map<string, MessageItem[]>();
  let lastSender: string | null = null;
  let lastMsg: MessageItem | null = null;

  for (const line of lines) {
    let matched: RegExpMatchArray | null = null;
    for (const pat of LINE_PATTERNS) {
      matched = line.match(pat);
      if (matched) break;
    }

    if (matched) {
      const [, dateStr, timeStr, senderRaw, msgText] = matched;
      const sender = senderRaw.trim();
      const { hh, mm, display } = parseTimeParts(timeStr);
      const lowerMsg = msgText.trim().toLowerCase();
      const isDeleted = DELETED_INDICATORS.some((ind) => lowerMsg.includes(ind));
      const isMedia =
        lowerMsg.includes('<media tidak disertakan>') ||
        lowerMsg.includes('<media omitted>');

      const msg: MessageItem = {
        id: crypto.randomUUID(),
        text: msgText.trim(),
        time: display,
        timestamp: parseDateToTimestamp(dateStr, hh, mm, monthFirst),
        deleted: isDeleted,
        isMediaLabel: isMedia,
      };

      const arr = bySender.get(sender) ?? [];
      arr.push(msg);
      bySender.set(sender, arr);
      lastSender = sender;
      lastMsg = msg;
    } else if (lastSender && lastMsg && line.trim()) {
      lastMsg.text = `${lastMsg.text}\n${line.trim()}`;
    }
  }

  if (bySender.size === 0 && rawText.trim()) {
    const fallbackName =
      fileName.replace(/\.txt$/i, '').replace(/^Chat WhatsApp dengan\s+/i, '').trim() ||
      'Arsip Chat';
    const now = Date.now();
    return [
      {
        id: crypto.randomUUID(),
        name: fallbackName,
        initials: getInitials(fallbackName),
        dateLabel: new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(now)),
        updatedAt: now,
        source,
        messages: rawText
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0)
          .slice(0, 100)
          .map((l) => ({
            id: crypto.randomUUID(),
            text: l.trim(),
            time: new Intl.DateTimeFormat('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })
              .format(new Date(now))
              .replace('.', ':'),
            timestamp: now,
          })),
      },
    ];
  }

  const threads: ChatThread[] = [];
  for (const [sender, messages] of bySender.entries()) {
    const latestTs = messages[messages.length - 1]?.timestamp ?? Date.now();
    threads.push({
      id: crypto.randomUUID(),
      name: sender,
      initials: getInitials(sender),
      dateLabel: new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(latestTs)),
      updatedAt: latestTs,
      source,
      messages,
    });
  }

  return threads.sort((a, b) => b.updatedAt - a.updatedAt);
}
