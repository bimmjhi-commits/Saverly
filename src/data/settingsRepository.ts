import {
  AutoSavedStatusRecord,
  AutoSvFolderMode,
  AutoSvMediaType,
  AutoSvQuality,
  AutoSvTargetMode,
  LockMethod,
  LockPrimaryMethod,
  LockTimeoutMode,
  SaverlySettingsState,
  SourcePackage,
} from '../types/saverly';
import {
  clearNativeAppLockPin,
  isNativeAndroid,
  saveNativeAppLockPin,
  verifyNativeAppLockPin,
} from '../services/nativeBridge';

const STORAGE_KEY = 'saverly_native_prefs';
const LOCK_HASH_KEY = 'saverly_lock_hash';
const BIOMETRIC_CRED_KEY = 'saverly_biometric_cred_id';
const AUTO_SV_HISTORY_KEY = 'saverly_auto_sv_history_v1';
const LAST_BG_AT_KEY = 'saverly_last_bg_at_ms';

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
  autoSvTargetMode: 'ALL',
  autoSvExcludedNames: [],
  autoSvOnlyWhenWhatsAppActive: true,

  lockMethod: 'NONE',
  lockPrimaryMethod: 'PIN',
  lockTimeout: 'IMMEDIATE',
  lockPinLength: 4,
  biometricEnabled: false,
  biometricAutoPrompt: true,
  listenerEnabled: false,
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
      parsed.lockMethod === 'PIN' ||
      parsed.lockMethod === 'PIN4' ||
      parsed.lockMethod === 'PIN6' ||
      parsed.lockMethod === 'PASSWORD'
        ? parsed.lockMethod
        : 'NONE';

    const lockPrimaryMethod: LockPrimaryMethod =
      parsed.lockPrimaryMethod === 'BIOMETRIC' || parsed.biometricEnabled
        ? 'BIOMETRIC'
        : 'PIN';

    const lockTimeout: LockTimeoutMode =
      parsed.lockTimeout === 'ONE_MINUTE' ? 'ONE_MINUTE' : 'IMMEDIATE';

    const lockPinLength: 4 | 5 | 6 =
      parsed.lockPinLength === 5 || parsed.lockPinLength === 6
        ? parsed.lockPinLength
        : lockMethod === 'PIN6'
          ? 6
          : 4;

    const autoSvMediaType: AutoSvMediaType =
      parsed.autoSvMediaType === 'PHOTO' ||
      parsed.autoSvMediaType === 'VIDEO' ||
      parsed.autoSvMediaType === 'BOTH'
        ? parsed.autoSvMediaType
        : 'BOTH';
    const autoSvFolderMode: AutoSvFolderMode = 'DEFAULT';
    const autoSvQuality: AutoSvQuality = 'ORIGINAL';
    const autoSvTargetMode: AutoSvTargetMode =
      parsed.autoSvTargetMode === 'EXCEPT_HIDDEN' ? 'EXCEPT_HIDDEN' : 'ALL';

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
      autoSvCustomFolderLabel: '',
      autoSvQuality,
      autoSvTargetMode,
      autoSvExcludedNames: sanitizeStringList(parsed.autoSvExcludedNames),
      autoSvOnlyWhenWhatsAppActive: parsed.autoSvOnlyWhenWhatsAppActive ?? true,

      lockMethod,
      lockPrimaryMethod,
      lockTimeout,
      lockPinLength,
      biometricEnabled: parsed.biometricEnabled ?? (lockPrimaryMethod === 'BIOMETRIC'),
      biometricAutoPrompt: parsed.biometricAutoPrompt ?? true,
      listenerEnabled: parsed.listenerEnabled ?? false,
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
  lockSeconds: number;
  remainingAttemptsBeforeLock: number;
} {
  const current = getPinLockAttemptState();
  const nextFails = current.failCount + 1;

  let lockSeconds = 0;
  let lockUntilMs = 0;
  if (nextFails >= 3) {
    lockSeconds = 30;
    lockUntilMs = Date.now() + lockSeconds * 1000;
  }

  try {
    localStorage.setItem(PIN_FAIL_COUNT_KEY, nextFails >= 3 ? '0' : String(nextFails));
    localStorage.setItem(PIN_LOCK_UNTIL_KEY, String(lockUntilMs));
  } catch {
    // Ignore storage errors cleanly
  }

  return {
    failCount: nextFails,
    lockUntilMs,
    lockSeconds,
    remainingAttemptsBeforeLock: nextFails < 3 ? 3 - nextFails : 0,
  };
}

export async function setAppLockSecret(
  method: LockMethod,
  rawSecret: string,
  extra?: {
    primaryMode?: LockPrimaryMethod;
    lockTimeout?: LockTimeoutMode;
  }
): Promise<void> {
  const cleanSecret = rawSecret.trim();
  const hash = await sha256Hex(`saverly_salt_v2:${cleanSecret}`);
  localStorage.setItem(LOCK_HASH_KEY, hash);
  resetPinAttemptState();

  const current = loadSettings();
  const primaryMode = extra?.primaryMode ?? current.lockPrimaryMethod;
  const lockTimeout = extra?.lockTimeout ?? current.lockTimeout;
  const pinLen =
    cleanSecret.length === 5 ? 5 : cleanSecret.length === 6 ? 6 : 4;

  if (isNativeAndroid()) {
    await saveNativeAppLockPin({
      pin: cleanSecret,
      lockMethod: method,
      primaryMode,
      lockTimeout,
    });
  }

  saveSettings({
    ...current,
    lockMethod: method,
    lockPinLength: pinLen,
    lockPrimaryMethod: primaryMode,
    lockTimeout,
    biometricEnabled: primaryMode === 'BIOMETRIC',
  });
}

export function clearAppLock(): void {
  localStorage.removeItem(LOCK_HASH_KEY);
  localStorage.removeItem(BIOMETRIC_CRED_KEY);
  resetPinAttemptState();
  if (isNativeAndroid()) {
    void clearNativeAppLockPin();
  }
  const current = loadSettings();
  saveSettings({
    ...current,
    lockMethod: 'NONE',
    lockPrimaryMethod: 'PIN',
    biometricEnabled: false,
  });
}

export async function verifyAppLockSecret(rawSecret: string): Promise<boolean> {
  const cleanSecret = rawSecret.trim();
  if (!cleanSecret) return false;

  if (isNativeAndroid()) {
    const nativeVerified = await verifyNativeAppLockPin(cleanSecret);
    if (nativeVerified !== null) {
      return nativeVerified;
    }
  }

  const savedHash = localStorage.getItem(LOCK_HASH_KEY);
  if (!savedHash) return false;
  const saltedCandidate = await sha256Hex(`saverly_salt_v2:${cleanSecret}`);
  if (savedHash === saltedCandidate) return true;
  // Backward compatibility with v1 unsalted hashes
  const legacyCandidate = await sha256Hex(cleanSecret);
  return savedHash === legacyCandidate;
}

export function getSavedBiometricCredentialId(): string | null {
  return localStorage.getItem(BIOMETRIC_CRED_KEY);
}

export function saveBiometricCredentialId(id: string): void {
  localStorage.setItem(BIOMETRIC_CRED_KEY, id);
}

export function saveLastBackgroundAtMs(ms: number): void {
  try {
    localStorage.setItem(LAST_BG_AT_KEY, String(ms));
  } catch {
    // Ignore
  }
}

export function getLastBackgroundAtMs(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(LAST_BG_AT_KEY) || '0') || 0);
  } catch {
    return 0;
  }
}
