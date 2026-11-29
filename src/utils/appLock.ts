import { Capacitor } from '@capacitor/core';
import { BiometryType, NativeBiometric } from '@capgo/capacitor-native-biometric';
import { AppLockType } from '../types';
import {
  clearAllSavedStatusKeys,
  clearAllStickerRecords,
  clearDirectoryHandle,
} from './idb';

export const LOCK_KEYS = {
  TYPE: 'saverly_lock_type',
  HASH: 'saverly_lock_hash',
  SALT: 'saverly_lock_salt',
  ENABLED: 'saverly_lock_enabled',
  ATTEMPTS: 'saverly_lock_attempts',
  UNTIL: 'saverly_lock_until',
  CREATED_AT: 'saverly_lock_created_at',
  WEBAUTHN_ID: 'saverly_lock_webauthn_id',
  BIOMETRIC_MODE: 'saverly_lock_biometric_mode',
  BIOMETRIC_AUTO_PROMPT: 'saverly_lock_biometric_autoprompt',
  SESSION_UNLOCKED_UNTIL: 'saverly_session_unlocked_until',
  AUTO_LOCK_SECONDS: 'saverly_lock_timeout_sec',
} as const;

export type AutoLockTimeoutSec = 0 | 60 | 300;
export type BiometricBackend = 'native' | 'webauthn' | 'none';

export interface BiometricCapability {
  supported: boolean;
  backend: BiometricBackend;
  label: string;
}

export interface BiometricActionResult {
  ok: boolean;
  reason?: 'cancelled' | 'blocked' | 'uv-failed' | 'unsupported' | 'failed';
  message?: string;
}

export const MAX_LOCK_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 60 * 1000;
export const SESSION_UNLOCK_DURATION_MS = 5 * 60 * 1000;

export function readAutoLockSeconds(): AutoLockTimeoutSec {
  try {
    const raw = localStorage.getItem(LOCK_KEYS.AUTO_LOCK_SECONDS);
    if (raw === '0') return 0;
    if (raw === '60') return 60;
    if (raw === '300') return 300;
  } catch {
    // Ignore storage errors
  }
  return 300;
}

export function setAutoLockSeconds(sec: AutoLockTimeoutSec): void {
  try {
    localStorage.setItem(LOCK_KEYS.AUTO_LOCK_SECONDS, String(sec));
    if (readSessionUnlockedUntil() > 0) {
      localStorage.setItem(
        LOCK_KEYS.SESSION_UNLOCKED_UNTIL,
        String(Date.now() + sec * 1000)
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function isBiometricAutoPromptEnabled(): boolean {
  try {
    return localStorage.getItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT) !== 'false';
  } catch {
    return true;
  }
}

export function setBiometricAutoPromptEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(
      LOCK_KEYS.BIOMETRIC_AUTO_PROMPT,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Ignore storage errors
  }
}

export function generateRandomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashLockSecret(secret: string, salt: string): Promise<string> {
  const payload = new TextEncoder().encode(`${secret}${salt}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidPasswordRule(password: string): boolean {
  if (password.length < 6) return false;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  return hasLetter && hasDigit;
}

export function getLockTypeLabel(type: AppLockType | null): string {
  switch (type) {
    case 'pattern':
      return 'Pola 3x3';
    case 'pin4':
      return 'PIN 4 Digit';
    case 'pin5':
      return 'PIN 5 Digit';
    case 'pin6':
      return 'PIN 6 Digit';
    case 'password':
      return 'Kata Sandi';
    default:
      return 'Belum Diatur';
  }
}

export interface LockStatusInfo {
  enabled: boolean;
  type: AppLockType | null;
  createdAt: number | null;
  attempts: number;
  lockUntil: number | null;
  hasBiometric: boolean;
  biometricMode: BiometricBackend;
}

export function readLockStatus(): LockStatusInfo {
  try {
    const enabled = localStorage.getItem(LOCK_KEYS.ENABLED) === 'true';
    const hash = localStorage.getItem(LOCK_KEYS.HASH);
    const salt = localStorage.getItem(LOCK_KEYS.SALT);
    const rawType = localStorage.getItem(LOCK_KEYS.TYPE);
    const type: AppLockType | null =
      rawType === 'pattern' ||
      rawType === 'pin4' ||
      rawType === 'pin5' ||
      rawType === 'pin6' ||
      rawType === 'password'
        ? rawType
        : null;

    const rawCreated = localStorage.getItem(LOCK_KEYS.CREATED_AT);
    const createdAt = rawCreated && !Number.isNaN(Number(rawCreated)) ? Number(rawCreated) : null;

    const rawAttempts = localStorage.getItem(LOCK_KEYS.ATTEMPTS);
    const attempts =
      rawAttempts && !Number.isNaN(Number(rawAttempts)) ? Math.max(0, Number(rawAttempts)) : 0;

    const rawUntil = localStorage.getItem(LOCK_KEYS.UNTIL);
    const lockUntil =
      rawUntil && !Number.isNaN(Number(rawUntil)) ? Number(rawUntil) : null;

    const hasBiometric = Boolean(localStorage.getItem(LOCK_KEYS.WEBAUTHN_ID));
    const rawBioMode = localStorage.getItem(LOCK_KEYS.BIOMETRIC_MODE);
    const biometricMode: BiometricBackend =
      rawBioMode === 'native' || rawBioMode === 'webauthn'
        ? rawBioMode
        : hasBiometric
        ? 'webauthn'
        : 'none';

    return {
      enabled: enabled && Boolean(hash) && Boolean(salt) && type !== null,
      type,
      createdAt,
      attempts,
      lockUntil,
      hasBiometric,
      biometricMode,
    };
  } catch {
    return {
      enabled: false,
      type: null,
      createdAt: null,
      attempts: 0,
      lockUntil: null,
      hasBiometric: false,
      biometricMode: 'none',
    };
  }
}

export function isAppLockEnabled(): boolean {
  return readLockStatus().enabled;
}

export function readSessionUnlockedUntil(): number {
  try {
    const raw = localStorage.getItem(LOCK_KEYS.SESSION_UNLOCKED_UNTIL);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function markSessionUnlocked(): void {
  try {
    localStorage.setItem(LOCK_KEYS.ATTEMPTS, '0');
    localStorage.removeItem(LOCK_KEYS.UNTIL);
    const timeoutMs = readAutoLockSeconds() * 1000;
    localStorage.setItem(
      LOCK_KEYS.SESSION_UNLOCKED_UNTIL,
      String(Date.now() + timeoutMs)
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearSessionUnlocked(): void {
  try {
    localStorage.removeItem(LOCK_KEYS.SESSION_UNLOCKED_UNTIL);
  } catch {
    // Ignore storage errors
  }
}

export async function saveNewAppLock(
  type: AppLockType,
  secret: string
): Promise<void> {
  const salt = generateRandomSalt();
  const hash = await hashLockSecret(secret, salt);

  localStorage.removeItem('saverly_app_pin');
  localStorage.setItem(LOCK_KEYS.TYPE, type);
  localStorage.setItem(LOCK_KEYS.SALT, salt);
  localStorage.setItem(LOCK_KEYS.HASH, hash);
  localStorage.setItem(LOCK_KEYS.ENABLED, 'true');
  localStorage.setItem(LOCK_KEYS.ATTEMPTS, '0');
  localStorage.removeItem(LOCK_KEYS.UNTIL);
  localStorage.setItem(LOCK_KEYS.CREATED_AT, String(Date.now()));
  localStorage.setItem(
    LOCK_KEYS.SESSION_UNLOCKED_UNTIL,
    String(Date.now() + readAutoLockSeconds() * 1000)
  );
}

export function disableAppLock(): void {
  localStorage.removeItem('saverly_app_pin');
  localStorage.removeItem(LOCK_KEYS.TYPE);
  localStorage.removeItem(LOCK_KEYS.HASH);
  localStorage.removeItem(LOCK_KEYS.SALT);
  localStorage.removeItem(LOCK_KEYS.ATTEMPTS);
  localStorage.removeItem(LOCK_KEYS.UNTIL);
  localStorage.removeItem(LOCK_KEYS.CREATED_AT);
  localStorage.removeItem(LOCK_KEYS.WEBAUTHN_ID);
  localStorage.removeItem(LOCK_KEYS.BIOMETRIC_MODE);
  localStorage.removeItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT);
  localStorage.removeItem(LOCK_KEYS.SESSION_UNLOCKED_UNTIL);
  localStorage.setItem(LOCK_KEYS.ENABLED, 'false');
}

export interface VerifyLockResult {
  ok: boolean;
  attempts: number;
  remainingAttempts: number;
  lockedUntil: number | null;
}

export async function verifyAppLockInput(input: string): Promise<VerifyLockResult> {
  const status = readLockStatus();
  const now = Date.now();

  if (status.lockUntil && status.lockUntil > now) {
    return {
      ok: false,
      attempts: status.attempts,
      remainingAttempts: 0,
      lockedUntil: status.lockUntil,
    };
  }

  let currentAttempts = status.attempts;
  if (status.lockUntil && status.lockUntil <= now) {
    localStorage.removeItem(LOCK_KEYS.UNTIL);
    localStorage.setItem(LOCK_KEYS.ATTEMPTS, '0');
    currentAttempts = 0;
  }

  const storedHash = localStorage.getItem(LOCK_KEYS.HASH) || '';
  const storedSalt = localStorage.getItem(LOCK_KEYS.SALT) || '';

  if (!storedHash || !storedSalt || !input) {
    return {
      ok: false,
      attempts: currentAttempts,
      remainingAttempts: Math.max(0, MAX_LOCK_ATTEMPTS - currentAttempts),
      lockedUntil: null,
    };
  }

  const computedHash = await hashLockSecret(input, storedSalt);
  if (timingSafeEqualHex(computedHash, storedHash)) {
    markSessionUnlocked();
    return {
      ok: true,
      attempts: 0,
      remainingAttempts: MAX_LOCK_ATTEMPTS,
      lockedUntil: null,
    };
  }

  const nextAttempts = currentAttempts + 1;
  localStorage.setItem(LOCK_KEYS.ATTEMPTS, String(nextAttempts));

  if (nextAttempts >= MAX_LOCK_ATTEMPTS) {
    const until = Date.now() + LOCKOUT_DURATION_MS;
    localStorage.setItem(LOCK_KEYS.UNTIL, String(until));
    return {
      ok: false,
      attempts: nextAttempts,
      remainingAttempts: 0,
      lockedUntil: until,
    };
  }

  return {
    ok: false,
    attempts: nextAttempts,
    remainingAttempts: Math.max(0, MAX_LOCK_ATTEMPTS - nextAttempts),
    lockedUntil: null,
  };
}

export function resetExpiredLockoutIfNeeded(): void {
  const status = readLockStatus();
  if (status.lockUntil && status.lockUntil <= Date.now()) {
    localStorage.removeItem(LOCK_KEYS.UNTIL);
    localStorage.setItem(LOCK_KEYS.ATTEMPTS, '0');
  }
}

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { supported: false, backend: 'none', label: 'Tidak tersedia' };
  }

  // 1. Native Android / iOS via Capacitor BiometricPrompt
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await NativeBiometric.isAvailable({ useFallback: false });
      if (res.isAvailable) {
        const label =
          res.biometryType === BiometryType.FACE_ID ||
          res.biometryType === BiometryType.FACE_AUTHENTICATION
            ? 'Face / Biometrik Native'
            : 'Sensor Sidik Jari Native';
        return { supported: true, backend: 'native', label };
      }
    } catch {
      // Fallback to WebAuthn check below if native probe fails
    }
  }

  // 2. Web / PWA via WebAuthn Platform Authenticator
  if (window.PublicKeyCredential && navigator.credentials) {
    try {
      if (
        typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
        'function'
      ) {
        const available =
          await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (available) {
          return {
            supported: true,
            backend: 'webauthn',
            label: 'Sidik Jari Browser (WebAuthn)',
          };
        }
      }
    } catch {
      return { supported: false, backend: 'none', label: 'Tidak tersedia' };
    }
  }

  return { supported: false, backend: 'none', label: 'Tidak tersedia' };
}

export async function isBiometricSupported(): Promise<boolean> {
  const cap = await getBiometricCapability();
  return cap.supported;
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(b64: string): Uint8Array {
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const normalized = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(normalized);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function registerBiometricCredential(): Promise<BiometricActionResult> {
  const cap = await getBiometricCapability();
  if (!cap.supported) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Perangkat atau browser ini tidak mendukung sensor sidik jari.',
    };
  }

  if (cap.backend === 'native') {
    try {
      await NativeBiometric.verifyIdentity({
        reason: 'Aktifkan kunci sidik jari real-time SAVERLY',
        title: 'Aktifkan Sidik Jari',
        subtitle: 'Konfirmasi Identitas',
        description: 'Tempelkan jari pada sensor perangkat untuk mendaftarkan biometrik.',
        negativeButtonText: 'Batal',
        useFallback: false,
        maxAttempts: 3,
      });
      localStorage.setItem(LOCK_KEYS.WEBAUTHN_ID, 'native-biometric');
      localStorage.setItem(LOCK_KEYS.BIOMETRIC_MODE, 'native');
      if (localStorage.getItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT) === null) {
        localStorage.setItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT, 'true');
      }
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: number })?.code;
      return {
        ok: false,
        reason: code === 16 ? 'cancelled' : 'failed',
        message:
          code === 16
            ? 'Pendaftaran sidik jari dibatalkan.'
            : 'Gagal memverifikasi sensor sidik jari perangkat.',
      };
    }
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'SAVERLY' },
        user: {
          id: userId,
          name: 'saverly-local-user',
          displayName: 'Pemilik SAVERLY',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred?.rawId) {
      return {
        ok: false,
        reason: 'failed',
        message: 'Kredensial sidik jari tidak dibuat oleh perangkat.',
      };
    }
    localStorage.setItem(LOCK_KEYS.WEBAUTHN_ID, bufferToBase64Url(cred.rawId));
    localStorage.setItem(LOCK_KEYS.BIOMETRIC_MODE, 'webauthn');
    if (localStorage.getItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT) === null) {
      localStorage.setItem(LOCK_KEYS.BIOMETRIC_AUTO_PROMPT, 'true');
    }
    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'SecurityError' || name === 'NotAllowedError') {
      return {
        ok: false,
        reason: 'blocked',
        message:
          'Pendaftaran sidik jari dibatalkan atau dibatasi oleh iframe/browser. Buka langsung lewat HTTPS atau APK.',
      };
    }
    return {
      ok: false,
      reason: 'failed',
      message: 'Gagal mendaftarkan sidik jari WebAuthn.',
    };
  }
}

export async function verifyBiometricCredential(): Promise<BiometricActionResult> {
  const cap = await getBiometricCapability();
  if (!cap.supported) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Sensor sidik jari tidak tersedia di perangkat ini.',
    };
  }

  const storedId = localStorage.getItem(LOCK_KEYS.WEBAUTHN_ID);
  if (!storedId) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Sidik jari belum didaftarkan.',
    };
  }

  if (cap.backend === 'native') {
    try {
      await NativeBiometric.verifyIdentity({
        reason: 'Buka SAVERLY dengan sidik jari',
        title: 'SAVERLY Terkunci',
        subtitle: 'Sidik Jari Real-Time',
        description: 'Sentuh sensor sidik jari perangkat untuk membuka aplikasi.',
        negativeButtonText: 'Gunakan Kunci Lain',
        useFallback: false,
        maxAttempts: 3,
      });
      markSessionUnlocked();
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: number })?.code;
      if (code === 16 || code === 11 || code === 15) {
        return {
          ok: false,
          reason: 'cancelled',
          message: 'Pemindaian sidik jari dibatalkan. Gunakan kunci cadangan atau coba lagi.',
        };
      }
      return {
        ok: false,
        reason: 'failed',
        message: 'Sidik jari tidak cocok. Coba lagi atau gunakan kunci cadangan.',
      };
    }
  }

  // WebAuthn backend (requires an enrolled credential ID, not the native placeholder)
  if (storedId === 'native-biometric') {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Sidik jari ini terdaftar untuk mode APK native.',
    };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const idBytes = base64UrlToUint8Array(storedId);

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: idBytes.buffer as ArrayBuffer,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        ok: false,
        reason: 'failed',
        message: 'Verifikasi sidik jari gagal.',
      };
    }

    // Strict WebAuthn UV (User Verified) flag check at authenticatorData byte 32 bit 2 (0x04)
    const response = assertion.response as AuthenticatorAssertionResponse | undefined;
    if (response?.authenticatorData) {
      const authData = new Uint8Array(response.authenticatorData);
      const flags = authData[32] ?? 0;
      const userVerified = (flags & 0x04) !== 0;
      if (!userVerified) {
        return {
          ok: false,
          reason: 'uv-failed',
          message: 'Perangkat tidak mengonfirmasi verifikasi biometrik pengguna (UV).',
        };
      }
    }

    markSessionUnlocked();
    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError') {
      return {
        ok: false,
        reason: 'blocked',
        message: 'Ketuk tombol Sidik Jari di bawah untuk memulai pemindaian.',
      };
    }
    if (name === 'SecurityError') {
      return {
        ok: false,
        reason: 'blocked',
        message: 'Browser membatasi WebAuthn di mode pratinjau ini.',
      };
    }
    return {
      ok: false,
      reason: 'cancelled',
      message: 'Verifikasi sidik jari dibatalkan atau gagal.',
    };
  }
}

export function clearBiometricCredential(): void {
  localStorage.removeItem(LOCK_KEYS.WEBAUTHN_ID);
  localStorage.removeItem(LOCK_KEYS.BIOMETRIC_MODE);
}

export async function wipeAllSaverlyData(): Promise<void> {
  const keysToRemove = [
    'saverly_messages',
    'saverly_deleted',
    'saverly_chats',
    'saverly_media',
    'saverly_logs',
    'saverly_settings',
    'saverly_whatsapp_version',
    'saverly_app_pin',
    LOCK_KEYS.TYPE,
    LOCK_KEYS.HASH,
    LOCK_KEYS.SALT,
    LOCK_KEYS.ENABLED,
    LOCK_KEYS.ATTEMPTS,
    LOCK_KEYS.UNTIL,
    LOCK_KEYS.CREATED_AT,
    LOCK_KEYS.WEBAUTHN_ID,
    LOCK_KEYS.BIOMETRIC_MODE,
    LOCK_KEYS.BIOMETRIC_AUTO_PROMPT,
    LOCK_KEYS.SESSION_UNLOCKED_UNTIL,
    LOCK_KEYS.AUTO_LOCK_SECONDS,
    'saverly_settings_save_msg',
    'saverly_settings_save_media',
    'saverly_settings_save_profile',
    'saverly_settings_save_group',
    'saverly_settings_auto_delete_old',
    'saverly_settings_media_folder',
  ];
  for (const key of keysToRemove) {
    localStorage.removeItem(key);
  }
  await clearDirectoryHandle();
  await clearAllStickerRecords();
  await clearAllSavedStatusKeys();
}
