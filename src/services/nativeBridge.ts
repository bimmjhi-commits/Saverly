import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import {
  ActivityLogEntity,
  AutoResponseHistoryItem,
  AutoSavedStatusRecord,
  LocalMediaItem,
  SavedMessageEntity,
  SaverlySettingsState,
} from '../types/saverly';

export interface NativePermissionsStatus {
  notificationListener: boolean;
  allFilesAccess: boolean;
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
  quality: 'ORIGINAL' | 'COMPRESSED';
  sizeBytes: number;
  savedAtMs: number;
}

interface SaverlyNativePlugin {
  getPermissionsStatus(): Promise<NativePermissionsStatus>;
  openNotificationAccessSettings(): Promise<NativePermissionsStatus>;
  requestNotificationPermissions(): Promise<NativePermissionsStatus>;
  requestAllFilesAccess(): Promise<NativePermissionsStatus>;
  requestPostNotificationsPermission(): Promise<NativePermissionsStatus>;
  requestContactsPermission(): Promise<NativePermissionsStatus>;
  requestSafStatusesFolder(): Promise<NativePermissionsStatus>;
  requestSafAutoSvFolder(): Promise<{ granted: boolean; folderLabel: string }>;
  runAutoSvNow(): Promise<{ savedCount: number; items: NativeAutoSavedRawItem[] }>;
  getAutoSavedStatuses(): Promise<{ items: NativeAutoSavedRawItem[] }>;
  deleteAutoSavedStatus(options: { id: string }): Promise<void>;
  getAutoResponseHistory(): Promise<{ items: AutoResponseHistoryItem[] }>;
  clearAutoResponseHistory(): Promise<void>;
  checkBiometricSupport(): Promise<{
    available: boolean;
    status: 'AVAILABLE' | 'NONE_ENROLLED' | 'UNSUPPORTED';
  }>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
    negativeText?: string;
  }): Promise<NativeBiometricResult>;
  setForegroundService(options: { enabled: boolean }): Promise<void>;
  syncSettings(options: { settingsJson: string }): Promise<void>;
  getMessages(): Promise<{
    messages: (SavedMessageEntity & { avatarPath?: string })[];
    logs: ActivityLogEntity[];
  }>;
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
  scanAllMedia(): Promise<{ items: NativeMediaRawItem[] }>;
  saveMediaToSaverly(options: {
    sourcePath: string;
    fileName: string;
    isVideo: boolean;
  }): Promise<{ savedPath: string; message: string }>;
  saveStickerToStorage(options: {
    fileName: string;
    dataUrl: string;
  }): Promise<{ savedPath: string }>;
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

export async function fetchNativeAutoResponseHistory(): Promise<AutoResponseHistoryItem[] | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await SaverlyNative.getAutoResponseHistory();
    return res.items || [];
  } catch {
    return [];
  }
}

export async function clearNativeAutoResponseHistory(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SaverlyNative.clearAutoResponseHistory();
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
      })),
      logs: res.logs || [],
    };
  } catch {
    return null;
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

export async function saveNativeMediaToSaverly(
  item: LocalMediaItem
): Promise<string | null> {
  if (!isNativeAndroid() || !item.filePath) return null;
  const res = await SaverlyNative.saveMediaToSaverly({
    sourcePath: item.filePath,
    fileName: item.name,
    isVideo: item.isVideo,
  });
  return res.message || `Tersimpan di folder Saverly: ${item.name}`;
}

export async function saveNativeSticker(
  fileName: string,
  dataUrl: string
): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaverlyNative.saveStickerToStorage({ fileName, dataUrl });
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
