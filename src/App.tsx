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
  AutoResponseHistoryItem,
  AutoSavedStatusRecord,
  LocalMediaItem,
  LockMethod,
  MainTab,
  SavedMessageEntity,
  SaverlySettingsState,
  SourcePackage,
} from './types/saverly';
import {
  DEFAULT_SETTINGS,
  clearAppLock,
  clearAutoResponseCooldownsAndHistory,
  clearAutoSavedStatusesStorage,
  hasLockConfigured,
  loadAutoResponseHistory,
  loadAutoSavedStatuses,
  loadSettings,
  persistAutoSavedStatuses,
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
  parseWhatsAppChatExport,
  processNotificationEvent,
  triggerWebNotification,
} from './services/notificationProcessor';
import {
  clearAllLocalMedia,
  ingestSelectedFiles,
  loadAllMediaItems,
  saveCreatedSticker,
} from './utils/mediaStore';
import {
  clearNativeAllLogs,
  clearNativeAllMessages,
  clearNativeAutoResponseHistory,
  clearNativeConversations,
  deleteNativeThread,
  fetchNativeAutoResponseHistory,
  fetchNativeAutoSavedStatuses,
  fetchNativeMessages,
  getNativePermissionsStatus,
  isNativeAndroid,
  openNativeNotificationSettings,
  requestNativeAllFilesAccess,
  requestNativePostNotifications,
  saveNativeSticker,
  scanNativeMediaAndStatuses,
  setNativeForegroundService,
  subscribeNativeNotifications,
  syncNativeSettings,
} from './services/nativeBridge';
import { LockScreen } from './components/LockScreen';
import { BerandaScreen } from './components/BerandaScreen';
import { StatusScreen } from './components/StatusScreen';
import { PesanScreen, normalizeThreadTitle } from './components/PesanScreen';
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

async function compressDataUrlForAutoSv(dataUrl: string): Promise<{
  dataUrl: string;
  sizeBytes: number;
}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxEdge = 1280;
        let w = img.naturalWidth || 720;
        let h = img.naturalHeight || 720;
        if (w > maxEdge || h > maxEdge) {
          const ratio = Math.min(maxEdge / w, maxEdge / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, sizeBytes: dataUrl.length });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        const approxBytes = Math.round((compressed.length * 3) / 4);
        resolve({ dataUrl: compressed, sizeBytes: approxBytes });
      } catch {
        resolve({ dataUrl, sizeBytes: dataUrl.length });
      }
    };
    img.onerror = () => resolve({ dataUrl, sizeBytes: dataUrl.length });
    img.src = dataUrl;
  });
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
  const [autoResponseHistory, setAutoResponseHistory] = useState<
    AutoResponseHistoryItem[]
  >(() => loadAutoResponseHistory());
  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);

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
  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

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

  const refreshMedia = useCallback(async () => {
    if (!settings.mediaFolderAccess) {
      setMediaItems([]);
      return;
    }
    if (isNativeAndroid()) {
      const nativeItems = await scanNativeMediaAndStatuses();
      if (nativeItems) {
        setMediaItems(nativeItems);
        return;
      }
    }
    const loaded = await loadAllMediaItems();
    setMediaItems(loaded);
  }, [settings.mediaFolderAccess]);

  const handleSyncAutoSavedStatuses = useCallback(
    (items: AutoSavedStatusRecord[]) => {
      setAutoSavedStatuses(persistAutoSavedStatuses(items));
    },
    []
  );

  const handleSyncAutoResponseHistory = useCallback(
    (items: AutoResponseHistoryItem[]) => {
      setAutoResponseHistory(items);
    },
    []
  );

  const syncFromNativeAndroid = useCallback(async () => {
    if (!isNativeAndroid()) return;
    const [permStatus, nativeData, nativeAutoSaved, nativeAutoReplies] =
      await Promise.all([
        getNativePermissionsStatus(),
        fetchNativeMessages(),
        fetchNativeAutoSavedStatuses(),
        fetchNativeAutoResponseHistory(),
      ]);
    if (permStatus) {
      updateSettings((prev) => {
        if (
          prev.listenerEnabled === permStatus.notificationListener &&
          prev.mediaPermGranted === permStatus.allFilesAccess
        ) {
          return prev;
        }
        return {
          ...prev,
          listenerEnabled: permStatus.notificationListener,
          mediaPermGranted: permStatus.allFilesAccess,
        };
      });
      setBrowserNotifPermission(
        permStatus.postNotifications ? 'granted' : 'default'
      );
    }
    if (nativeData) {
      setMessages(persistMessages(nativeData.messages));
      setActivityLogs(persistActivityLogs(nativeData.logs));
    }
    if (nativeAutoSaved) {
      setAutoSavedStatuses(persistAutoSavedStatuses(nativeAutoSaved));
    }
    if (nativeAutoReplies) {
      setAutoResponseHistory(nativeAutoReplies);
    }
    await refreshMedia();
  }, [refreshMedia, updateSettings]);

  useEffect(() => {
    refreshMedia();
  }, [refreshMedia]);

  useEffect(() => {
    void syncNativeSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void syncFromNativeAndroid();

    const handleResume = () => {
      void syncFromNativeAndroid();
    };
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    const listenerPromise = subscribeNativeNotifications(() => {
      void syncFromNativeAndroid();
    });

    return () => {
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
      if (listenerPromise) {
        void listenerPromise.then((handle) => handle.remove());
      }
    };
  }, [syncFromNativeAndroid]);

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

  const handleRequestBrowserNotif = async () => {
    if (isNativeAndroid()) {
      await requestNativePostNotifications();
      setTimeout(() => {
        void syncFromNativeAndroid();
      }, 600);
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Browser tidak mendukung Web Notifications.');
      return;
    }
    if (Notification.permission === 'granted') {
      showToast('Izin notifikasi sudah aktif.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifPermission(result);
      showToast(
        result === 'granted'
          ? 'Izin notifikasi diaktifkan.'
          : 'Izin notifikasi ditolak.'
      );
    } catch {
      showToast('Gagal meminta izin notifikasi.');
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

  const handleSaveSticker = async (
    name: string,
    dataUrl: string,
    mimeType: string
  ) => {
    if (isNativeAndroid()) {
      await saveNativeSticker(name, dataUrl);
      await refreshMedia();
      return;
    }
    const updated = await saveCreatedSticker(name, dataUrl, mimeType);
    updateSettings((prev) => ({ ...prev, mediaPermGranted: true }));
    if (settings.mediaFolderAccess) {
      setMediaItems(updated);
    }
  };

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
    if (result.autoReplySent) {
      setAutoResponseHistory((prev) => [result.autoReplySent!, ...prev].slice(0, 200));
    }
    if (result.alert) {
      triggerWebNotification(result.alert.title, result.alert.body);
      showToast(`${result.alert.title}: ${result.alert.body}`);
    } else if (result.autoReplySent) {
      showToast(`Auto Response terkirim ke ${result.autoReplySent.recipient}.`);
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

  const savedCount = messages.length;
  const deletedCount = useMemo(
    () => messages.filter((m) => m.isDeleted).length,
    [messages]
  );

  const filteredMessages = useMemo(() => {
    if (settings.sourcePackage === 'all') return messages;
    return messages.filter((m) => m.packageName === settings.sourcePackage);
  }, [messages, settings.sourcePackage]);

  const statusItems = useMemo(
    () => mediaItems.filter((item) => item.isStatus),
    [mediaItems]
  );

  const runAutoSvWebPass = useCallback(async (): Promise<number> => {
    if (!settings.autoStatusViewEnabled || statusItems.length === 0) {
      return 0;
    }
    const existingSourceIds = new Set(autoSavedStatuses.map((s) => s.sourceId));
    const candidates = statusItems.filter((item) => {
      if (existingSourceIds.has(item.id)) return false;
      if (settings.autoSvMediaType === 'PHOTO' && item.isVideo) return false;
      if (settings.autoSvMediaType === 'VIDEO' && !item.isVideo) return false;
      return true;
    });

    if (candidates.length === 0) return 0;

    const newRecords: AutoSavedStatusRecord[] = [];
    const newLogs: ActivityLogEntity[] = [];
    let nextLogId =
      activityLogs.reduce((max, item) => Math.max(max, item.id), 0) + 1;

    for (const item of candidates) {
      let storedUrl = item.dataUrl;
      let storedSize = item.sizeBytes;
      if (!item.isVideo && settings.autoSvQuality === 'COMPRESSED' && item.dataUrl) {
        const compressed = await compressDataUrlForAutoSv(item.dataUrl);
        storedUrl = compressed.dataUrl;
        storedSize = compressed.sizeBytes;
      }
      const now = Date.now();
      newRecords.push({
        id: `autosv_${item.id}_${now}`,
        sourceId: item.id,
        fileName: item.name,
        creatorName: 'Status WhatsApp',
        isVideo: item.isVideo,
        mimeType: item.mimeType,
        savedPath:
          settings.autoSvFolderMode === 'CUSTOM' && settings.autoSvCustomFolderLabel
            ? `${settings.autoSvCustomFolderLabel}/${item.name}`
            : `Saverly/AutoSV/${item.name}`,
        dataUrl: storedUrl,
        quality: settings.autoSvQuality,
        sizeBytes: storedSize,
        savedAtMs: now,
      });
      newLogs.push({
        id: nextLogId++,
        dateKey: formatDateKey(now),
        actionType: 'auto_status',
        detail: `Auto SV menyimpan ${item.name}`,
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
    settings.autoSvCustomFolderLabel,
    settings.autoSvFolderMode,
    settings.autoSvMediaType,
    settings.autoSvQuality,
    statusItems,
  ]);

  useEffect(() => {
    if (isNativeAndroid()) return;
    if (!settings.autoStatusViewEnabled || statusItems.length === 0) return;
    void runAutoSvWebPass();
  }, [runAutoSvWebPass, settings.autoStatusViewEnabled, statusItems.length]);

  const lockConfigured = hasLockConfigured(settings);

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

  const handleWipeAllDataAndReset = async () => {
    if (isNativeAndroid()) {
      await Promise.all([
        clearNativeAllMessages(),
        clearNativeAllLogs(),
        clearNativeAutoResponseHistory(),
        syncNativeSettings(DEFAULT_SETTINGS),
      ]);
    }
    clearAppLock();
    clearAutoSavedStatusesStorage();
    clearAutoResponseCooldownsAndHistory();
    saveSettings(DEFAULT_SETTINGS);
    setSettings(DEFAULT_SETTINGS);
    setMessages(persistMessages([]));
    setActivityLogs(persistActivityLogs([]));
    setAutoSavedStatuses([]);
    setAutoResponseHistory([]);
    await clearAllLocalMedia();
    setMediaItems([]);
    setIsLocked(false);
    setActiveTab('BERANDA');
    setOpenAppLockOnSettings(true);
    setShowSettings(true);
    showToast('Semua data SAVERLY dihapus. Silakan buat PIN baru.');
  };

  if (isLocked && lockConfigured) {
    return (
      <LockScreen
        settings={settings}
        onVerifySecret={verifyAppLockSecret}
        onUnlocked={handleUnlocked}
        onWipeAllDataAndReset={handleWipeAllDataAndReset}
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
            setBrowserNotifPermission('granted');
          }
          setOnboardingDone(true);
          void syncFromNativeAndroid();
          void refreshMedia();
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
          autoResponseHistory={autoResponseHistory}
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
          onSetLockSecret={async (method: LockMethod, raw: string) => {
            await setAppLockSecret(method, raw);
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
          onSyncAutoResponseHistory={handleSyncAutoResponseHistory}
          onClearAutoResponseHistory={() => {
            clearAutoResponseCooldownsAndHistory();
            setAutoResponseHistory([]);
          }}
          onSimulateAutoResponse={(sender, text) =>
            handleSubmitNotification({
              rawTitle: sender,
              rawText: text,
              packageName:
                settings.sourcePackage === 'com.whatsapp.w4b'
                  ? 'com.whatsapp.w4b'
                  : 'com.whatsapp',
              conversationTitle: sender,
              isGroupExtra: false,
            })
          }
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
              browserNotifPermission={browserNotifPermission}
              onChangeSource={(pkg: SourcePackage) =>
                updateSettings((prev) => ({ ...prev, sourcePackage: pkg }))
              }
              onOpenSettings={() => setShowSettings(true)}
              onOpenNotifCaptureModal={() => {
                if (isNativeAndroid() && !settings.listenerEnabled) {
                  void openNativeNotificationSettings();
                } else {
                  setShowCaptureModal(true);
                }
              }}
              onRequestBrowserNotif={handleRequestBrowserNotif}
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
              mediaPermGranted={settings.mediaPermGranted}
              mediaFolderEnabled={settings.mediaFolderAccess}
              onFilesSelected={handleFilesSelected}
              onRefresh={refreshMedia}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'PESAN' && (
            <PesanScreen
              messages={filteredMessages}
              mediaItems={mediaItems}
              highlightedWords={settings.highlightedWords}
              onClearConversations={(titles) => {
                if (isNativeAndroid()) {
                  void clearNativeConversations(titles);
                }
                const titleSet = new Set(titles.map((t) => normalizeThreadTitle(t)));
                setMessages((prev) =>
                  persistMessages(
                    prev.filter(
                      (m) =>
                        !titleSet.has(
                          normalizeThreadTitle(m.conversationTitle || m.sender)
                        ) && !titleSet.has(normalizeThreadTitle(m.sender))
                    )
                  )
                );
              }}
              onDeleteThread={(conversationTitle, isGroup) => {
                if (isNativeAndroid()) {
                  void deleteNativeThread(conversationTitle, isGroup);
                }
                const normTarget = normalizeThreadTitle(conversationTitle);
                setMessages((prev) =>
                  persistMessages(
                    prev.filter((m) => {
                      const normItem = normalizeThreadTitle(
                        m.conversationTitle || m.sender
                      );
                      return !(
                        normItem === normTarget &&
                        Boolean(m.isGroup) === Boolean(isGroup)
                      );
                    })
                  )
                );
              }}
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
              onSaveSticker={handleSaveSticker}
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
