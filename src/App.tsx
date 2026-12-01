import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Folder,
  Home,
  MessageSquare,
  Settings,
} from 'lucide-react';
import {
  ActivityLogEntity,
  AutoSavedStatusRecord,
  LocalMediaItem,
  LockMethod,
  LockPrimaryMethod,
  LockTimeoutMode,
  MainTab,
  SavedMessageEntity,
  SaverlySettingsState,
  SourcePackage,
} from './types/saverly';
import {
  clearAppLock,
  getLastBackgroundAtMs,
  hasLockConfigured,
  loadAutoSavedStatuses,
  loadSettings,
  persistAutoSavedStatuses,
  saveLastBackgroundAtMs,
  saveSettings,
  setAppLockSecret,
  verifyAppLockSecret,
} from './data/settingsRepository';
import {
  formatDateKey,
  loadActivityLogs,
  loadMessages,
  persistActivityLogs,
  persistMessages,
} from './data/saverlyDatabase';
import {
  NotificationPayloadInput,
  isAllowedWhatsAppPackage,
  isOwnAccountSender,
  normalizeConversationKey,
  parseWhatsAppChatExport,
  processNotificationEvent,
} from './services/notificationProcessor';
import {
  ingestSelectedFiles,
  loadAllMediaItems,
} from './utils/mediaStore';
import {
  attachNativeMessageMedia,
  clearNativeAllLogs,
  clearNativeAllMessages,
  clearNativeConversations,
  deleteNativeThread,
  fetchNativeAutoSavedStatuses,
  fetchNativeMessages,
  getNativePermissionsStatus,
  isNativeAndroid,
  openNativeNotificationSettings,
  requestNativeAllFilesAccess,
  requestNativePostNotifications,
  requestNativeReadMediaPermissions,
  scanNativeMediaAndStatuses,
  scanNativeStatusesPaged,
  setNativeForegroundService,
  setNativeSecureFlag,
  subscribeNativeNotifications,
  syncNativeSettings,
} from './services/nativeBridge';
import { LockScreen } from './components/LockScreen';
import { BerandaScreen } from './components/BerandaScreen';
import { StatusScreen } from './components/StatusScreen';
import { PesanScreen } from './components/PesanScreen';
import { MediaGalleryScreen } from './components/MediaGalleryScreen';
import { PengaturanScreen } from './components/PengaturanScreen';
import { CaptureMessageModal } from './components/CaptureMessageModal';
import {
  PermissionOnboardingScreen,
  PermissionSnapshotState,
} from './components/PermissionOnboardingScreen';

const ONBOARDING_STORAGE_KEY = 'saverly_onboarding_done_v1';

const NAV_TABS: {
  id: MainTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'BERANDA', label: 'Beranda', Icon: Home },
  { id: 'STATUS', label: 'Status', Icon: Eye },
  { id: 'PESAN', label: 'Pesan', Icon: MessageSquare },
  { id: 'MEDIA', label: 'Media', Icon: Folder },
];

function formatAutoSvCleanFileName(
  itemName: string,
  creatorName: string,
  timestampMs: number
): string {
  const d = new Date(timestampMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const safeCreator = creatorName
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 24) || 'WhatsApp';
  const dotIdx = itemName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? itemName.slice(dotIdx).toLowerCase() : '.jpg';
  return `SAVERLY_${yyyy}-${mm}-${dd}_${safeCreator}_${hh}${min}${ext}`;
}

export function App() {
  const [settings, setSettings] = useState<SaverlySettingsState>(() =>
    loadSettings()
  );
  const [messages, setMessages] = useState<SavedMessageEntity[]>(() =>
    loadMessages()
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntity[]>(() =>
    loadActivityLogs()
  );
  const [autoSavedStatuses, setAutoSavedStatuses] = useState<
    AutoSavedStatusRecord[]
  >(() => loadAutoSavedStatuses());
  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);
  const [nativeStatusItems, setNativeStatusItems] = useState<LocalMediaItem[]>([]);
  const [statusTotalCount, setStatusTotalCount] = useState<number>(0);
  const [statusHasMore, setStatusHasMore] = useState<boolean>(false);
  const [loadingMoreStatuses, setLoadingMoreStatuses] = useState<boolean>(false);

  const [isLocked, setIsLocked] = useState<boolean>(() =>
    hasLockConfigured(loadSettings())
  );
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showLoading, setShowLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('BERANDA');
  const [showSettings, setShowSettings] = useState(false);
  const [openAppLockOnSettings, setOpenAppLockOnSettings] = useState(false);
  const [showCaptureModal, setShowCaptureModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [postNotifGranted, setPostNotifGranted] = useState<boolean>(false);

  const mediaPickerRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  const updateSettings = useCallback(
    (updater: (prev: SaverlySettingsState) => SaverlySettingsState) => {
      setSettings((prev) => {
        const next = updater(prev);
        saveSettings(next);
        return next;
      });
    },
    []
  );

  const refreshMedia = useCallback(async (): Promise<number> => {
    if (!settings.mediaFolderAccess) {
      setMediaItems([]);
      return 0;
    }
    if (isNativeAndroid()) {
      const nativeItems = await scanNativeMediaAndStatuses();
      if (nativeItems) {
        setMediaItems(nativeItems);
        return nativeItems.length;
      }
    }
    const loaded = await loadAllMediaItems();
    setMediaItems(loaded);
    return loaded.length;
  }, [settings.mediaFolderAccess]);

  const refreshStatusesFirstPage = useCallback(async (): Promise<number> => {
    if (!settings.mediaFolderAccess) {
      setNativeStatusItems([]);
      setStatusTotalCount(0);
      setStatusHasMore(false);
      return 0;
    }
    if (isNativeAndroid()) {
      const page = await scanNativeStatusesPaged(0, 20);
      if (page) {
        setNativeStatusItems(page.items);
        setStatusTotalCount(page.totalCount);
        setStatusHasMore(page.hasMore);
        return page.totalCount;
      }
    }
    const loaded = await loadAllMediaItems();
    setMediaItems(loaded);
    return loaded.filter((i) => i.isStatus).length;
  }, [settings.mediaFolderAccess]);

  const loadMoreStatuses = useCallback(async (): Promise<void> => {
    if (!isNativeAndroid() || loadingMoreStatuses || !statusHasMore) return;
    setLoadingMoreStatuses(true);
    try {
      const page = await scanNativeStatusesPaged(nativeStatusItems.length, 20);
      if (page) {
        setNativeStatusItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          const merged = [...prev];
          for (const item of page.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setStatusTotalCount(page.totalCount);
        setStatusHasMore(page.hasMore);
      }
    } finally {
      setLoadingMoreStatuses(false);
    }
  }, [loadingMoreStatuses, nativeStatusItems.length, statusHasMore]);

  const handleSyncAutoSavedStatuses = useCallback(
    (items: AutoSavedStatusRecord[]) => {
      setAutoSavedStatuses(persistAutoSavedStatuses(items));
    },
    []
  );

  const syncFromNativeAndroid = useCallback(async () => {
    if (!isNativeAndroid()) return;
    const [permStatus, nativeData, nativeAutoSaved] = await Promise.all([
      getNativePermissionsStatus(),
      fetchNativeMessages(),
      fetchNativeAutoSavedStatuses(),
    ]);
    if (permStatus) {
      const effectiveMediaPerm = Boolean(
        permStatus.canReadMedia ?? permStatus.allFilesAccess
      );
      updateSettings((prev) => {
        if (
          prev.listenerEnabled === permStatus.notificationListener &&
          prev.mediaPermGranted === effectiveMediaPerm
        ) {
          return prev;
        }
        return {
          ...prev,
          listenerEnabled: permStatus.notificationListener,
          mediaPermGranted: effectiveMediaPerm,
        };
      });
      setPostNotifGranted(Boolean(permStatus.postNotifications));
    }
    if (nativeData) {
      setMessages(persistMessages(nativeData.messages));
      setActivityLogs(persistActivityLogs(nativeData.logs));
    }
    if (nativeAutoSaved) {
      setAutoSavedStatuses(persistAutoSavedStatuses(nativeAutoSaved));
    }
  }, [updateSettings]);

  useEffect(() => {
    if (!isNativeAndroid()) {
      void refreshMedia();
    }
  }, [refreshMedia]);

  useEffect(() => {
    void syncNativeSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void syncFromNativeAndroid();

    const handleVisibilityResume = () => {
      if (!document.hidden) {
        void syncFromNativeAndroid();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityResume);

    const listenerPromise = subscribeNativeNotifications(() => {
      void syncFromNativeAndroid();
    });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityResume);
      if (listenerPromise) {
        void listenerPromise.then((handle) => handle.remove());
      }
    };
  }, [syncFromNativeAndroid]);

  useEffect(() => {
    if (activeTab === 'BERANDA') {
      if (isNativeAndroid()) {
        void syncFromNativeAndroid();
      }
    } else if (activeTab === 'STATUS') {
      if (isNativeAndroid()) {
        if (nativeStatusItems.length === 0) {
          void refreshStatusesFirstPage();
        }
      } else {
        void refreshMedia();
      }
    } else if (activeTab === 'PESAN') {
      if (isNativeAndroid()) {
        void syncFromNativeAndroid();
        if (mediaItems.length === 0 && settings.mediaFolderAccess) {
          void refreshMedia();
        }
      } else {
        void refreshMedia();
      }
    } else if (activeTab === 'MEDIA') {
      void refreshMedia();
    }
  }, [
    activeTab,
    mediaItems.length,
    nativeStatusItems.length,
    refreshMedia,
    refreshStatusesFirstPage,
    settings.mediaFolderAccess,
    syncFromNativeAndroid,
  ]);

  // Auto-delete old messages when enabled
  useEffect(() => {
    if (!settings.autoDeleteOld) return;
    const cutoff = Date.now() - settings.autoDeleteDays * 24 * 60 * 60 * 1000;
    setMessages((prev) => {
      const pruned = prev.filter((m) => m.timestamp >= cutoff);
      if (pruned.length === prev.length) return prev;
      return persistMessages(pruned);
    });
  }, [settings.autoDeleteOld, settings.autoDeleteDays]);

  const handleRequestPostNotifications = async () => {
    if (!isNativeAndroid()) {
      showToast('Izin Notifikasi Saverly hanya berlaku pada perangkat Android.');
      return;
    }
    const snap = await requestNativePostNotifications();
    if (snap) {
      setPostNotifGranted(Boolean(snap.postNotifications));
      showToast(
        snap.postNotifications
          ? 'Izin Notifikasi Saverly diaktifkan.'
          : 'Izin Notifikasi Saverly belum diizinkan.'
      );
    } else {
      await syncFromNativeAndroid();
    }
  };

  const handleFilesSelected = async (
    files: FileList,
    forceStatus?: boolean
  ) => {
    try {
      const updated = await ingestSelectedFiles(files, forceStatus);
      updateSettings((prev) => ({ ...prev, mediaPermGranted: true }));
      if (settings.mediaFolderAccess) {
        setMediaItems(updated);
      }
      showToast('Media lokal berhasil dimuat ke SAVERLY.');
    } catch {
      showToast('Gagal membaca file media.');
    }
  };

  const handleAttachMessageMedia = useCallback(
    (
      messageId: number,
      mediaPath: string,
      mediaUrl: string,
      mediaType: 'PHOTO' | 'VIDEO' | 'STICKER'
    ) => {
      if (isNativeAndroid()) {
        void attachNativeMessageMedia(messageId, mediaPath, mediaType);
      }
      setMessages((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (m.id !== messageId) return m;
          if (
            m.mediaPath === mediaPath &&
            m.mediaUrl === mediaUrl &&
            m.mediaType === mediaType
          ) {
            return m;
          }
          changed = true;
          return { ...m, mediaPath, mediaUrl, mediaType };
        });
        return changed ? persistMessages(next) : prev;
      });
    },
    []
  );

  const handleRequestChatMediaPermission = useCallback(async () => {
    if (isNativeAndroid()) {
      const status = await requestNativeReadMediaPermissions();
      if (!status?.canReadMedia) {
        await requestNativeAllFilesAccess();
      }
      await syncFromNativeAndroid();
      return;
    }
    mediaPickerRef.current?.click();
  }, [syncFromNativeAndroid]);

  const handleSubmitNotification = (payload: NotificationPayloadInput) => {
    const result = processNotificationEvent(
      payload,
      messages,
      activityLogs,
      settings
    );
    if (result.status === 'ignored') {
      showToast(
        'Notifikasi diabaikan (cek filter sumber/grup atau duplikat 3 detik).'
      );
      return;
    }
    setMessages(persistMessages(result.messages));
    setActivityLogs(persistActivityLogs(result.logs));
    if (result.alert) {
      showToast(`${result.alert.title}: ${result.alert.body}`);
    } else if (result.status === 'marked_deleted') {
      showToast('Pesan sebelumnya ditandai sebagai DIHAPUS.');
    } else {
      showToast('Pesan tersimpan ke database lokal.');
    }
  };

  const handleImportChatFile = (
    content: string,
    packageName: 'com.whatsapp' | 'com.whatsapp.w4b'
  ) => {
    const entries = parseWhatsAppChatExport(content, packageName);
    if (entries.length === 0) {
      showToast('Tidak ada baris chat WhatsApp yang cocok dalam file .txt.');
      return;
    }
    let nextMsgs = [...messages];
    let nextLogs = [...activityLogs];
    let savedNew = 0;

    for (const entry of entries) {
      const res = processNotificationEvent(entry, nextMsgs, nextLogs, settings);
      if (res.status !== 'ignored') {
        nextMsgs = res.messages;
        nextLogs = res.logs;
        savedNew++;
      }
    }

    setMessages(persistMessages(nextMsgs));
    setActivityLogs(persistActivityLogs(nextLogs));
    showToast(`Berhasil mengimpor ${savedNew} pesan dari file ekspor chat.`);
    setShowCaptureModal(false);
  };

  const validWhatsAppMessages = useMemo(
    () =>
      messages.filter(
        (m) =>
          isAllowedWhatsAppPackage(m.packageName) &&
          !isOwnAccountSender(m.sender)
      ),
    [messages]
  );

  const savedCount = validWhatsAppMessages.length;
  const deletedCount = useMemo(
    () => validWhatsAppMessages.filter((m) => m.isDeleted).length,
    [validWhatsAppMessages]
  );

  const filteredMessages = useMemo(() => {
    if (settings.sourcePackage === 'all') return validWhatsAppMessages;
    return validWhatsAppMessages.filter(
      (m) => m.packageName === settings.sourcePackage
    );
  }, [validWhatsAppMessages, settings.sourcePackage]);

  const statusItems = useMemo(
    () =>
      isNativeAndroid()
        ? nativeStatusItems
        : mediaItems.filter((item) => item.isStatus),
    [mediaItems, nativeStatusItems]
  );

  const runAutoSvWebPass = useCallback(async (): Promise<number> => {
    if (!settings.autoStatusViewEnabled || statusItems.length === 0) {
      return 0;
    }
    const existingSourceIds = new Set(autoSavedStatuses.map((s) => s.sourceId));
    const existingFileNames = new Set(autoSavedStatuses.map((s) => s.fileName));
    const excludedSet = new Set(
      settings.autoSvExcludedNames.map((n) => n.trim().toLowerCase())
    );

    const candidates = statusItems.filter((item) => {
      if (item.sizeBytes <= 0) return false;
      if (existingSourceIds.has(item.id)) return false;
      if (settings.autoSvMediaType === 'PHOTO' && item.isVideo) return false;
      if (settings.autoSvMediaType === 'VIDEO' && !item.isVideo) return false;
      const creatorName = (item.filePath || '').toLowerCase().includes('w4b')
        ? 'Kontak WA Business'
        : 'Kontak WhatsApp';
      if (
        settings.autoSvTargetMode === 'EXCEPT_HIDDEN' &&
        excludedSet.has(creatorName.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    if (candidates.length === 0) return 0;

    const newRecords: AutoSavedStatusRecord[] = [];
    const newLogs: ActivityLogEntity[] = [];
    let nextLogId =
      activityLogs.reduce((max, item) => Math.max(max, item.id), 0) + 1;

    for (const item of candidates) {
      const creatorName = (item.filePath || '').toLowerCase().includes('w4b')
        ? 'Kontak WA Business'
        : 'Kontak WhatsApp';
      const ts = item.lastModifiedMs || Date.now();
      const cleanName = formatAutoSvCleanFileName(item.name, creatorName, ts);
      if (existingFileNames.has(cleanName)) continue;
      existingFileNames.add(cleanName);

      const now = Date.now();
      newRecords.push({
        id: `autosv_${item.id}_${now}`,
        sourceId: item.id,
        fileName: cleanName,
        creatorName,
        isVideo: item.isVideo,
        mimeType: item.mimeType,
        savedPath: `SAVERLY/AutoSV/${cleanName}`,
        dataUrl: item.dataUrl,
        thumbnailUrl: item.thumbnailUrl,
        quality: 'ORIGINAL',
        sizeBytes: item.sizeBytes,
        savedAtMs: now,
      });
      newLogs.push({
        id: nextLogId++,
        dateKey: formatDateKey(now),
        actionType: 'auto_status',
        detail: `Auto SV menyimpan ${cleanName}`,
        timestamp: now,
      });
    }

    if (newRecords.length > 0) {
      setAutoSavedStatuses((prev) =>
        persistAutoSavedStatuses([...newRecords, ...prev])
      );
      setActivityLogs((prev) => persistActivityLogs([...newLogs, ...prev]));
    }
    return newRecords.length;
  }, [
    activityLogs,
    autoSavedStatuses,
    settings.autoStatusViewEnabled,
    settings.autoSvExcludedNames,
    settings.autoSvMediaType,
    settings.autoSvTargetMode,
    statusItems,
  ]);

  useEffect(() => {
    if (isNativeAndroid()) return;
    if (!settings.autoStatusViewEnabled || statusItems.length === 0) return;
    void runAutoSvWebPass();
  }, [runAutoSvWebPass, settings.autoStatusViewEnabled, statusItems.length]);

  const lockConfigured = hasLockConfigured(settings);

  // Enforce FLAG_SECURE whenever App Lock is active
  useEffect(() => {
    void setNativeSecureFlag(lockConfigured);
  }, [lockConfigured]);

  // Lock immediately or after 1 minute when app moves to background
  useEffect(() => {
    if (!lockConfigured) return;

    const handleVisibility = () => {
      if (document.hidden) {
        saveLastBackgroundAtMs(Date.now());
        if (settings.lockTimeout === 'IMMEDIATE') {
          setIsLocked(true);
        }
      } else if (settings.lockTimeout === 'ONE_MINUTE') {
        const bgAt = getLastBackgroundAtMs();
        if (bgAt > 0 && Date.now() - bgAt >= 60_000) {
          saveLastBackgroundAtMs(0);
          setIsLocked(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [lockConfigured, settings.lockTimeout]);

  const handleUnlocked = () => {
    setShowLoading(true);
    setTimeout(() => {
      setIsLocked(false);
      setShowLoading(false);
    }, 1800);
  };

  if (showLoading) {
    return (
      <div className="min-h-screen w-full bg-[#000000] flex flex-col items-center justify-between p-8">
        <div />
        <div className="flex flex-col items-center text-center">
          <h1 className="text-[36px] font-bold text-white tracking-[2px]">
            SAVERLY
          </h1>
          <p className="mt-1 text-[11px] font-mono text-[#888888] tracking-[3px]">
            ANDROID NATIVE EDITION
          </p>
          <div className="mt-8 w-[160px] h-[2px] bg-[#222222] rounded-full overflow-hidden">
            <div className="h-full bg-white animate-loading-bar" />
          </div>
        </div>
        <div className="text-xs font-mono text-[#888888]">
          Memverifikasi...
        </div>
      </div>
    );
  }

  const handleResetPinAfterDeviceVerify = async () => {
    clearAppLock();
    const updated = loadSettings();
    setSettings(updated);
    if (isNativeAndroid()) {
      await syncNativeSettings(updated);
    }
    setIsLocked(false);
    setOpenAppLockOnSettings(true);
    setShowSettings(true);
    showToast('Verifikasi kunci layar berhasil. Silakan buat PIN baru.');
  };

  if (isLocked && lockConfigured) {
    return (
      <LockScreen
        settings={settings}
        onVerifySecret={verifyAppLockSecret}
        onUnlocked={handleUnlocked}
        onResetPinAfterDeviceVerify={handleResetPinAfterDeviceVerify}
      />
    );
  }

  if (!onboardingDone) {
    return (
      <PermissionOnboardingScreen
        onComplete={(snapshot: PermissionSnapshotState) => {
          try {
            localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
          } catch {
            // Ignore storage errors cleanly
          }
          updateSettings((prev) => ({
            ...prev,
            mediaPermGranted:
              snapshot.allFilesAccess || snapshot.safFolder || prev.mediaPermGranted,
            listenerEnabled: snapshot.notifications,
          }));
          if (snapshot.notifications) {
            setPostNotifGranted(true);
          }
          setOnboardingDone(true);
          void syncFromNativeAndroid();
        }}
      />
    );
  }

  if (showSettings) {
    return (
      <>
        <PengaturanScreen
          settings={settings}
          hasLockConfigured={lockConfigured}
          initialDialog={openAppLockOnSettings ? 'APP_LOCK' : 'NONE'}
          autoSavedStatuses={autoSavedStatuses}
          onClose={() => {
            setOpenAppLockOnSettings(false);
            setShowSettings(false);
          }}
          onUpdateSettings={updateSettings}
          onToggleForegroundService={(enabled) => {
            if (isNativeAndroid()) {
              void setNativeForegroundService(enabled);
            }
            updateSettings((prev) => ({
              ...prev,
              foregroundServiceEnabled: enabled,
            }));
            showToast(
              enabled
                ? 'Layanan latar belakang aktif.'
                : 'Layanan latar belakang dihentikan.'
            );
          }}
          onSetLockSecret={async (
            method: LockMethod,
            raw: string,
            extra?: { primaryMode?: LockPrimaryMethod; lockTimeout?: LockTimeoutMode }
          ) => {
            await setAppLockSecret(method, raw, extra);
            setSettings(loadSettings());
          }}
          onClearLock={() => {
            clearAppLock();
            setSettings(loadSettings());
          }}
          onDeleteAllMessages={() => {
            if (isNativeAndroid()) {
              void clearNativeAllMessages();
            }
            setMessages(persistMessages([]));
          }}
          onDeleteAllLogs={() => {
            if (isNativeAndroid()) {
              void clearNativeAllLogs();
            }
            setActivityLogs(persistActivityLogs([]));
          }}
          onSyncAutoSavedStatuses={handleSyncAutoSavedStatuses}
          onRunAutoSvWeb={runAutoSvWebPass}
          onDeleteAutoSavedStatus={async (id) => {
            const next = autoSavedStatuses.filter((item) => item.id !== id);
            setAutoSavedStatuses(persistAutoSavedStatuses(next));
          }}
          onShowToast={showToast}
        />
        <ToastBanner text={toast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-grid-pattern text-white flex flex-col md:flex-row">
      <input
        ref={mediaPickerRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesSelected(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Desktop Sidebar Rail */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 bg-[#121212] border-r border-[#262626] p-4 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <span className="text-xl font-extrabold tracking-wide text-white">
              SAVERLY
            </span>
          </div>

          <nav className="space-y-1">
            {NAV_TABS.map(({ id, label, Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-[#0A0A0A] text-white border border-[#262626]'
                      : 'text-[#888888] hover:text-white hover:bg-[#181818]'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      selected ? 'text-[#FF6B00]' : ''
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setShowSettings(true)}
          className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-[#888888] hover:text-white hover:bg-[#181818] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Settings className="w-[18px] h-[18px] shrink-0" />
          <span>Pengaturan</span>
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        <div className="max-w-5xl mx-auto px-4 py-4 md:px-8 md:py-6">
          {activeTab === 'BERANDA' && (
            <BerandaScreen
              settings={settings}
              savedCount={savedCount}
              deletedCount={deletedCount}
              activityLogs={activityLogs}
              postNotifGranted={postNotifGranted}
              onChangeSource={(pkg: SourcePackage) =>
                updateSettings((prev) => ({ ...prev, sourcePackage: pkg }))
              }
              onOpenSettings={() => setShowSettings(true)}
              onOpenNotificationListenerSettings={() => {
                if (isNativeAndroid()) {
                  void openNativeNotificationSettings();
                } else {
                  setShowCaptureModal(true);
                }
              }}
              onRequestPostNotifications={() => void handleRequestPostNotifications()}
              onRequestMediaAccess={() => {
                if (isNativeAndroid() && !settings.mediaPermGranted) {
                  void requestNativeAllFilesAccess();
                } else {
                  mediaPickerRef.current?.click();
                }
              }}
              onToggleForegroundService={() => {
                const next = !settings.foregroundServiceEnabled;
                if (isNativeAndroid()) {
                  void setNativeForegroundService(next);
                }
                updateSettings((prev) => ({
                  ...prev,
                  foregroundServiceEnabled: next,
                }));
                showToast(
                  next
                    ? 'Layanan latar belakang aktif.'
                    : 'Layanan latar belakang dihentikan.'
                );
              }}
            />
          )}

          {activeTab === 'STATUS' && (
            <StatusScreen
              items={statusItems}
              totalCount={isNativeAndroid() ? statusTotalCount : statusItems.length}
              hasMore={isNativeAndroid() ? statusHasMore : false}
              loadingMore={loadingMoreStatuses}
              mediaPermGranted={settings.mediaPermGranted}
              mediaFolderEnabled={settings.mediaFolderAccess}
              onFilesSelected={handleFilesSelected}
              onRefresh={isNativeAndroid() ? refreshStatusesFirstPage : refreshMedia}
              onLoadMore={loadMoreStatuses}
              onExcludeAutoSvCreator={(creatorName) => {
                updateSettings((prev) => ({
                  ...prev,
                  autoSvTargetMode: 'EXCEPT_HIDDEN',
                  autoSvExcludedNames: Array.from(
                    new Set([...prev.autoSvExcludedNames, creatorName])
                  ),
                }));
              }}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'PESAN' && (
            <PesanScreen
              messages={filteredMessages}
              mediaItems={mediaItems}
              mediaPermGranted={settings.mediaPermGranted}
              highlightedWords={settings.highlightedWords}
              onClearConversations={(titles) => {
                if (isNativeAndroid()) {
                  void clearNativeConversations(titles);
                }
                const keySet = new Set(
                  titles.map((t) => normalizeConversationKey(t)).filter(Boolean)
                );
                setMessages((prev) =>
                  persistMessages(
                    prev.filter(
                      (m) =>
                        !keySet.has(
                          normalizeConversationKey(m.conversationTitle || m.sender)
                        ) && !keySet.has(normalizeConversationKey(m.sender))
                    )
                  )
                );
              }}
              onDeleteThread={(conversationTitle, isGroup) => {
                if (isNativeAndroid()) {
                  void deleteNativeThread(conversationTitle, isGroup);
                }
                const normTarget = normalizeConversationKey(conversationTitle);
                setMessages((prev) =>
                  persistMessages(
                    prev.filter((m) => {
                      const normItem = normalizeConversationKey(
                        m.conversationTitle || m.sender
                      );
                      return normItem !== normTarget;
                    })
                  )
                );
              }}
              onAttachMessageMedia={handleAttachMessageMedia}
              onRequestMediaPermission={() => void handleRequestChatMediaPermission()}
              onOpenCaptureModal={() => setShowCaptureModal(true)}
              onRefresh={refreshMedia}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'MEDIA' && (
            <MediaGalleryScreen
              emptyTitle="Belum ada media tersimpan"
              emptySubtitle="Pilih foto dan video WhatsApp dari perangkat untuk menyimpannya di brankas media lokal."
              items={mediaItems}
              mediaPermGranted={settings.mediaPermGranted}
              mediaFolderEnabled={settings.mediaFolderAccess}
              onFilesSelected={handleFilesSelected}
              onRefresh={refreshMedia}
              onShowToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (height 64px <= 15% cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#121212] border-t border-[#262626] grid grid-cols-4 items-center">
        {NAV_TABS.map(({ id, label, Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="h-full flex flex-col items-center justify-center gap-1 cursor-pointer"
            >
              <div
                className={`px-4 py-1 rounded-full transition-colors ${
                  selected ? 'bg-[#0A0A0A]' : 'bg-transparent'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    selected ? 'text-[#FF6B00]' : 'text-[#888888]'
                  }`}
                />
              </div>
              <span
                className={`text-[11px] font-medium leading-none whitespace-nowrap ${
                  selected ? 'text-white' : 'text-[#888888]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {showCaptureModal && (
        <CaptureMessageModal
          settings={settings}
          onClose={() => setShowCaptureModal(false)}
          onToggleListener={(enabled) => {
            updateSettings((prev) => ({ ...prev, listenerEnabled: enabled }));
            showToast(
              enabled
                ? 'Listener penangkapan diaktifkan.'
                : 'Listener penangkapan dinonaktifkan.'
            );
          }}
          onSubmitNotification={handleSubmitNotification}
          onImportChatFile={handleImportChatFile}
        />
      )}

      <ToastBanner text={toast} />
    </div>
  );
}

const ToastBanner: React.FC<{ text: string | null }> = ({ text }) => {
  if (!text) return null;
  return (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#181818] border border-[#262626] text-xs font-medium text-white shadow-lg max-w-[90vw] text-center">
      {text}
    </div>
  );
};

export default App;
