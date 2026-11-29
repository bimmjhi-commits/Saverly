/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChatThread,
  DeletedMessageRecord,
  DeviceInfoData,
  HighlightColorKey,
  MediaCategoryData,
  MediaCategoryKey,
  ModalType,
  PrepItem,
  SaverlyLogEntry,
  SaverlySettings,
  StatusItem,
  TabKey,
  WhatsAppPackage,
} from './types';
import {
  clearAllSavedStatusKeys,
  clearAllStickerRecords,
  clearDirectoryHandle,
  deleteStickerRecord,
  getAllStickerRecords,
  getDirectoryHandle,
  getSavedStatusKeys,
  markStatusSavedInIdb,
  saveDirectoryHandle,
  saveStickerRecord,
} from './utils/idb';
import {
  createEmptyMediaMap,
  revokeMediaAndStatusUrls,
  scanDirectoryHandle,
  scanFileList,
  triggerFileDownload,
} from './utils/filesystem';
import { parseWhatsAppChatExport } from './utils/whatsappParser';
import {
  checkAllPrepItems,
  getRealLocalStorageBytes,
  readRealDeviceInfo,
} from './utils/permissions';
import {
  persistSettings,
  readStoredSettings,
} from './utils/settingsStorage';
import { SplashScreen } from './components/SplashScreen';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { SideDrawer } from './components/SideDrawer';
import { BerandaPage } from './components/pages/BerandaPage';
import { StatusPage } from './components/pages/StatusPage';
import { PesanPage } from './components/pages/PesanPage';
import { MediaPage } from './components/pages/MediaPage';
import { SelectVersionPage } from './components/pages/SelectVersionPage';
import { PanduanPage } from './components/pages/PanduanPage';
import { AppLockPage } from './components/pages/AppLockPage';
import { PengaturanPage } from './components/pages/PengaturanPage';
import { BuatStickerPage } from './components/pages/BuatStickerPage';
import { LockScreen } from './components/pages/LockScreen';
import { InteractiveModals } from './components/modals/InteractiveModals';
import {
  clearSessionUnlocked,
  isAppLockEnabled,
  readAutoLockSeconds,
  readSessionUnlockedUntil,
  wipeAllSaverlyData,
} from './utils/appLock';

const MESSAGES_STORAGE_KEY = 'saverly_messages';
const DELETED_STORAGE_KEY = 'saverly_deleted';
const LOGS_STORAGE_KEY = 'saverly_logs';
const VERSION_STORAGE_KEY = 'saverly_whatsapp_version';

function readStoredVersion(): WhatsAppPackage | null {
  try {
    const val = localStorage.getItem(VERSION_STORAGE_KEY);
    if (val === 'com.whatsapp' || val === 'com.whatsapp.w4b') {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDeletedListFromChats(chats: ChatThread[]): DeletedMessageRecord[] {
  const list: DeletedMessageRecord[] = [];
  for (const chat of chats) {
    const threadSource = chat.source ?? 'WhatsApp';
    for (const msg of chat.messages) {
      if (msg.deleted) {
        list.push({
          id: msg.id,
          chatId: chat.id,
          sender: chat.name,
          text: msg.text,
          deletedAt: msg.timestamp,
          source: threadSource,
        });
      }
    }
  }
  return list;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [whatsappVersion, setWhatsappVersion] = useState<WhatsAppPackage | null>(() =>
    readStoredVersion()
  );
  const [showVersionPage, setShowVersionPage] = useState<boolean>(
    () => readStoredVersion() === null
  );
  const [showPanduanPage, setShowPanduanPage] = useState(false);
  const [showAppLockPage, setShowAppLockPage] = useState(false);
  const [showPengaturanPage, setShowPengaturanPage] = useState(false);
  const [showBuatStickerPage, setShowBuatStickerPage] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedPrepId, setSelectedPrepId] = useState<string | null>(null);
  const [pesanInitialDeleted, setPesanInitialDeleted] = useState(false);
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => isAppLockEnabled());

  const [chats, setChats] = useState<ChatThread[]>(() => {
    try {
      const raw = localStorage.getItem(MESSAGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as ChatThread[];
      }
    } catch {
      // Fallback to empty
    }
    return [];
  });

  const [deletedRecords, setDeletedRecords] = useState<DeletedMessageRecord[]>(() => {
    try {
      const raw = localStorage.getItem(DELETED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as DeletedMessageRecord[];
      }
    } catch {
      // Fallback to empty
    }
    return [];
  });

  const [logs, setLogs] = useState<SaverlyLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LOGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as SaverlyLogEntry[];
      }
    } catch {
      // Fallback to empty
    }
    return [];
  });

  const [settings, setSettings] = useState<SaverlySettings>(() => {
    const storedVersion = readStoredVersion();
    const baseSource = storedVersion === 'com.whatsapp.w4b' ? 'WA Business' : 'WhatsApp';
    return readStoredSettings(baseSource);
  });

  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [folderConnected, setFolderConnected] = useState(false);
  const [folderNeedsPrompt, setFolderNeedsPrompt] = useState(false);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [savedStatusCount, setSavedStatusCount] = useState(0);
  const [folderMedia, setFolderMedia] = useState<Record<MediaCategoryKey, MediaCategoryData>>(
    createEmptyMediaMap
  );
  const [idbStickers, setIdbStickers] = useState<MediaCategoryData['items']>([]);

  const [deviceInfo, setDeviceInfo] = useState<DeviceInfoData>({
    model: 'Memeriksa...',
    os: 'Memeriksa...',
    cpu: 'Memeriksa...',
    ram: 'Memeriksa...',
    storage: 'Memeriksa...',
    battery: 'Memeriksa...',
    batteryPercent: null,
  });

  const [prepItems, setPrepItems] = useState<PrepItem[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const pushLog = useCallback(
    (action: 'status' | 'pesan' | 'hapus' | 'media' | 'sticker', detail: string) => {
      const now = Date.now();
      const mappedType: SaverlyLogEntry['type'] =
        action === 'hapus' ? 'dihapus' : action === 'status' ? 'status' : 'pesan';
      const entry: SaverlyLogEntry = {
        date: toDateKey(now),
        type: mappedType,
        action,
        detail,
        timestamp: now,
      };
      setLogs((prev) => [entry, ...prev]);
    },
    []
  );

  useEffect(() => {
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(chats));
      const nextDeleted = buildDeletedListFromChats(chats);
      setDeletedRecords(nextDeleted);
      localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(nextDeleted));
    } catch {
      // Ignore quota errors
    }
  }, [chats]);

  useEffect(() => {
    try {
      localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs));
    } catch {
      // Ignore quota errors
    }
  }, [logs]);

  useEffect(() => {
    persistSettings(settings);
  }, [settings]);

  // Prune old messages & logs automatically when autoDeleteOld is ON
  useEffect(() => {
    if (!settings.autoDeleteOld) return;
    const cutoff = Date.now() - settings.autoDeleteDays * 24 * 60 * 60 * 1000;
    setChats((prev) => {
      let changed = false;
      const filtered = prev
        .map((c) => {
          const kept = c.messages.filter((m) => m.timestamp >= cutoff);
          if (kept.length !== c.messages.length) changed = true;
          return { ...c, messages: kept };
        })
        .filter((c) => c.messages.length > 0);
      return changed ? filtered : prev;
    });
    setLogs((prev) => {
      const kept = prev.filter((l) => l.timestamp >= cutoff);
      return kept.length !== prev.length ? kept : prev;
    });
  }, [settings.autoDeleteOld, settings.autoDeleteDays]);

  // Lock screen MUST complete BEFORE splash screen starts its 1.2s timer
  const lockActiveNow = isLocked && isAppLockEnabled();
  useEffect(() => {
    if (lockActiveNow || !showSplash) return;
    const timer = setTimeout(() => setShowSplash(false), 1200);
    return () => clearTimeout(timer);
  }, [lockActiveNow, showSplash]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Respect configured auto-lock timer (0s locks immediately when hidden; 60s/300s checks on return)
  useEffect(() => {
    const handleVisibility = () => {
      if (!isAppLockEnabled()) return;
      if (document.visibilityState === 'hidden') {
        if (readAutoLockSeconds() === 0) {
          clearSessionUnlocked();
          setIsLocked(true);
        }
      } else if (document.visibilityState === 'visible') {
        if (Date.now() > readSessionUnlockedUntil()) {
          setIsLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const activePackage: WhatsAppPackage = whatsappVersion ?? 'com.whatsapp';

  const expectedStatusFolderPath =
    activePackage === 'com.whatsapp.w4b'
      ? 'Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses'
      : 'Android/media/com.whatsapp/WhatsApp/Media/.Statuses';

  const expectedMediaFolderPath =
    activePackage === 'com.whatsapp.w4b'
      ? 'Android/media/com.whatsapp.w4b/WhatsApp Business/Media'
      : 'Android/media/com.whatsapp/WhatsApp/Media';

  const refreshPermissions = useCallback(
    async (opts?: { connected?: boolean; name?: string | null; needsPrompt?: boolean }) => {
      const list = await checkAllPrepItems({
        folderConnected: opts?.connected ?? folderConnected,
        folderName: opts?.name ?? folderName,
        folderNeedsPrompt: opts?.needsPrompt ?? folderNeedsPrompt,
      });
      setPrepItems(list);
    },
    [folderConnected, folderName, folderNeedsPrompt]
  );

  const latestStatusesRef = useRef<StatusItem[]>(statuses);
  const latestFolderMediaRef = useRef<Record<MediaCategoryKey, MediaCategoryData>>(folderMedia);
  const autoSaveEnabledRef = useRef(settings.autoSaveEnabled);
  const saveMediaRef = useRef(settings.saveMedia);
  const saveProfileRef = useRef(settings.saveProfilePhotos);
  useEffect(() => {
    latestStatusesRef.current = statuses;
  }, [statuses]);
  useEffect(() => {
    latestFolderMediaRef.current = folderMedia;
  }, [folderMedia]);
  useEffect(() => {
    autoSaveEnabledRef.current = settings.autoSaveEnabled;
  }, [settings.autoSaveEnabled]);
  useEffect(() => {
    saveMediaRef.current = settings.saveMedia;
  }, [settings.saveMedia]);
  useEffect(() => {
    saveProfileRef.current = settings.saveProfilePhotos;
  }, [settings.saveProfilePhotos]);
  useEffect(() => {
    return () => {
      revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
    };
  }, []);

  const applyAutoSaveToScannedStatuses = useCallback(
    async (scannedStatuses: StatusItem[]): Promise<StatusItem[]> => {
      if (!autoSaveEnabledRef.current || scannedStatuses.length === 0) {
        return scannedStatuses;
      }
      const newlySaved: string[] = [];
      const updated = scannedStatuses.map((item) => {
        if (item.saved) return item;
        const key = `${item.name}_${item.sizeBytes}_${item.lastModified}`;
        newlySaved.push(key);
        return { ...item, saved: true };
      });
      if (newlySaved.length > 0) {
        for (const k of newlySaved) {
          await markStatusSavedInIdb(k);
        }
        const refreshedKeys = await getSavedStatusKeys();
        setSavedStatusCount(refreshedKeys.size);
        pushLog('status', `Otomatis SV: ${newlySaved.length} status dicatat`);
      }
      return updated;
    },
    [pushLog]
  );

  const loadDirectoryContents = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      const savedKeys = await getSavedStatusKeys();
      setSavedStatusCount(savedKeys.size);
      const scanned = await scanDirectoryHandle(handle, savedKeys, {
        captureMedia: saveMediaRef.current,
        captureProfile: saveProfileRef.current,
      });
      const finalStatuses = await applyAutoSaveToScannedStatuses(scanned.statuses);
      revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
      setStatuses(finalStatuses);
      setFolderMedia(scanned.media);
      setDirHandle(handle);
      setFolderName(handle.name);
      setFolderConnected(true);
      setFolderNeedsPrompt(false);
      await refreshPermissions({
        connected: true,
        name: handle.name,
        needsPrompt: false,
      });
    },
    [applyAutoSaveToScannedStatuses, refreshPermissions]
  );

  // Load device info & stickers on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      const info = await readRealDeviceInfo();
      if (active) setDeviceInfo(info);

      const savedKeys = await getSavedStatusKeys();
      if (active) setSavedStatusCount(savedKeys.size);

      const stickers = await getAllStickerRecords();
      if (active) {
        setIdbStickers(
          stickers
            .sort((a, b) => b.lastModified - a.lastModified)
            .map((s) => ({
              id: s.id,
              name: s.name,
              sizeBytes: s.sizeBytes,
              lastModified: s.lastModified,
              date: s.date,
              stickerDataUrl: s.stickerDataUrl,
              stickerText: s.stickerText,
            }))
        );
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Load saved directory handle scoped to active WhatsApp package & mediaFolderAccess toggle
  useEffect(() => {
    let active = true;
    (async () => {
      if (!settings.mediaFolderAccess) {
        revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
        setDirHandle(null);
        setFolderName(null);
        setFolderConnected(false);
        setFolderNeedsPrompt(false);
        setStatuses([]);
        setFolderMedia(createEmptyMediaMap());
        await refreshPermissions({ connected: false, name: null, needsPrompt: false });
        return;
      }

      const savedHandle = await getDirectoryHandle(activePackage);
      if (savedHandle && active) {
        setDirHandle(savedHandle);
        setFolderName(savedHandle.name);
        try {
          const permFn = (
            savedHandle as FileSystemDirectoryHandle & {
              queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
            }
          ).queryPermission;
          const state = permFn ? await permFn.call(savedHandle, { mode: 'read' }) : 'prompt';
          if (state === 'granted') {
            await loadDirectoryContents(savedHandle);
            return;
          }
          if (active) {
            revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
            setStatuses([]);
            setFolderMedia(createEmptyMediaMap());
            setFolderConnected(false);
            setFolderNeedsPrompt(true);
            await refreshPermissions({
              connected: false,
              name: savedHandle.name,
              needsPrompt: true,
            });
          }
          return;
        } catch {
          if (active) {
            setFolderNeedsPrompt(true);
          }
        }
      }

      if (active) {
        revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
        setDirHandle(null);
        setFolderName(null);
        setFolderConnected(false);
        setFolderNeedsPrompt(false);
        setStatuses([]);
        setFolderMedia(createEmptyMediaMap());
        await refreshPermissions({ connected: false, name: null, needsPrompt: false });
      }
    })();

    return () => {
      active = false;
    };
  }, [
    activePackage,
    settings.mediaFolderAccess,
    settings.saveMedia,
    settings.saveProfilePhotos,
    loadDirectoryContents,
    refreshPermissions,
  ]);

  const media = useMemo<Record<MediaCategoryKey, MediaCategoryData>>(() => {
    return {
      ...folderMedia,
      stiker: {
        ...folderMedia.stiker,
        items: settings.saveMedia
          ? [...idbStickers, ...folderMedia.stiker.items]
          : idbStickers,
      },
    };
  }, [folderMedia, idbStickers, settings.saveMedia]);

  const visibleChats = useMemo(
    () => chats.filter((c) => (c.source ?? 'WhatsApp') === settings.source),
    [chats, settings.source]
  );

  const visibleDeletedRecords = useMemo(
    () =>
      deletedRecords.filter(
        (d) => (d.source ?? 'WhatsApp') === settings.source
      ),
    [deletedRecords, settings.source]
  );

  const savedMessagesCount = useMemo(
    () => visibleChats.reduce((acc, c) => acc + c.messages.length, 0),
    [visibleChats]
  );

  const deletedMessagesCount = visibleDeletedRecords.length;

  const dataUsageLabel = useMemo(() => {
    const lsBytes = getRealLocalStorageBytes();
    const stickerBytes = idbStickers.reduce((sum, s) => sum + s.sizeBytes, 0);
    const savedStatusBytes = statuses
      .filter((s) => s.saved)
      .reduce((sum, s) => sum + s.sizeBytes, 0);
    const totalBytes = lsBytes + stickerBytes + savedStatusBytes;
    if (totalBytes < 1024 * 1024) {
      return `${(totalBytes / 1024).toFixed(1)} KB`;
    }
    return `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;
  }, [idbStickers, statuses, chats, logs, settings]);

  const selectedPrep = useMemo(
    () => prepItems.find((p) => p.id === selectedPrepId) ?? null,
    [prepItems, selectedPrepId]
  );

  const findMatchingAutoReply = useCallback(
    (messageText: string): string | null => {
      const lower = messageText.toLowerCase();
      for (const rule of settings.autoReplies) {
        if (rule.enabled && rule.trigger.trim() && lower.includes(rule.trigger.trim().toLowerCase())) {
          return rule.reply;
        }
      }
      return null;
    },
    [settings.autoReplies]
  );

  const triggerKeywordAlertIfMatched = useCallback(
    (sender: string, text: string) => {
      const lower = text.toLowerCase();
      const matched = settings.keywordNotifications.find(
        (kw) => kw.trim() && lower.includes(kw.trim().toLowerCase())
      );
      if (!matched) return;
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`SAVERLY · Kata Kunci "${matched}"`, {
            body: `${sender}: ${text.slice(0, 80)}`,
          });
        } catch {
          // Ignore browser notification error
        }
      }
      showToast(`Kata kunci "${matched}" terdeteksi pada pesan ${sender}.`);
    },
    [settings.keywordNotifications, showToast]
  );

  const handleConfirmVersion = (version: WhatsAppPackage) => {
    try {
      localStorage.setItem(VERSION_STORAGE_KEY, version);
    } catch {
      // Ignore storage errors
    }
    setWhatsappVersion(version);
    setSettings((prev) => ({
      ...prev,
      source: version === 'com.whatsapp.w4b' ? 'WA Business' : 'WhatsApp',
    }));
    setShowVersionPage(false);
    setActiveTab('beranda');
    showToast(
      version === 'com.whatsapp.w4b'
        ? 'Versi diatur ke WhatsApp Business (com.whatsapp.w4b)'
        : 'Versi diatur ke WhatsApp (com.whatsapp)'
    );
  };

  const handlePickDirectory = async () => {
    if (!settings.mediaFolderAccess) {
      showToast('Akses folder media dimatikan di Pengaturan.');
      return;
    }

    const win = window as Window & {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
    };

    if (typeof win.showDirectoryPicker !== 'function') {
      showToast('Browser ini tidak mendukung showDirectoryPicker(); gunakan tombol Alternatif.');
      return;
    }

    try {
      const handle = await win.showDirectoryPicker({ mode: 'read' });
      await saveDirectoryHandle(handle, activePackage);
      await loadDirectoryContents(handle);
      showToast(`Folder "${handle.name}" berhasil terhubung via IndexedDB.`);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') return;
      showToast(
        'showDirectoryPicker() diblokir di mode iframe; gunakan tombol "Pilih Folder (Alternatif)".'
      );
    }
  };

  const handleFallbackFolderInput = async (fileList: FileList) => {
    if (!settings.mediaFolderAccess) {
      showToast('Akses folder media dimatikan di Pengaturan.');
      return;
    }
    const savedKeys = await getSavedStatusKeys();
    setSavedStatusCount(savedKeys.size);
    const scanned = scanFileList(fileList, savedKeys, {
      captureMedia: settings.saveMedia,
      captureProfile: settings.saveProfilePhotos,
    });
    const finalStatuses = await applyAutoSaveToScannedStatuses(scanned.statuses);
    revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
    setStatuses(finalStatuses);
    setFolderMedia(scanned.media);
    setDirHandle(null);
    setFolderName(scanned.folderName);
    setFolderConnected(true);
    setFolderNeedsPrompt(false);
    await refreshPermissions({
      connected: true,
      name: scanned.folderName,
      needsPrompt: false,
    });
    showToast(`Folder "${scanned.folderName}" berhasil dipindai (${finalStatuses.length} status).`);
  };

  const handleReauthorizeDirectory = async () => {
    if (!settings.mediaFolderAccess) {
      showToast('Akses folder media dimatikan di Pengaturan.');
      return;
    }
    if (!dirHandle) {
      await handlePickDirectory();
      return;
    }
    try {
      const reqPerm = (
        dirHandle as FileSystemDirectoryHandle & {
          requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
        }
      ).requestPermission;
      const result = reqPerm ? await reqPerm.call(dirHandle, { mode: 'read' }) : 'denied';
      if (result === 'granted') {
        await loadDirectoryContents(dirHandle);
        showToast(`Izin akses folder "${dirHandle.name}" aktif.`);
      } else {
        showToast('Izin baca folder ditolak oleh pengguna.');
      }
    } catch {
      await handlePickDirectory();
    }
  };

  const handleDisconnectDirectory = async () => {
    await clearDirectoryHandle(activePackage);
    revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
    setDirHandle(null);
    setFolderName(null);
    setFolderConnected(false);
    setFolderNeedsPrompt(false);
    setStatuses([]);
    setFolderMedia(createEmptyMediaMap());
    await refreshPermissions({ connected: false, name: null, needsPrompt: false });
    showToast('Koneksi folder diputuskan.');
  };

  const handleRefreshStatuses = async () => {
    if (!settings.mediaFolderAccess) {
      showToast('Akses folder media dimatikan di Pengaturan.');
      return;
    }
    if (dirHandle) {
      await loadDirectoryContents(dirHandle);
      showToast('Folder dipindai ulang.');
    } else {
      showToast('Pilih folder terlebih dahulu untuk memindai status.');
    }
  };

  const handleSaveStatus = async (id: string) => {
    const target = statuses.find((s) => s.id === id);
    if (!target) return;

    triggerFileDownload(target.objectUrl, target.name);
    const key = `${target.name}_${target.sizeBytes}_${target.lastModified}`;
    await markStatusSavedInIdb(key);
    const savedKeys = await getSavedStatusKeys();
    setSavedStatusCount(savedKeys.size);

    setStatuses((prev) =>
      prev.map((s) => (s.id === id ? { ...s, saved: true } : s))
    );
    pushLog('status', `Simpan status: ${target.name}`);
    showToast(`Mengunduh ${target.name}`);
  };

  const handleSaveAllStatuses = async () => {
    if (statuses.length === 0) {
      showToast('Belum ada file status di folder terpilih.');
      setActiveTab('status');
      return;
    }
    const unsaved = statuses.filter((s) => !s.saved);
    const targets = unsaved.length > 0 ? unsaved : statuses;

    for (const item of targets) {
      triggerFileDownload(item.objectUrl, item.name);
      const key = `${item.name}_${item.sizeBytes}_${item.lastModified}`;
      await markStatusSavedInIdb(key);
      pushLog('status', `Simpan status: ${item.name}`);
    }
    const savedKeys = await getSavedStatusKeys();
    setSavedStatusCount(savedKeys.size);
    setStatuses((prev) => prev.map((s) => ({ ...s, saved: true })));
    showToast(`${targets.length} file status diunduh.`);
  };

  const handleDeleteStatus = (id: string) => {
    setStatuses((prev) => prev.filter((s) => s.id !== id));
    showToast('File dihapus dari tampilan.');
  };

  const handleClearSavedStatuses = () => {
    setStatuses((prev) => {
      const remaining = prev.filter((s) => !s.saved);
      if (remaining.length === prev.length) {
        showToast('Belum ada status tersimpan untuk dibersihkan.');
        return prev;
      }
      showToast('Status yang sudah diunduh dibersihkan dari tampilan.');
      return remaining;
    });
  };

  const handleMarkMessageDeleted = (chatId: string, msgId: string) => {
    let becameDeleted = false;
    let senderName = '';
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        senderName = c.name;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m;
            becameDeleted = !m.deleted;
            return { ...m, deleted: !m.deleted };
          }),
        };
      })
    );
    if (becameDeleted) {
      pushLog('hapus', `Pesan dihapus: ${senderName || 'Kontak'}`);
    }
    showToast(becameDeleted ? 'Pesan ditandai dihapus.' : 'Pesan dipulihkan.');
  };

  const handleDeleteMessage = (chatId: string, msgId: string) => {
    setChats((prev) =>
      prev
        .map((c) => {
          if (c.id !== chatId) return c;
          return {
            ...c,
            messages: c.messages.filter((m) => m.id !== msgId),
          };
        })
        .filter((c) => c.messages.length > 0)
    );
    showToast('Pesan dihapus permanen.');
  };

  const handleTogglePinChat = (chatId: string) => {
    let nowPinned = false;
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        nowPinned = !c.pinned;
        return { ...c, pinned: nowPinned };
      })
    );
    showToast(nowPinned ? 'Chat disematkan ke atas.' : 'Sematan chat dilepas.');
  };

  const handleTogglePinMessage = (chatId: string, msgId: string) => {
    let nowPinned = false;
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m;
            nowPinned = !m.pinned;
            return { ...m, pinned: nowPinned };
          }),
        };
      })
    );
    showToast(nowPinned ? 'Pesan disematkan.' : 'Sematan pesan dilepas.');
  };

  const handleAddMessage = (chatId: string, text: string) => {
    if (!settings.saveMessages) {
      showToast('Penangkapan pesan dimatikan di Pengaturan.');
      return;
    }
    const targetChat = chats.find((c) => c.id === chatId);
    if (targetChat?.isGroup && !settings.saveGroupMessages) {
      showToast('Simpan pesan grup dimatikan di Pengaturan.');
      return;
    }

    const now = Date.now();
    const hhmm = new Date(now)
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace('.', ':');
    const dateLabel = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(now));

    const autoReplyText = findMatchingAutoReply(text);
    const addedMsgs = [
      { id: crypto.randomUUID(), text, time: hhmm, timestamp: now },
      ...(autoReplyText
        ? [
            {
              id: crypto.randomUUID(),
              text: `[Auto Balas] ${autoReplyText}`,
              time: hhmm,
              timestamp: now + 1,
              fromMe: true,
            },
          ]
        : []),
    ];

    let senderName = 'Kontak';
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        senderName = c.name;
        return {
          ...c,
          dateLabel,
          updatedAt: now,
          messages: [...c.messages, ...addedMsgs],
        };
      })
    );
    pushLog('pesan', `Pesan dari ${senderName}`);
    triggerKeywordAlertIfMatched(senderName, text);
    if (autoReplyText) {
      pushLog('pesan', `Otomatis Balas ke ${senderName}`);
      showToast(`Otomatis Balas terkirim ke ${senderName}.`);
    }
  };

  const handleAddNewChat = (name: string, message: string) => {
    if (!settings.saveMessages) {
      showToast('Penangkapan pesan dimatikan di Pengaturan.');
      return;
    }
    const isGroup = /\bgrup\b|\bgroup\b/i.test(name);
    if (isGroup && !settings.saveGroupMessages) {
      showToast('Simpan pesan grup dimatikan di Pengaturan.');
      return;
    }

    const now = Date.now();
    const hhmm = new Date(now)
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace('.', ':');
    const dateLabel = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(now));
    const initials =
      name
        .split(/\s+/)
        .filter(Boolean)
        .map((s) => s[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'WA';

    const autoReplyText = findMatchingAutoReply(message);

    setChats((prev) => [
      {
        id: crypto.randomUUID(),
        name,
        initials,
        dateLabel,
        updatedAt: now,
        source: settings.source,
        isGroup,
        messages: [
          {
            id: crypto.randomUUID(),
            text: message,
            time: hhmm,
            timestamp: now,
          },
          ...(autoReplyText
            ? [
                {
                  id: crypto.randomUUID(),
                  text: `[Auto Balas] ${autoReplyText}`,
                  time: hhmm,
                  timestamp: now + 1,
                  fromMe: true,
                },
              ]
            : []),
        ],
      },
      ...prev,
    ]);
    pushLog('pesan', `Simpan pesan: ${name}`);
    triggerKeywordAlertIfMatched(name, message);
    if (autoReplyText) {
      pushLog('pesan', `Otomatis Balas ke ${name}`);
    }
    showToast(`Pesan dari ${name} disimpan ke saverly_messages.`);
  };

  const handleImportChatFile = async (file: File) => {
    if (!settings.saveMessages) {
      showToast('Penangkapan pesan dimatikan di Pengaturan.');
      return;
    }
    try {
      const text = await file.text();
      let imported = parseWhatsAppChatExport(text, file.name, settings.source);
      if (!settings.saveGroupMessages && imported.length > 2) {
        const isGroupFile = /\bgrup\b|\bgroup\b/i.test(file.name);
        if (isGroupFile) {
          showToast('Simpan pesan grup dimatikan di Pengaturan.');
          return;
        }
      }
      if (imported.length === 0) {
        showToast('File tidak berisi pesan yang dapat dibaca.');
        return;
      }
      if (imported.length > 2) {
        imported = imported.map((t) => ({ ...t, isGroup: true }));
      }
      setChats((prev) => [...imported, ...prev]);
      const msgTotal = imported.reduce((acc, c) => acc + c.messages.length, 0);
      pushLog('pesan', `Impor ${msgTotal} pesan (${file.name})`);
      showToast(`Berhasil mengimpor ${msgTotal} pesan dari ${file.name}.`);
    } catch {
      showToast('Gagal membaca file ekspor chat.');
    }
  };

  const handleDeleteChat = (chatId: string) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    showToast('Percakapan dihapus.');
  };

  const handleClearAllDeleted = () => {
    setChats((prev) => {
      const hasDel = prev.some(
        (c) =>
          (c.source ?? 'WhatsApp') === settings.source &&
          c.messages.some((m) => m.deleted)
      );
      if (!hasDel) {
        showToast('Tidak ada pesan terhapus untuk dibersihkan.');
        return prev;
      }
      showToast('Pesan berstatus dihapus telah dibersihkan.');
      return prev
        .map((c) => {
          if ((c.source ?? 'WhatsApp') !== settings.source) return c;
          return {
            ...c,
            messages: c.messages.filter((m) => !m.deleted),
          };
        })
        .filter((c) => c.messages.length > 0);
    });
  };

  const handleCreateSticker = async (
    caption: string,
    stickerDataUrl: string,
    sizeBytes: number
  ) => {
    const now = Date.now();
    const record = {
      id: crypto.randomUUID(),
      name: `STK-${caption.slice(0, 12).replace(/\s+/g, '_')}.webp`,
      sizeBytes,
      lastModified: now,
      date: new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(now)),
      stickerDataUrl,
      stickerText: caption,
    };
    await saveStickerRecord(record);
    setIdbStickers((prev) => [record, ...prev]);
    pushLog('sticker', `Stiker dibuat: ${caption}`);
  };

  const handleDeleteMediaItem = async (category: MediaCategoryKey, itemId: string) => {
    if (category === 'stiker' && idbStickers.some((s) => s.id === itemId)) {
      await deleteStickerRecord(itemId);
      setIdbStickers((prev) => prev.filter((s) => s.id !== itemId));
    } else {
      setFolderMedia((prev) => ({
        ...prev,
        [category]: {
          ...prev[category],
          items: prev[category].items.filter((i) => i.id !== itemId),
        },
      }));
    }
    showToast('File dihapus dari daftar.');
  };

  const handleRequestNotificationPerm = async () => {
    if (!('Notification' in window)) {
      showToast('Browser tidak mendukung Notification API.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      await refreshPermissions();
      showToast(`Status Notification.permission: ${result}`);
    } catch {
      showToast('Gagal meminta izin notifikasi.');
    }
  };

  const handleRequestPersistentStorage = async () => {
    if (!navigator.storage || typeof navigator.storage.persist !== 'function') {
      showToast('Browser tidak mendukung StorageManager.persist().');
      return;
    }
    try {
      const granted = await navigator.storage.persist();
      await refreshPermissions();
      showToast(
        granted
          ? 'Penyimpanan persisten diizinkan oleh browser.'
          : 'Browser menunda status penyimpanan persisten.'
      );
    } catch {
      showToast('Gagal meminta penyimpanan persisten.');
    }
  };

  const handleDeleteAllMessages = () => {
    setChats([]);
    setDeletedRecords([]);
    setLogs((prev) =>
      prev.filter((l) => l.type !== 'pesan' && l.type !== 'dihapus' && l.action !== 'pesan' && l.action !== 'hapus')
    );
    localStorage.removeItem(MESSAGES_STORAGE_KEY);
    localStorage.removeItem(DELETED_STORAGE_KEY);
    showToast('Semua pesan & log pesan telah dihapus permanen.');
  };

  const handleDeleteAllSavedMedia = async () => {
    await clearAllStickerRecords();
    await clearAllSavedStatusKeys();
    revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
    setIdbStickers([]);
    setSavedStatusCount(0);
    setStatuses([]);
    setFolderMedia((prev) => ({
      ...createEmptyMediaMap(),
      'foto-profil': prev['foto-profil'],
    }));
    showToast('Semua media & stiker tersimpan telah dihapus.');
  };

  const handleDeleteAllProfilePhotos = () => {
    setFolderMedia((prev) => {
      for (const item of prev['foto-profil'].items) {
        if (item.objectUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(item.objectUrl);
        }
      }
      return {
        ...prev,
        'foto-profil': { ...prev['foto-profil'], items: [] },
      };
    });
    showToast('Semua foto profil tersimpan telah dihapus.');
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'SAVERLY',
      version: 1,
      exportedAt: new Date().toISOString(),
      whatsappVersion,
      settings,
      chats,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    triggerFileDownload(url, `saverly-backup-${toDateKey(Date.now())}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Cadangan JSON berhasil diekspor.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        whatsappVersion?: WhatsAppPackage | null;
        settings?: Partial<SaverlySettings>;
        chats?: ChatThread[];
        logs?: SaverlyLogEntry[];
      };
      if (!parsed || typeof parsed !== 'object') {
        showToast('Format file cadangan tidak valid.');
        return;
      }
      if (Array.isArray(parsed.chats)) {
        setChats(parsed.chats);
      }
      if (Array.isArray(parsed.logs)) {
        setLogs(parsed.logs);
      }
      if (
        parsed.whatsappVersion === 'com.whatsapp' ||
        parsed.whatsappVersion === 'com.whatsapp.w4b'
      ) {
        localStorage.setItem(VERSION_STORAGE_KEY, parsed.whatsappVersion);
        setWhatsappVersion(parsed.whatsappVersion);
      }
      if (parsed.settings) {
        setSettings((prev) => ({
          ...prev,
          ...parsed.settings,
        }));
      }
      showToast('Data cadangan berhasil dipulihkan.');
    } catch {
      showToast('Gagal membaca file cadangan JSON.');
    }
  };

  const handleResetAllData = async () => {
    await wipeAllSaverlyData();
    if (whatsappVersion) {
      try {
        localStorage.setItem(VERSION_STORAGE_KEY, whatsappVersion);
      } catch {
        // Ignore storage errors
      }
    }
    revokeMediaAndStatusUrls(latestStatusesRef.current, latestFolderMediaRef.current);
    setIsLocked(false);
    setChats([]);
    setDeletedRecords([]);
    setLogs([]);
    const baseSource = whatsappVersion === 'com.whatsapp.w4b' ? 'WA Business' : 'WhatsApp';
    setSettings(readStoredSettings(baseSource));
    setDirHandle(null);
    setFolderName(null);
    setFolderConnected(false);
    setFolderNeedsPrompt(false);
    setStatuses([]);
    setSavedStatusCount(0);
    setFolderMedia(createEmptyMediaMap());
    setIdbStickers([]);
    await refreshPermissions({ connected: false, name: null, needsPrompt: false });
    showToast('Semua data localStorage & IndexedDB telah dibersihkan.');
  };

  const handleWipeFromForgotLock = async () => {
    await handleResetAllData();
    localStorage.removeItem(VERSION_STORAGE_KEY);
    setWhatsappVersion(null);
    setShowPanduanPage(false);
    setShowAppLockPage(false);
    setShowPengaturanPage(false);
    setShowBuatStickerPage(false);
    setShowSplash(false);
    setShowVersionPage(true);
    showToast('Semua data & kunci dihapus. Silakan pilih versi WhatsApp kembali.');
  };

  // 1. Lock Screen ALWAYS comes FIRST when enabled & locked
  if (lockActiveNow) {
    return (
      <>
        <LockScreen
          mode="app-lock"
          onUnlocked={() => setIsLocked(false)}
          onWipeAllData={handleWipeFromForgotLock}
        />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  // 2. Splash Screen runs AFTER lock is unlocked (or right away if lock is off)
  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (showAppLockPage) {
    return (
      <>
        <AppLockPage
          onBack={() => {
            setShowAppLockPage(false);
            if (whatsappVersion === null) {
              setShowVersionPage(true);
            }
          }}
          onTestLockNow={() => {
            clearSessionUnlocked();
            setShowSplash(false);
            setShowAppLockPage(false);
            setIsLocked(true);
          }}
          onWipeAllData={handleWipeFromForgotLock}
          onShowToast={showToast}
        />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  if (showVersionPage) {
    return (
      <>
        <SelectVersionPage
          initialVersion={whatsappVersion}
          canGoBack={whatsappVersion !== null}
          onBack={() => setShowVersionPage(false)}
          onConfirm={handleConfirmVersion}
        />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  if (showPanduanPage) {
    return <PanduanPage onClose={() => setShowPanduanPage(false)} />;
  }

  if (showPengaturanPage) {
    return (
      <>
        <PengaturanPage
          settings={settings}
          onClose={() => setShowPengaturanPage(false)}
          onUpdateSettings={(updater) => setSettings(updater)}
          onOpenAppLock={() => {
            setShowPengaturanPage(false);
            setShowAppLockPage(true);
          }}
          onOpenSearchPesan={() => {
            setShowPengaturanPage(false);
            setPesanInitialDeleted(false);
            setActiveTab('pesan');
            setFocusSearchTrigger((n) => n + 1);
          }}
          onOpenSorotKata={() => {
            setShowPengaturanPage(false);
            setActiveModal('sorot-kata');
          }}
          onOpenBuatSticker={() => {
            setShowPengaturanPage(false);
            setShowBuatStickerPage(true);
          }}
          onOpenStatistik={() => {
            setShowPengaturanPage(false);
            setActiveTab('beranda');
            setTimeout(() => {
              document
                .getElementById('aktivitas-section')
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 120);
          }}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onDeleteAllMessages={handleDeleteAllMessages}
          onDeleteAllSavedMedia={handleDeleteAllSavedMedia}
          onDeleteAllProfilePhotos={handleDeleteAllProfilePhotos}
          onShowToast={showToast}
        />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  if (showBuatStickerPage) {
    return (
      <>
        <BuatStickerPage
          singleStickers={idbStickers}
          onClose={() => setShowBuatStickerPage(false)}
          onSaveSingleSticker={handleCreateSticker}
          onDeleteSingleSticker={(id) => handleDeleteMediaItem('stiker', id)}
          onShowToast={showToast}
        />
        {toast && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen saverly-grid-bg text-white flex flex-col">
      <TopBar
        onOpenDrawer={() => setDrawerOpen(true)}
        source={settings.source}
        onToggleSource={() => setShowVersionPage(true)}
        onLogoClick={() => setActiveTab('beranda')}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
        {activeTab === 'beranda' && (
          <BerandaPage
            whatsappVersion={whatsappVersion}
            lang={settings.language}
            deviceInfo={deviceInfo}
            prepItems={prepItems}
            logs={logs}
            savedMessagesCount={savedMessagesCount}
            deletedMessagesCount={deletedMessagesCount}
            autoSaveEnabled={settings.autoSaveEnabled}
            dataUsageLabel={dataUsageLabel}
            onSelectTab={(tab, filterDeleted) => {
              if (tab === 'pesan') {
                setPesanInitialDeleted(Boolean(filterDeleted));
              }
              setActiveTab(tab);
            }}
            onOpenSearchPesan={() => {
              setPesanInitialDeleted(false);
              setActiveTab('pesan');
              setFocusSearchTrigger((n) => n + 1);
            }}
            onOpenModal={(modal, prepItem) => {
              if (modal === 'pengaturan') {
                setShowPengaturanPage(true);
                return;
              }
              if (modal === 'buat-sticker') {
                setShowBuatStickerPage(true);
                return;
              }
              if (prepItem) setSelectedPrepId(prepItem.id);
              setActiveModal(modal);
            }}
            onOpenVersionSelect={() => setShowVersionPage(true)}
            onOpenPanduan={() => setShowPanduanPage(true)}
            onOpenAppLock={() => setShowAppLockPage(true)}
            onToggleAutoSave={() =>
              setSettings((prev) => {
                const next = !prev.autoSaveEnabled;
                showToast(
                  next ? 'Otomatis SV diaktifkan.' : 'Otomatis SV dimatikan.'
                );
                return { ...prev, autoSaveEnabled: next };
              })
            }
          />
        )}

        {activeTab === 'status' && (
          <StatusPage
            statuses={statuses}
            lang={settings.language}
            savedStatusCount={savedStatusCount}
            mediaFolderAccess={settings.mediaFolderAccess}
            saveMediaEnabled={settings.saveMedia}
            folderConnected={folderConnected}
            folderNeedsPrompt={folderNeedsPrompt}
            folderName={folderName}
            expectedFolderPath={expectedStatusFolderPath}
            onPickDirectory={handlePickDirectory}
            onFallbackFolderInput={handleFallbackFolderInput}
            onReauthorizeDirectory={handleReauthorizeDirectory}
            onSaveStatus={handleSaveStatus}
            onSaveAll={handleSaveAllStatuses}
            onDeleteStatus={handleDeleteStatus}
            onClearSaved={handleClearSavedStatuses}
            onRefreshStatuses={handleRefreshStatuses}
            onOpenSettings={() => setShowPengaturanPage(true)}
          />
        )}

        {activeTab === 'pesan' && (
          <PesanPage
            chats={visibleChats}
            lang={settings.language}
            activePackage={activePackage}
            highlightedWords={settings.highlightedWords}
            initialFilterDeleted={pesanInitialDeleted}
            focusSearchTrigger={focusSearchTrigger}
            onMarkMessageDeleted={handleMarkMessageDeleted}
            onDeleteMessage={handleDeleteMessage}
            onTogglePinChat={handleTogglePinChat}
            onTogglePinMessage={handleTogglePinMessage}
            onAddMessage={handleAddMessage}
            onAddNewChat={handleAddNewChat}
            onImportChatFile={handleImportChatFile}
            onDeleteChat={handleDeleteChat}
            onClearAllDeleted={handleClearAllDeleted}
          />
        )}

        {activeTab === 'media' && (
          <MediaPage
            media={media}
            lang={settings.language}
            mediaFolderAccess={settings.mediaFolderAccess}
            saveMediaEnabled={settings.saveMedia}
            expectedMediaPath={expectedMediaFolderPath}
            onOpenStickerMaker={() => setShowBuatStickerPage(true)}
            onPickDirectory={handlePickDirectory}
            onFallbackFolderInput={handleFallbackFolderInput}
            onDeleteMediaItem={handleDeleteMediaItem}
            onOpenSettings={() => setShowPengaturanPage(true)}
            onShowToast={showToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        lang={settings.language}
        onSelectTab={(tab) => {
          if (tab !== 'pesan') setPesanInitialDeleted(false);
          setActiveTab(tab);
        }}
        deletedCount={deletedMessagesCount}
      />

      <SideDrawer
        open={drawerOpen}
        lang={settings.language}
        onClose={() => setDrawerOpen(false)}
        isPremium={settings.isPremium}
        batteryPercent={deviceInfo.batteryPercent}
        onNavigateTab={(tab) => {
          if (tab !== 'pesan') setPesanInitialDeleted(false);
          setActiveTab(tab);
        }}
        onOpenSearchPesan={() => {
          setPesanInitialDeleted(false);
          setActiveTab('pesan');
          setFocusSearchTrigger((n) => n + 1);
        }}
        onOpenModal={(modal) => {
          if (modal === 'pengaturan') {
            setShowPengaturanPage(true);
            return;
          }
          if (modal === 'buat-sticker') {
            setShowBuatStickerPage(true);
            return;
          }
          setActiveModal(modal);
        }}
        onOpenPanduan={() => setShowPanduanPage(true)}
        onOpenAppLock={() => setShowAppLockPage(true)}
        autoSaveEnabled={settings.autoSaveEnabled}
        onToggleAutoSave={() =>
          setSettings((prev) => ({
            ...prev,
            autoSaveEnabled: !prev.autoSaveEnabled,
          }))
        }
        onShowToast={showToast}
      />

      <InteractiveModals
        modal={activeModal}
        selectedPrep={selectedPrep}
        settings={settings}
        folderName={folderName}
        onClose={() => setActiveModal(null)}
        onAddHighlightWord={(word: string, color: HighlightColorKey) => {
          setSettings((prev) => {
            const filtered = prev.highlightedWords.filter((item) => {
              const w = typeof item === 'string' ? item : item.word;
              return w.toLowerCase() !== word.toLowerCase();
            });
            return {
              ...prev,
              highlightedWords: [...filtered, { word, color }],
            };
          });
          showToast(`Kata "${word}" ditambahkan ke Sorot Kata.`);
        }}
        onRemoveHighlightWord={(word: string) => {
          setSettings((prev) => ({
            ...prev,
            highlightedWords: prev.highlightedWords.filter((item) => {
              const w = typeof item === 'string' ? item : item.word;
              return w !== word;
            }),
          }));
        }}
        onPickDirectory={handlePickDirectory}
        onDisconnectDirectory={handleDisconnectDirectory}
        onRequestNotificationPerm={handleRequestNotificationPerm}
        onRequestPersistentStorage={handleRequestPersistentStorage}
        onRefreshPermissions={() => refreshPermissions()}
        onToggleAutoReply={(id) =>
          setSettings((prev) => ({
            ...prev,
            autoReplies: prev.autoReplies.map((r) =>
              r.id === id ? { ...r, enabled: !r.enabled } : r
            ),
          }))
        }
        onAddAutoReply={(trigger, reply) => {
          setSettings((prev) => ({
            ...prev,
            autoReplies: [
              ...prev.autoReplies,
              { id: crypto.randomUUID(), trigger, reply, enabled: true },
            ],
          }));
          showToast('Aturan balas otomatis disimpan.');
        }}
        onDeleteAutoReply={(id) =>
          setSettings((prev) => ({
            ...prev,
            autoReplies: prev.autoReplies.filter((r) => r.id !== id),
          }))
        }
        onResetState={handleResetAllData}
        onFallbackFolderInput={handleFallbackFolderInput}
      />

      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
}
