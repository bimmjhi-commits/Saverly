/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { INITIAL_STATE } from './data/initialState';
import {
  MediaCategoryKey,
  ModalType,
  PrepItem,
  SaverlyState,
  TabKey,
} from './types';
import { SplashScreen } from './components/SplashScreen';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { SideDrawer } from './components/SideDrawer';
import { BerandaPage } from './components/pages/BerandaPage';
import { StatusPage } from './components/pages/StatusPage';
import { PesanPage } from './components/pages/PesanPage';
import { MediaPage } from './components/pages/MediaPage';
import { DeveloperPage } from './components/pages/DeveloperPage';
import { InteractiveModals } from './components/modals/InteractiveModals';

const STORAGE_KEY = 'saverly_app_state_v1';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedPrepId, setSelectedPrepId] = useState<string | null>(null);
  const [pesanInitialDeleted, setPesanInitialDeleted] = useState(false);
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [state, setState] = useState<SaverlyState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as SaverlyState;
      }
    } catch {
      // Fallback to initial state
    }
    return INITIAL_STATE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!showSplash) return;
    const timer = setTimeout(() => setShowSplash(false), 1500);
    return () => clearTimeout(timer);
  }, [showSplash]);

  // Attempt to read real battery level if browser supports Battery Status API
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number }>;
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          const pct = Math.round(bat.level * 100);
          if (pct > 0 && pct <= 100) {
            setState((prev) => ({ ...prev, batteryPercent: pct }));
          }
        })
        .catch(() => {});
    }
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  // Dynamic metrics derived from real app state
  const savedMessagesCount = useMemo(
    () => state.chats.reduce((acc, c) => acc + c.messages.length, 0),
    [state.chats]
  );

  const deletedMessagesCount = useMemo(
    () =>
      state.chats.reduce(
        (acc, c) => acc + c.messages.filter((m) => m.deleted).length,
        0
      ),
    [state.chats]
  );

  const dataUsageMb = useMemo(() => {
    const msgMb = savedMessagesCount * 0.05;
    const savedStatusMb = state.statuses
      .filter((s) => s.saved)
      .reduce((sum, s) => sum + s.sizeMb, 0);
    const mediaItemsMb = Object.values(state.media).reduce((sum, cat) => {
      const itemsKb = cat.items.reduce((k, i) => k + i.sizeKb, 0);
      return sum + itemsKb / 1024;
    }, 0);
    const total = 1.4 + msgMb + savedStatusMb + mediaItemsMb * 0.35;
    return total.toFixed(1);
  }, [savedMessagesCount, state.statuses, state.media]);

  const selectedPrep: PrepItem | null = useMemo(
    () => state.prepItems.find((p) => p.id === selectedPrepId) ?? null,
    [state.prepItems, selectedPrepId]
  );

  // Handlers
  const handleToggleSource = () => {
    setState((prev) => {
      const next = prev.source === 'WhatsApp' ? 'WA Business' : 'WhatsApp';
      showToast(`Sumber dialihkan ke ${next}`);
      return { ...prev, source: next };
    });
  };

  const bumpTodayActivity = (
    prev: SaverlyState,
    deltas: { pesan?: number; dihapus?: number; media?: number; status?: number }
  ) => {
    const nextActivity = [...prev.activity];
    const lastIdx = nextActivity.length - 1;
    if (lastIdx >= 0) {
      const last = nextActivity[lastIdx];
      nextActivity[lastIdx] = {
        ...last,
        pesan: Math.max(0, last.pesan + (deltas.pesan ?? 0)),
        dihapus: Math.max(0, last.dihapus + (deltas.dihapus ?? 0)),
        media: Math.max(0, last.media + (deltas.media ?? 0)),
        status: Math.max(0, last.status + (deltas.status ?? 0)),
      };
    }
    return nextActivity;
  };

  const handleSaveStatus = (id: string) => {
    setState((prev) => {
      const target = prev.statuses.find((s) => s.id === id);
      if (!target) return prev;
      const nowSaved = !target.saved;
      showToast(
        nowSaved
          ? `Status ${target.author} disimpan ke SAVERLY.`
          : `Status ${target.author} batal disimpan.`
      );
      return {
        ...prev,
        statuses: prev.statuses.map((s) =>
          s.id === id ? { ...s, saved: nowSaved } : s
        ),
        activity: bumpTodayActivity(prev, {
          status: nowSaved ? 1 : -1,
          media: nowSaved ? 1 : 0,
        }),
      };
    });
  };

  const handleSaveAllStatuses = () => {
    setState((prev) => {
      const unsaved = prev.statuses.filter((s) => !s.saved).length;
      if (unsaved === 0) {
        showToast('Semua status sudah tersimpan.');
        return prev;
      }
      showToast(`${unsaved} status berhasil disimpan ke SAVERLY.`);
      return {
        ...prev,
        statuses: prev.statuses.map((s) => ({ ...s, saved: true })),
        activity: bumpTodayActivity(prev, { status: unsaved, media: unsaved }),
      };
    });
  };

  const handleDeleteStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.filter((s) => s.id !== id),
    }));
    showToast('Status dihapus dari daftar.');
  };

  const handleClearSavedStatuses = () => {
    setState((prev) => {
      const remaining = prev.statuses.filter((s) => !s.saved);
      if (remaining.length === prev.statuses.length) {
        showToast('Belum ada status tersimpan untuk dibersihkan.');
        return prev;
      }
      showToast('Status yang sudah disimpan dibersihkan dari daftar.');
      return { ...prev, statuses: remaining };
    });
  };

  const handleRefreshStatuses = () => {
    setState((prev) => {
      const nextNum = prev.statuses.length + 1;
      const newStatus = {
        id: `st-${Date.now()}`,
        type: (nextNum % 3 === 0 ? 'video' : 'photo') as 'photo' | 'video',
        author: `Update #${nextNum}`,
        hoursLeft: 24,
        saved: false,
        sizeMb: 1.1,
        caption: `Status baru terdeteksi #${nextNum}`,
        cardTitle: `STATUS BARU #${nextNum}`,
        cardLines: ['Baru diunggah di WhatsApp', 'Ketuk ikon unduh untuk menyimpan.'],
        source: prev.source,
      };
      showToast('Pemindaian selesai: 1 status baru ditemukan.');
      return {
        ...prev,
        statuses: [newStatus, ...prev.statuses],
      };
    });
  };

  const handleMarkMessageDeleted = (chatId: string, msgId: string) => {
    setState((prev) => {
      let delta = 0;
      const chats = prev.chats.map((c) => {
        if (c.id !== chatId) return c;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m;
            const nextDel = !m.deleted;
            delta = nextDel ? 1 : -1;
            return { ...m, deleted: nextDel };
          }),
        };
      });
      showToast(
        delta > 0
          ? 'Pesan ditandai dihapus & diamankan SAVERLY.'
          : 'Pesan dipulihkan.'
      );
      return {
        ...prev,
        chats,
        activity: bumpTodayActivity(prev, { dihapus: delta }),
      };
    });
  };

  const handleAddMessage = (chatId: string, text: string) => {
    const now = new Date();
    const hhmm = now
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace('.', ':');
    setState((prev) => ({
      ...prev,
      chats: prev.chats.map((c) =>
        c.id === chatId
          ? {
              ...c,
              dateLabel: `28 Nov, ${hhmm}`,
              messages: [
                ...c.messages,
                { id: `m-${Date.now()}`, text, time: hhmm },
              ],
            }
          : c
      ),
      activity: bumpTodayActivity(prev, { pesan: 1 }),
    }));
  };

  const handleAddNewChat = (name: string, message: string) => {
    const now = new Date();
    const hhmm = now
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace('.', ':');
    const initials = name
      .split(' ')
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    setState((prev) => ({
      ...prev,
      chats: [
        {
          id: `chat-${Date.now()}`,
          name,
          initials: initials || 'SV',
          avatarType: 'person',
          dateLabel: `28 Nov, ${hhmm}`,
          source: prev.source,
          messages: [{ id: `m-${Date.now()}`, text: message, time: hhmm }],
        },
        ...prev.chats,
      ],
      activity: bumpTodayActivity(prev, { pesan: 1 }),
    }));
    showToast(`Pesan dari ${name} dicatat.`);
  };

  const handleDeleteChat = (chatId: string) => {
    setState((prev) => ({
      ...prev,
      chats: prev.chats.filter((c) => c.id !== chatId),
    }));
    showToast('Percakapan dihapus.');
  };

  const handleClearAllDeleted = () => {
    setState((prev) => {
      const hasDel = prev.chats.some((c) => c.messages.some((m) => m.deleted));
      if (!hasDel) {
        showToast('Tidak ada pesan terhapus untuk dibersihkan.');
        return prev;
      }
      showToast('Pesan berstatus dihapus telah dibersihkan.');
      return {
        ...prev,
        chats: prev.chats
          .map((c) => ({
            ...c,
            messages: c.messages.filter((m) => !m.deleted),
          }))
          .filter((c) => c.messages.length > 0),
      };
    });
  };

  const handleCreateSticker = (
    caption: string,
    _bgStyle: 'dark' | 'orange' | 'white',
    previewImage?: string
  ) => {
    const newItem = {
      id: `stk-${Date.now()}`,
      name: `STK-20261128-${caption.slice(0, 8).replace(/\s+/g, '')}.webp`,
      sizeKb: 54,
      date: '28 Nov 2026',
      previewImage,
      stickerText: caption,
    };
    setState((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        stiker: {
          ...prev.media.stiker,
          items: [newItem, ...prev.media.stiker.items],
        },
      },
      activity: bumpTodayActivity(prev, { media: 1 }),
    }));
    showToast(`Stiker "${caption}" ditambahkan ke Media!`);
  };

  const handleDeleteMediaItem = (category: MediaCategoryKey, itemId: string) => {
    setState((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        [category]: {
          ...prev.media[category],
          items: prev.media[category].items.filter((i) => i.id !== itemId),
        },
      },
    }));
    showToast('File dihapus dari daftar media.');
  };

  const handleResetState = () => {
    setState(INITIAL_STATE);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Data SAVERLY dikembalikan ke pengaturan awal.');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saverly-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Arsip SAVERLY berhasil diunduh (JSON).');
  };

  return (
    <div className="min-h-screen saverly-grid-bg text-white flex flex-col">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      <TopBar
        onOpenDrawer={() => setDrawerOpen(true)}
        source={state.source}
        onToggleSource={handleToggleSource}
        onLogoClick={() => setActiveTab('beranda')}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-20">
        {activeTab === 'beranda' && (
          <BerandaPage
            state={state}
            savedMessagesCount={savedMessagesCount}
            deletedMessagesCount={deletedMessagesCount}
            dataUsageMb={dataUsageMb}
            onSelectTab={(tab, filterDeleted) => {
              if (tab === 'pesan') {
                setPesanInitialDeleted(Boolean(filterDeleted));
              }
              setActiveTab(tab);
            }}
            onOpenModal={(modal, prepItem) => {
              if (prepItem) setSelectedPrepId(prepItem.id);
              setActiveModal(modal);
            }}
          />
        )}

        {activeTab === 'status' && (
          <StatusPage
            statuses={state.statuses}
            onSaveStatus={handleSaveStatus}
            onSaveAll={handleSaveAllStatuses}
            onDeleteStatus={handleDeleteStatus}
            onClearSaved={handleClearSavedStatuses}
            onRefreshStatuses={handleRefreshStatuses}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'pesan' && (
          <PesanPage
            chats={state.chats}
            highlightedWords={state.highlightedWords}
            initialFilterDeleted={pesanInitialDeleted}
            focusSearchTrigger={focusSearchTrigger}
            onMarkMessageDeleted={handleMarkMessageDeleted}
            onAddMessage={handleAddMessage}
            onAddNewChat={handleAddNewChat}
            onDeleteChat={handleDeleteChat}
            onClearAllDeleted={handleClearAllDeleted}
          />
        )}

        {activeTab === 'media' && (
          <MediaPage
            media={state.media}
            onOpenStickerMaker={() => setActiveModal('buat-sticker')}
            onDeleteMediaItem={handleDeleteMediaItem}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'developer' && (
          <DeveloperPage
            state={state}
            dataUsageMb={dataUsageMb}
            onOpenModal={(modal) => setActiveModal(modal)}
            onReplaySplash={() => setShowSplash(true)}
            onResetState={handleResetState}
            onExportJson={handleExportJson}
            onShowToast={showToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab !== 'pesan') setPesanInitialDeleted(false);
          setActiveTab(tab);
        }}
        deletedCount={deletedMessagesCount}
      />

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        isPremium={state.isPremium}
        batteryPercent={state.batteryPercent}
        onNavigateTab={(tab, focusSearch) => {
          setActiveTab(tab);
          if (focusSearch) {
            setFocusSearchTrigger((n) => n + 1);
          }
        }}
        onOpenModal={(modal) => setActiveModal(modal)}
        autoSaveEnabled={state.autoSaveEnabled}
        onToggleAutoSave={() =>
          setState((prev) => ({
            ...prev,
            autoSaveEnabled: !prev.autoSaveEnabled,
          }))
        }
        onShowToast={showToast}
      />

      <InteractiveModals
        modal={activeModal}
        selectedPrep={selectedPrep}
        state={state}
        onClose={() => setActiveModal(null)}
        onAddHighlightWord={(word) => {
          setState((prev) => {
            if (
              prev.highlightedWords.some(
                (w) => w.toLowerCase() === word.toLowerCase()
              )
            ) {
              return prev;
            }
            return {
              ...prev,
              highlightedWords: [...prev.highlightedWords, word],
            };
          });
          showToast(`Kata "${word}" ditambahkan ke Sorot Kata.`);
        }}
        onRemoveHighlightWord={(word) => {
          setState((prev) => ({
            ...prev,
            highlightedWords: prev.highlightedWords.filter((w) => w !== word),
          }));
        }}
        onCreateSticker={handleCreateSticker}
        onTogglePrep={(prepId) => {
          setState((prev) => ({
            ...prev,
            prepItems: prev.prepItems.map((p) =>
              p.id === prepId ? { ...p, active: !p.active } : p
            ),
          }));
        }}
        onChangeWhatsappFolder={(folder) => {
          setState((prev) => ({
            ...prev,
            whatsappFolder: folder,
            prepItems: prev.prepItems.map((p) =>
              p.id === 'prep-folder'
                ? { ...p, detail: folder, active: true }
                : p
            ),
          }));
          showToast('Folder WhatsApp diperbarui.');
        }}
        onToggleAutoSave={() =>
          setState((prev) => ({
            ...prev,
            autoSaveEnabled: !prev.autoSaveEnabled,
          }))
        }
        onToggleAutoReply={(id) =>
          setState((prev) => ({
            ...prev,
            autoReplies: prev.autoReplies.map((r) =>
              r.id === id ? { ...r, enabled: !r.enabled } : r
            ),
          }))
        }
        onAddAutoReply={(trigger, reply) => {
          setState((prev) => ({
            ...prev,
            autoReplies: [
              ...prev.autoReplies,
              { id: `ar-${Date.now()}`, trigger, reply, enabled: true },
            ],
          }));
          showToast('Aturan balas otomatis ditambahkan.');
        }}
        onDeleteAutoReply={(id) =>
          setState((prev) => ({
            ...prev,
            autoReplies: prev.autoReplies.filter((r) => r.id !== id),
          }))
        }
        onTogglePremium={() =>
          setState((prev) => {
            const next = !prev.isPremium;
            showToast(
              next
                ? 'Mode Premium SAVERLY diaktifkan.'
                : 'Mode Standar SAVERLY diaktifkan.'
            );
            return { ...prev, isPremium: next };
          })
        }
        onResetState={handleResetState}
        onShowToast={showToast}
      />

      {/* Clean Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#141414] border border-[#FF6B00]/70 text-xs font-medium text-white shadow-xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
}
