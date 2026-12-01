import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import {
  ActivityLogEntity,
  AutoSavedStatusRecord,
  LocalMediaItem,
  SavedMessageEntity,
  SaverlySettingsState,
} from '../types/saverly';

export interface NativePermissionsStatus {
  notificationListener: boolean;
  listenerConnected?: boolean;
  allFilesAccess: boolean;
  readMediaImages?: boolean;
  readMediaVideo?: boolean;
  canReadMedia?: boolean;
  postNotifications: boolean;
  contacts?: boolean;
  safFolder?: boolean;
  biometricStatus?: 'AVAILABLE' | 'NONE_ENROLLED' | 'UNSUPPORTED';
  biometricSupported?: boolean;
}

export interface NativeBiometricResult {
  ok: boolean;
  lockedOut?: boolean;
  failedAttempts?: number;
  status?: string;
  error?: string;
}

interface NativeMediaRawItem {
  id: string;
  name: string;
  filePath: string;
  fileUri: string;
  mimeType: string;
  isVideo: boolean;
  isStatus: boolean;
  category?: LocalMediaItem['category'];
  thumbnailUri?: string;
  durationSec?: number;
  sizeBytes: number;
  lastModifiedMs: number;
}

interface NativeAutoSavedRawItem {
  id: string;
  sourceId: string;
  fileName: string;
  creatorName: string;
  isVideo: boolean;
  mimeType: string;
  savedPath: string;
  thumbnailUri?: string;
  contentHash?: string;
  quality: 'ORIGINAL' | 'COMPRESSED';
  sizeBytes: number;
  savedAtMs: number;
}

interface SaverlyNativePlugin {
  getPermissionsStatus(): Promise<NativePermissionsStatus>;
  openNotificationAccessSettings(): Promise<NativePermissionsStatus>;
  requestNotificationPermissions(): Promise<NativePermissionsStatus>;
  requestAllFilesAccess(): Promise<NativePermissionsStatus>;
  requestReadMediaPermissions(): Promise<NativePermissionsStatus>;
  requestPostNotificationsPermission(): Promise<NativePermissionsStatus>;
  requestContactsPermission(): Promise<NativePermissionsStatus>;
  requestSafStatusesFolder(): Promise<NativePermissionsStatus>;
  requestSafAutoSvFolder(): Promise<{ granted: boolean; folderLabel: string }>;
  runAutoSvNow(): Promise<{ savedCount: number; items: NativeAutoSavedRawItem[] }>;
  getAutoSavedStatuses(): Promise<{ items: NativeAutoSavedRawItem[] }>;
  deleteAutoSavedStatus(options: { id: string }): Promise<void>;
  checkBiometricSupport(): Promise<{
    available: boolean;
    status: 'AVAILABLE' | 'NONE_ENROLLED' | 'UNSUPPORTED';
  }>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
    negativeText?: string;
  }): Promise<NativeBiometricResult>;
  setSecureFlag(options: { enabled: boolean }): Promise<void>;
  saveAppLockPin(options: {
    pin: string;
    lockMethod: string;
    primaryMode: string;
    lockTimeout: string;
  }): Promise<{ ok: boolean }>;
  verifyAppLockPin(options: { pin: string }): Promise<{ ok: boolean }>;
  clearAppLockPin(): Promise<void>;
  authenticateDeviceCredential(): Promise<{
    ok: boolean;
    noDeviceLock?: boolean;
    error?: string;
  }>;
  setForegroundService(options: { enabled: boolean }): Promise<void>;
  syncSettings(options: { settingsJson: string }): Promise<void>;
  getMessages(): Promise<{
    messages: (SavedMessageEntity & {
      avatarPath?: string;
      mediaPath?: string;
      mediaType?: 'PHOTO' | 'VIDEO' | 'STICKER' | '';
    })[];
    logs: ActivityLogEntity[];
  }>;
  attachMediaToMessage(options: {
    messageId: number;
    mediaPath: string;
    mediaType: string;
  }): Promise<void>;
  clearConversations(options: { senders: string[] }): Promise<void>;
  deleteThread(options: { conversationTitle: string; isGroup: boolean }): Promise<void>;
  exportChatText(options: {
    fileName: string;
    content: string;
  }): Promise<{ savedPath: string; message: string }>;
  shareText(options: { title: string; content: string }): Promise<void>;
  clearAllMessages(): Promise<void>;
  clearAllLogs(): Promise<void>;
  scanStatuses(): Promise<{ items: NativeMediaRawItem[] }>;
  scanStatusesPaged(options: {
    offset: number;
    limit: number;
  }): Promise<{ items: NativeMediaRawItem[]; totalCount: number; hasMore: boolean }>;
  scanAllMedia(): Promise<{ items: NativeMediaRawItem[] }>;
  saveMediaToSaverly(options: {
    sourcePath: string;
    fileName: string;
    isVideo: boolean;
    subFolder?: string;
  }): Promise<{ savedPath: string; message: string }>;
  getVideoThumbnail(options: {
    sourcePath: string;
  }): Promise<{ thumbnailUri: string }>;
  getPhotoThumbnail(options: {
    sourcePath: string;
  }): Promise<{ thumbnailUri: string }>;
  precacheStatusVideos(options: { paths: string[] }): Promise<void>;
  openNativeVideoPlayer(options: {
    videoPath: string;
    videoName: string;
    thumbPath?: string;
  }): Promise<{ ok: boolean }>;
  shareLocalFile(options: {
    sourcePath: string;
    mimeType: string;
  }): Promise<void>;
  addListener(
    eventName: 'onNotificationSaved',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

const SaverlyNative = registerPlugin<SaverlyNativePlugin>('SaverlyNative');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function mapRawMediaItems(rawItems: NativeMediaRawItem[]): LocalMediaItem[] {
  return rawItems.map((item) => ({
    id: item.id,
    name: item.name,
    dataUrl: Capacitor.convertFileSrc(item.fileUri || item.filePath),
    filePath: item.filePath,
    thumbnailUrl:
      item.thumbnailUri && item.thumbnailUri.trim().length > 0
        ? Capacitor.convertFileSrc(item.thumbnailUri)
        : undefined,
    mimeType: item.mimeType,
    isVideo: Boolean(item.isVideo),
    isStatus: Boolean(item.isStatus),
    category: item.category,
    durationSec: item.durationSec,
    sizeBytes: Number(item.sizeBytes || 0),
    lastModifiedMs: Number(item.lastModifiedMs || Date.now()),
  }));
}

function mapRawAutoSavedItems(rawItems: NativeAutoSavedRawItem[]): AutoSavedStatusRecord[] {
  return (rawItems || []).map((item) => ({
    id: item.id,
    sourceId: item.sourceId,
    fileName: item.fileName,
    creatorName: item.creatorName,
    isVideo: Boolean(item.isVideo),
    mimeType: item.mimeType,
    savedPath: item.savedPath,
    dataUrl: Capacitor.convertFileSrc(item.savedPath),
    thumbnailUrl:
      item.thumbnailUri && item.thumbnailUri.trim().length > 0
        ? Capacitor.convertFileSrc(item.thumbnailUri)
        : undefined,
    contentHash: item.contentHash,
    quality: item.quality === 'COMPRESSED' ? 'COMPRESSED' : 'ORIGINAL',
    sizeBytes: Number(item.sizeBytes || 0),
    savedAtMs: Number(item.savedAtMs || Date.now()),
  }));
}

export async function getNativePermissionsStatus(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.getPermissionsStatus();
  } catch {
    return null;
  }
}

export async function openNativeNotificationSettings(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.openNotificationAccessSettings();
  } catch {
    return null;
  }
}

export async function requestNativeNotificationPermissions(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestNotificationPermissions();
  } catch {
    return null;
  }
}

export async function requestNativeAllFilesAccess(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestAllFilesAccess();
  } catch {
    return null;
  }
}

export async function requestNativeReadMediaPermissions(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestReadMediaPermissions();
  } catch {
    return null;
  }
}

export async function requestNativePostNotifications(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestPostNotificationsPermission();
  } catch {
    return null;
  }
}

export async function requestNativeContactsPermission(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestContactsPermission();
  } catch {
    return null;
  }
}

export async function requestNativeSafStatusesFolder(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestSafStatusesFolder();
  } catch {
    return null;
  }
}

export async function requestNativeAutoSvCustomFolder(): Promise<{
  granted: boolean;
  folderLabel: string;
} | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.requestSafAutoSvFolder();
  } catch {
    return null;
  }
}

export async function runNativeAutoSvNow(): Promise<{
  savedCount: number;
  items: AutoSavedStatusRecord[];
} | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.runAutoSvNow();
    return {
      savedCount: res.savedCount || 0,
      items: mapRawAutoSavedItems(res.items || []),
    };
  } catch {
    return null;
  }
}

export async function fetchNativeAutoSavedStatuses(): Promise<AutoSavedStatusRecord[] | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.getAutoSavedStatuses();
    return mapRawAutoSavedItems(res.items || []);
  } catch {
    return [];
  }
}

export async function deleteNativeAutoSavedStatus(id: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.deleteAutoSavedStatus({ id });
  } catch {
    // Ignore
  }
}

export async function checkNativeBiometricSupport(): Promise<{
  available: boolean;
  status: 'AVAILABLE' | 'NONE_ENROLLED' | 'UNSUPPORTED';
}> {
  if (!isNativeAndroid()) {
    return { available: false, status: 'UNSUPPORTED' };
  }
  try {
    return await SaverlyNative.checkBiometricSupport();
  } catch {
    return { available: false, status: 'UNSUPPORTED' };
  }
}

export async function authenticateNativeBiometric(options?: {
  title?: string;
  subtitle?: string;
  negativeText?: string;
}): Promise<NativeBiometricResult> {
  if (!isNativeAndroid()) {
    return { ok: false, error: 'Bukan perangkat Android native' };
  }
  try {
    return await SaverlyNative.authenticateBiometric(options);
  } catch {
    return { ok: false, error: 'Gagal membuka verifikasi sidik jari' };
  }
}

export async function setNativeSecureFlag(enabled: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.setSecureFlag({ enabled });
  } catch {
    // Ignore when bridge not ready
  }
}

export async function saveNativeAppLockPin(options: {
  pin: string;
  lockMethod: string;
  primaryMode: string;
  lockTimeout: string;
}): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await SaverlyNative.saveAppLockPin(options);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function verifyNativeAppLockPin(pin: string): Promise<boolean | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.verifyAppLockPin({ pin });
    return Boolean(res?.ok);
  } catch {
    return null;
  }
}

export async function clearNativeAppLockPin(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.clearAppLockPin();
  } catch {
    // Ignore
  }
}

export async function authenticateNativeDeviceCredential(): Promise<{
  ok: boolean;
  noDeviceLock?: boolean;
  error?: string;
}> {
  if (!isNativeAndroid()) {
    return { ok: false, error: 'Bukan perangkat Android native' };
  }
  try {
    return await SaverlyNative.authenticateDeviceCredential();
  } catch {
    return { ok: false, error: 'Verifikasi kunci layar perangkat gagal.' };
  }
}

export async function setNativeForegroundService(enabled: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaverlyNative.setForegroundService({ enabled });
}

export async function syncNativeSettings(settings: SaverlySettingsState): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.syncSettings({ settingsJson: JSON.stringify(settings) });
  } catch {
    // Ignore when bridge not ready
  }
}

export async function fetchNativeMessages(): Promise<{
  messages: SavedMessageEntity[];
  logs: ActivityLogEntity[];
} | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.getMessages();
    return {
      messages: (res.messages || []).map((m) => ({
        ...m,
        avatarUrl:
          m.avatarPath && m.avatarPath.trim().length > 0
            ? Capacitor.convertFileSrc(m.avatarPath)
            : undefined,
        mediaPath:
          m.mediaPath && m.mediaPath.trim().length > 0
            ? m.mediaPath
            : undefined,
        mediaUrl:
          m.mediaPath && m.mediaPath.trim().length > 0
            ? Capacitor.convertFileSrc(m.mediaPath)
            : undefined,
        mediaType:
          m.mediaType === 'PHOTO' || m.mediaType === 'VIDEO' || m.mediaType === 'STICKER'
            ? m.mediaType
            : undefined,
      })),
      logs: res.logs || [],
    };
  } catch {
    return null;
  }
}

export async function attachNativeMessageMedia(
  messageId: number,
  mediaPath: string,
  mediaType: string
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.attachMediaToMessage({ messageId, mediaPath, mediaType });
  } catch {
    // Ignore
  }
}

export async function clearNativeConversations(senders: string[]): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.clearConversations({ senders });
  } catch {
    // Ignore
  }
}

export async function deleteNativeThread(
  conversationTitle: string,
  isGroup: boolean
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.deleteThread({ conversationTitle, isGroup });
  } catch {
    // Ignore
  }
}

export async function exportNativeChatText(
  fileName: string,
  content: string
): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  const res = await SaverlyNative.exportChatText({ fileName, content });
  return res.message || `Diekspor sebagai ${fileName}`;
}

export async function shareNativeText(
  title: string,
  content: string
): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  await SaverlyNative.shareText({ title, content });
  return true;
}

export async function clearNativeAllMessages(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.clearAllMessages();
  } catch {
    // Ignore
  }
}

export async function clearNativeAllLogs(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.clearAllLogs();
  } catch {
    // Ignore
  }
}

export async function scanNativeMediaAndStatuses(): Promise<LocalMediaItem[] | null> {
  if (!isNativeAndroid()) return null;
  try {
    const [statusRes, mediaRes] = await Promise.all([
      SaverlyNative.scanStatuses(),
      SaverlyNative.scanAllMedia(),
    ]);
    const statusItems = mapRawMediaItems(statusRes?.items ?? []);
    const mediaItems = mapRawMediaItems(mediaRes?.items ?? []);
    return [...statusItems, ...mediaItems].sort(
      (a, b) => b.lastModifiedMs - a.lastModifiedMs
    );
  } catch {
    return [];
  }
}

export async function scanNativeStatusesPaged(
  offset: number,
  limit = 20
): Promise<{
  items: LocalMediaItem[];
  totalCount: number;
  hasMore: boolean;
} | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.scanStatusesPaged({ offset, limit });
    return {
      items: mapRawMediaItems(res?.items ?? []),
      totalCount: Number(res?.totalCount ?? 0),
      hasMore: Boolean(res?.hasMore),
    };
  } catch {
    return { items: [], totalCount: 0, hasMore: false };
  }
}

export async function precacheNativeStatusVideos(
  paths: string[]
): Promise<void> {
  if (!isNativeAndroid()) return;
  const cleanPaths = paths.filter((p) => p && p.trim().length > 0).slice(0, 2);
  if (cleanPaths.length === 0) return;
  try {
    await SaverlyNative.precacheStatusVideos({ paths: cleanPaths });
  } catch {
    // Ignore precache errors cleanly
  }
}

const nativeVideoThumbRequests = new Map<string, Promise<string | null>>();
const nativePhotoThumbRequests = new Map<string, Promise<string | null>>();

export async function getNativeVideoThumbnail(
  sourcePath?: string
): Promise<string | null> {
  if (!isNativeAndroid() || !sourcePath || sourcePath.trim().length === 0) {
    return null;
  }
  const key = sourcePath.trim();
  const existing = nativeVideoThumbRequests.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await SaverlyNative.getVideoThumbnail({ sourcePath: key });
      const uri = res?.thumbnailUri?.trim();
      if (!uri) return null;
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  })();

  nativeVideoThumbRequests.set(key, task);
  return task;
}

export async function getNativePhotoThumbnail(
  sourcePath?: string
): Promise<string | null> {
  if (!isNativeAndroid() || !sourcePath || sourcePath.trim().length === 0) {
    return null;
  }
  const key = sourcePath.trim();
  const existing = nativePhotoThumbRequests.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await SaverlyNative.getPhotoThumbnail({ sourcePath: key });
      const uri = res?.thumbnailUri?.trim();
      if (!uri) return null;
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  })();

  nativePhotoThumbRequests.set(key, task);
  return task;
}

export async function openNativeVideoPlayer(
  videoPath?: string,
  videoName?: string,
  thumbPath?: string
): Promise<boolean> {
  if (!isNativeAndroid() || !videoPath || videoPath.trim().length === 0) {
    return false;
  }
  try {
    const res = await SaverlyNative.openNativeVideoPlayer({
      videoPath: videoPath.trim(),
      videoName: videoName || 'Video WhatsApp',
      thumbPath: thumbPath || undefined,
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function saveNativeMediaToSaverly(
  item: LocalMediaItem,
  subFolder?: string
): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  if (!item.filePath) {
    throw new Error('File belum ditemukan, buka WhatsApp dulu agar file ter-download');
  }
  const res = await SaverlyNative.saveMediaToSaverly({
    sourcePath: item.filePath,
    fileName: item.name,
    isVideo: item.isVideo,
    subFolder,
  });
  return res.message || 'Berhasil disimpan';
}

export async function shareNativeMediaItem(item: LocalMediaItem): Promise<boolean> {
  if (!isNativeAndroid() || !item.filePath) return false;
  await SaverlyNative.shareLocalFile({
    sourcePath: item.filePath,
    mimeType: item.mimeType,
  });
  return true;
}

export function subscribeNativeNotifications(
  callback: () => void
): Promise<PluginListenerHandle> | null {
  if (!isNativeAndroid()) return null;
  return SaverlyNative.addListener('onNotificationSaved', callback);
}
