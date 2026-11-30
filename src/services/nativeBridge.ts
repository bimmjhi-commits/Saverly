import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import {
  ActivityLogEntity,
  LocalMediaItem,
  SavedMessageEntity,
  SaverlySettingsState,
} from '../types/saverly';

export interface NativePermissionsStatus {
  notificationListener: boolean;
  allFilesAccess: boolean;
  postNotifications: boolean;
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

interface SaverlyNativePlugin {
  getPermissionsStatus(): Promise<NativePermissionsStatus>;
  openNotificationAccessSettings(): Promise<void>;
  requestAllFilesAccess(): Promise<void>;
  requestPostNotificationsPermission(): Promise<void>;
  setForegroundService(options: { enabled: boolean }): Promise<void>;
  syncSettings(options: { settingsJson: string }): Promise<void>;
  getMessages(): Promise<{
    messages: SavedMessageEntity[];
    logs: ActivityLogEntity[];
  }>;
  clearConversations(options: { senders: string[] }): Promise<void>;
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

export async function getNativePermissionsStatus(): Promise<NativePermissionsStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await SaverlyNative.getPermissionsStatus();
  } catch {
    return null;
  }
}

export async function openNativeNotificationSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaverlyNative.openNotificationAccessSettings();
}

export async function requestNativeAllFilesAccess(): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaverlyNative.requestAllFilesAccess();
}

export async function requestNativePostNotifications(): Promise<void> {
  if (!isNativeAndroid()) return;
  await SaverlyNative.requestPostNotificationsPermission();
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
    return await SaverlyNative.getMessages();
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
