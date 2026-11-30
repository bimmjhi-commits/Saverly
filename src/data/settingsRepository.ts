import {
  AutoResponseCooldownMinutes,
  AutoResponseHistoryItem,
  AutoResponseTarget,
  AutoSavedStatusRecord,
  AutoSvFolderMode,
  AutoSvMediaType,
  AutoSvQuality,
  LockMethod,
  SaverlySettingsState,
  SourcePackage,
} from '../types/saverly';

const STORAGE_KEY = 'saverly_native_prefs';
const LOCK_HASH_KEY = 'saverly_lock_hash';
const BIOMETRIC_CRED_KEY = 'saverly_biometric_cred_id';
const AUTO_SV_HISTORY_KEY = 'saverly_auto_sv_history_v1';
const AUTO_RESPONSE_HISTORY_KEY = 'saverly_auto_response_history_v1';
const AUTO_RESPONSE_COOLDOWN_KEY = 'saverly_auto_response_cooldowns_v1';

export const DEFAULT_SETTINGS: SaverlySettingsState = {
  sourcePackage: 'all',
  saveMessages: true,
  saveGroupMessages: true,
  foregroundServiceEnabled: false,
  autoDeleteOld: false,
  autoDeleteDays: 30,
  mediaFolderAccess: true,
  highlightedWords: [],
  keywordNotifications: [],
  keywordVibrationEnabled: true,
  stickerSavingEnabled: true,

  autoStatusViewEnabled: true,
  autoSvMediaType: 'BOTH',
  autoSvFolderMode: 'DEFAULT',
  autoSvCustomFolderLabel: '',
  autoSvQuality: 'ORIGINAL',

  autoResponseEnabled: false,
  autoResponseDefaultReply: 'Maaf, saya sedang sibuk, nanti saya balas ya',
  autoResponseTarget: 'ALL',
  autoResponseSpecificNumbers: [],
  autoResponseScheduleEnabled: false,
  autoResponseStartTime: '08:00',
  autoResponseEndTime: '17:00',
  autoResponseDays: [1, 2, 3, 4, 5, 6, 7],
  autoResponseCooldownMinutes: 10,
  autoResponseRules: [
    { id: '1', trigger: 'P', reply: 'Maaf lagi sibuk, nanti dibalas ya', active: true },
  ],

  lockMethod: 'NONE',
  biometricEnabled: false,
  biometricAutoPrompt: true,
  listenerEnabled: true,
  mediaPermGranted: false,
};

function sanitizeStringList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

function sanitizeDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [1, 2, 3, 4, 5, 6, 7];
  const valid = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    )
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [1, 2, 3, 4, 5, 6, 7];
}

export function loadSettings(): SaverlySettingsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SaverlySettingsState>;
    const sourcePackage: SourcePackage =
      parsed.sourcePackage === 'com.whatsapp' || parsed.sourcePackage === 'com.whatsapp.w4b'
        ? parsed.sourcePackage
        : 'all';
    const lockMethod: LockMethod =
      parsed.lockMethod === 'PIN4' ||
      parsed.lockMethod === 'PIN6' ||
      parsed.lockMethod === 'PASSWORD'
        ? parsed.lockMethod
        : 'NONE';

    const autoSvMediaType: AutoSvMediaType =
      parsed.autoSvMediaType === 'PHOTO' ||
      parsed.autoSvMediaType === 'VIDEO' ||
      parsed.autoSvMediaType === 'BOTH'
        ? parsed.autoSvMediaType
        : 'BOTH';
    const autoSvFolderMode: AutoSvFolderMode =
      parsed.autoSvFolderMode === 'CUSTOM' ? 'CUSTOM' : 'DEFAULT';
    const autoSvQuality: AutoSvQuality =
      parsed.autoSvQuality === 'COMPRESSED' ? 'COMPRESSED' : 'ORIGINAL';

    const autoResponseTarget: AutoResponseTarget =
      parsed.autoResponseTarget === 'CONTACTS_ONLY' ||
      parsed.autoResponseTarget === 'SPECIFIC_NUMBERS'
        ? parsed.autoResponseTarget
        : 'ALL';

    const autoResponseCooldownMinutes: AutoResponseCooldownMinutes =
      parsed.autoResponseCooldownMinutes === 30 ||
      parsed.autoResponseCooldownMinutes === 60
        ? parsed.autoResponseCooldownMinutes
        : 10;

    const rules = Array.isArray(parsed.autoResponseRules)
      ? parsed.autoResponseRules.map((r: any, idx: number) => ({
          id: String(r.id ?? idx + 1),
          trigger: String(r.trigger ?? ''),
          reply: String(r.reply ?? ''),
          active: Boolean(r.active ?? true),
        }))
      : DEFAULT_SETTINGS.autoResponseRules;

    return {
      sourcePackage,
      saveMessages: parsed.saveMessages ?? true,
      saveGroupMessages: parsed.saveGroupMessages ?? true,
      foregroundServiceEnabled: parsed.foregroundServiceEnabled ?? false,
      autoDeleteOld: parsed.autoDeleteOld ?? false,
      autoDeleteDays: parsed.autoDeleteDays === 90 ? 90 : 30,
      mediaFolderAccess: parsed.mediaFolderAccess ?? true,
      highlightedWords: sanitizeStringList(parsed.highlightedWords),
      keywordNotifications: sanitizeStringList(parsed.keywordNotifications),
      keywordVibrationEnabled: parsed.keywordVibrationEnabled ?? true,
      stickerSavingEnabled: parsed.stickerSavingEnabled ?? true,

      autoStatusViewEnabled: parsed.autoStatusViewEnabled ?? true,
      autoSvMediaType,
      autoSvFolderMode,
      autoSvCustomFolderLabel:
        typeof parsed.autoSvCustomFolderLabel === 'string'
          ? parsed.autoSvCustomFolderLabel
          : '',
      autoSvQuality,

      autoResponseEnabled: parsed.autoResponseEnabled ?? false,
      autoResponseDefaultReply:
        typeof parsed.autoResponseDefaultReply === 'string'
          ? parsed.autoResponseDefaultReply
          : DEFAULT_SETTINGS.autoResponseDefaultReply,
      autoResponseTarget,
      autoResponseSpecificNumbers: sanitizeStringList(parsed.autoResponseSpecificNumbers),
      autoResponseScheduleEnabled: parsed.autoResponseScheduleEnabled ?? false,
      autoResponseStartTime:
        typeof parsed.autoResponseStartTime === 'string' &&
        /^\d{2}:\d{2}$/.test(parsed.autoResponseStartTime)
          ? parsed.autoResponseStartTime
          : '08:00',
      autoResponseEndTime:
        typeof parsed.autoResponseEndTime === 'string' &&
        /^\d{2}:\d{2}$/.test(parsed.autoResponseEndTime)
          ? parsed.autoResponseEndTime
          : '17:00',
      autoResponseDays: sanitizeDays(parsed.autoResponseDays),
      autoResponseCooldownMinutes,
      autoResponseRules: rules,

      lockMethod,
      biometricEnabled: parsed.biometricEnabled ?? false,
      biometricAutoPrompt: parsed.biometricAutoPrompt ?? true,
      listenerEnabled: parsed.listenerEnabled ?? true,
      mediaPermGranted: parsed.mediaPermGranted ?? false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(state: SaverlySettingsState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadAutoSavedStatuses(): AutoSavedStatusRecord[] {
  try {
    const raw = localStorage.getItem(AUTO_SV_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistAutoSavedStatuses(list: AutoSavedStatusRecord[]): AutoSavedStatusRecord[] {
  const sorted = [...list].sort((a, b) => b.savedAtMs - a.savedAtMs);
  try {
    localStorage.setItem(AUTO_SV_HISTORY_KEY, JSON.stringify(sorted.slice(0, 200)));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return sorted;
}

export function loadAutoResponseHistory(): AutoResponseHistoryItem[] {
  try {
    const raw = localStorage.getItem(AUTO_RESPONSE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistAutoResponseHistory(
  list: AutoResponseHistoryItem[]
): AutoResponseHistoryItem[] {
  const sorted = [...list].sort((a, b) => b.timestamp - a.timestamp);
  try {
    localStorage.setItem(AUTO_RESPONSE_HISTORY_KEY, JSON.stringify(sorted.slice(0, 200)));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return sorted;
}

export function loadAutoResponseCooldowns(): Record<string, number> {
  try {
    const raw = localStorage.getItem(AUTO_RESPONSE_COOLDOWN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAutoResponseCooldown(recipientKey: string, timestamp: number): void {
  try {
    const map = loadAutoResponseCooldowns();
    map[recipientKey] = timestamp;
    localStorage.setItem(AUTO_RESPONSE_COOLDOWN_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function clearAutoResponseCooldownsAndHistory(): void {
  try {
    localStorage.removeItem(AUTO_RESPONSE_HISTORY_KEY);
    localStorage.removeItem(AUTO_RESPONSE_COOLDOWN_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export function clearAutoSavedStatusesStorage(): void {
  try {
    localStorage.removeItem(AUTO_SV_HISTORY_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hasLockConfigured(settings: SaverlySettingsState): boolean {
  const hash = localStorage.getItem(LOCK_HASH_KEY);
  return settings.lockMethod !== 'NONE' && Boolean(hash && hash.trim().length > 0);
}

const PIN_FAIL_COUNT_KEY = 'saverly_pin_fail_count';
const PIN_LOCK_UNTIL_KEY = 'saverly_pin_lock_until';

export interface PinLockAttemptState {
  failCount: number;
  lockUntilMs: number;
}

export function getPinLockAttemptState(): PinLockAttemptState {
  try {
    const failCount = Math.max(0, Number(localStorage.getItem(PIN_FAIL_COUNT_KEY) || '0') || 0);
    const lockUntilMs = Math.max(0, Number(localStorage.getItem(PIN_LOCK_UNTIL_KEY) || '0') || 0);
    return { failCount, lockUntilMs };
  } catch {
    return { failCount: 0, lockUntilMs: 0 };
  }
}

export function resetPinAttemptState(): void {
  try {
    localStorage.setItem(PIN_FAIL_COUNT_KEY, '0');
    localStorage.setItem(PIN_LOCK_UNTIL_KEY, '0');
  } catch {
    // Ignore storage errors cleanly
  }
}

export function recordPinFailure(): {
  failCount: number;
  lockUntilMs: number;
  lockMinutes: number;
  remainingAttemptsBeforeLock: number;
} {
  const current = getPinLockAttemptState();
  const nextFails = current.failCount + 1;

  let lockMinutes = 0;
  let lockUntilMs = 0;
  if (nextFails >= 5) {
    const exp = nextFails - 5;
    lockMinutes = Math.min(32, Math.pow(2, exp));
    lockUntilMs = Date.now() + lockMinutes * 60 * 1000;
  }

  try {
    localStorage.setItem(PIN_FAIL_COUNT_KEY, String(nextFails));
    localStorage.setItem(PIN_LOCK_UNTIL_KEY, String(lockUntilMs));
  } catch {
    // Ignore storage errors cleanly
  }

  return {
    failCount: nextFails,
    lockUntilMs,
    lockMinutes,
    remainingAttemptsBeforeLock: nextFails < 5 ? 5 - nextFails : 0,
  };
}

export async function setAppLockSecret(
  method: LockMethod,
  rawSecret: string
): Promise<void> {
  const hash = await sha256Hex(rawSecret);
  localStorage.setItem(LOCK_HASH_KEY, hash);
  resetPinAttemptState();
  const current = loadSettings();
  saveSettings({ ...current, lockMethod: method });
}

export function clearAppLock(): void {
  localStorage.removeItem(LOCK_HASH_KEY);
  localStorage.removeItem(BIOMETRIC_CRED_KEY);
  resetPinAttemptState();
  const current = loadSettings();
  saveSettings({
    ...current,
    lockMethod: 'NONE',
    biometricEnabled: false,
  });
}

export async function verifyAppLockSecret(rawSecret: string): Promise<boolean> {
  const savedHash = localStorage.getItem(LOCK_HASH_KEY);
  if (!savedHash) return false;
  const candidate = await sha256Hex(rawSecret);
  return savedHash === candidate;
}

export function getSavedBiometricCredentialId(): string | null {
  return localStorage.getItem(BIOMETRIC_CRED_KEY);
}

export function saveBiometricCredentialId(id: string): void {
  localStorage.setItem(BIOMETRIC_CRED_KEY, id);
}
