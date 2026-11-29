import React, { useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Reply,
  FolderOpen,
  Lock,
} from 'lucide-react';
import {
  AutoReplyRule,
  HighlightColorKey,
  HighlightWordRule,
  ModalType,
  PrepItem,
  SaverlySettings,
} from '../../types';

interface InteractiveModalsProps {
  modal: ModalType;
  selectedPrep: PrepItem | null;
  settings: SaverlySettings;
  folderName: string | null;
  onClose: () => void;
  onAddHighlightWord: (word: string, color: HighlightColorKey) => void;
  onRemoveHighlightWord: (word: string) => void;
  onPickDirectory: () => void;
  onDisconnectDirectory: () => void;
  onRequestNotificationPerm: () => void;
  onRequestPersistentStorage: () => void;
  onRefreshPermissions: () => void;
  onToggleAutoReply: (id: string) => void;
  onAddAutoReply: (trigger: string, reply: string) => void;
  onDeleteAutoReply: (id: string) => void;
  onResetState: () => void;
  onFallbackFolderInput: (files: FileList) => void;
}

const HIGHLIGHT_COLOR_OPTIONS: {
  key: HighlightColorKey;
  label: string;
  dotClass: string;
  chipClass: string;
}[] = [
  {
    key: 'orange',
    label: 'Oranye',
    dotClass: 'bg-[#FF6B00]',
    chipClass: 'text-[#FF6B00] border-[#FF6B00]/45',
  },
  {
    key: 'red',
    label: 'Merah',
    dotClass: 'bg-[#EF4444]',
    chipClass: 'text-[#EF4444] border-[#EF4444]/45',
  },
  {
    key: 'yellow',
    label: 'Kuning',
    dotClass: 'bg-[#FACC15]',
    chipClass: 'text-[#FACC15] border-[#FACC15]/45',
  },
  {
    key: 'white',
    label: 'Putih',
    dotClass: 'bg-white',
    chipClass: 'text-white border-white/45',
  },
];

function normalizeWordRule(item: string | HighlightWordRule): HighlightWordRule {
  return typeof item === 'string' ? { word: item, color: 'orange' } : item;
}

export const InteractiveModals: React.FC<InteractiveModalsProps> = ({
  modal,
  selectedPrep,
  settings,
  folderName,
  onClose,
  onAddHighlightWord,
  onRemoveHighlightWord,
  onPickDirectory,
  onDisconnectDirectory,
  onRequestNotificationPerm,
  onRequestPersistentStorage,
  onRefreshPermissions,
  onToggleAutoReply,
  onAddAutoReply,
  onDeleteAutoReply,
  onResetState,
  onFallbackFolderInput,
}) => {
  const [wordInput, setWordInput] = useState('');
  const [wordColor, setWordColor] = useState<HighlightColorKey>('orange');
  const [arTrigger, setArTrigger] = useState('');
  const [arReply, setArReply] = useState('');
  const prepFallbackInputRef = useRef<HTMLInputElement | null>(null);

  if (!modal || modal === 'pengaturan' || modal === 'buat-sticker') return null;

  const renderTitle = () => {
    switch (modal) {
      case 'sorot-kata':
        return 'Sorot Kata';
      case 'otomatis-balas':
        return 'Otomatis Balas';
      case 'persiapan':
        return selectedPrep?.title ?? 'Persiapan';
      case 'premium':
        return 'Fitur Premium';
      case 'confirm-clear':
        return 'Bersihkan Data';
      default:
        return '';
    }
  };

  const normalizedHighlightRules = settings.highlightedWords.map(normalizeWordRule);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#141414] border border-[#222222] rounded-t-3xl sm:rounded-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#222222] flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">{renderTitle()}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full bg-[#1C1C1C] flex items-center justify-center text-white"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {modal === 'confirm-clear' && (
            <div className="space-y-4">
              <div className="bg-[#0A0A0A] border border-[#FF6B00]/45 rounded-xl p-4">
                <p className="text-sm font-semibold text-white">
                  Hapus semua cache &amp; data lokal?
                </p>
                <p className="text-xs text-[#888888] mt-1.5 leading-relaxed">
                  Tindakan ini akan menghapus seluruh data di `localStorage` (`saverly_messages`, `saverly_deleted`, `saverly_logs`, `saverly_settings`) serta seluruh handle folder &amp; stiker di IndexedDB.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-xl bg-[#0A0A0A] border border-[#222222] text-xs font-semibold text-white"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetState();
                    onClose();
                  }}
                  className="h-11 rounded-xl bg-[#FF6B00] text-black text-xs font-semibold uppercase tracking-wider"
                >
                  Ya, Bersihkan
                </button>
              </div>
            </div>
          )}

          {modal === 'sorot-kata' && (
            <>
              <p className="text-xs text-[#888888] leading-relaxed">
                Tambahkan kata penting beserta warnanya. Pesan di `saverly_messages` yang mengandung kata ini akan otomatis disorot.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!wordInput.trim()) return;
                  onAddHighlightWord(wordInput.trim(), wordColor);
                  setWordInput('');
                }}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={wordInput}
                    onChange={(e) => setWordInput(e.target.value)}
                    placeholder="Tambah kata sorotan..."
                    className="flex-1 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
                  />
                  <button
                    type="submit"
                    className="h-10 px-3.5 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs flex items-center gap-1"
                  >
                    <Plus size={14} />
                    <span>Tambah</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {HIGHLIGHT_COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setWordColor(opt.key)}
                      className={`h-8 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                        wordColor === opt.key
                          ? 'bg-[#1C1C1C] border-white text-white'
                          : 'bg-[#0A0A0A] border-[#222222] text-[#888888] hover:text-white'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${opt.dotClass}`} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </form>

              {normalizedHighlightRules.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#888888] border border-dashed border-[#222222] rounded-xl">
                  Belum ada data kata sorotan.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {normalizedHighlightRules.map((rule) => {
                    const colorOpt =
                      HIGHLIGHT_COLOR_OPTIONS.find((c) => c.key === rule.color) ??
                      HIGHLIGHT_COLOR_OPTIONS[0];
                    return (
                      <span
                        key={rule.word}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0A] border text-xs font-mono ${colorOpt.chipClass}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${colorOpt.dotClass}`} />
                        <span>{rule.word}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveHighlightWord(rule.word)}
                          className="text-[#888888] hover:text-white"
                          aria-label={`Hapus kata ${rule.word}`}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {modal === 'otomatis-balas' && (
            <div className="space-y-3">
              <p className="text-xs text-[#888888]">
                Atur aturan balas otomatis. Saat pesan baru masuk/dicatat mengandung kata pemicu, balasan otomatis akan dicatat ke percakapan.
              </p>

              {settings.autoReplies.length === 0 ? (
                <div className="py-5 text-center text-xs text-[#888888] border border-dashed border-[#222222] rounded-xl">
                  Belum ada data aturan balas otomatis.
                </div>
              ) : (
                <div className="space-y-2">
                  {settings.autoReplies.map((rule: AutoReplyRule) => (
                    <div
                      key={rule.id}
                      className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-[#FF6B00]">
                          Kata kunci: &quot;{rule.trigger}&quot;
                        </div>
                        <div className="text-xs text-white mt-0.5">{rule.reply}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleAutoReply(rule.id)}
                          className={`px-2.5 py-1 rounded text-[10px] font-mono ${
                            rule.enabled
                              ? 'bg-[#FF6B00] text-black font-bold'
                              : 'bg-[#1C1C1C] text-[#888888]'
                          }`}
                        >
                          {rule.enabled ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAutoReply(rule.id)}
                          className="p-1 text-[#888888] hover:text-white"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!arTrigger.trim() || !arReply.trim()) return;
                  onAddAutoReply(arTrigger.trim(), arReply.trim());
                  setArTrigger('');
                  setArReply('');
                }}
                className="space-y-2 pt-2 border-t border-[#222222]"
              >
                <input
                  type="text"
                  value={arTrigger}
                  onChange={(e) => setArTrigger(e.target.value)}
                  placeholder="Kata pemicu"
                  className="w-full h-9 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
                />
                <input
                  type="text"
                  value={arReply}
                  onChange={(e) => setArReply(e.target.value)}
                  placeholder="Teks balasan otomatis..."
                  className="w-full h-9 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FF6B00]"
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-xl bg-white text-black font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <Reply size={13} />
                  <span>Tambah Aturan</span>
                </button>
              </form>
            </div>
          )}

          {modal === 'persiapan' && selectedPrep && (
            <div className="space-y-4">
              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">
                    {selectedPrep.title}
                  </span>
                  <span
                    className={`text-xs font-mono ${
                      selectedPrep.active ? 'text-[#FF6B00]' : 'text-[#888888]'
                    }`}
                  >
                    {selectedPrep.statusText}
                  </span>
                </div>
                <p className="text-xs text-[#888888] mt-1.5 leading-relaxed">
                  {selectedPrep.detail}
                </p>
              </div>

              {selectedPrep.id === 'prep-folder' && (
                <div className="space-y-2">
                  <input
                    ref={prepFallbackInputRef}
                    type="file"
                    webkitdirectory=""
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onFallbackFolderInput(e.target.files);
                        onClose();
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPickDirectory();
                    }}
                    className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <FolderOpen size={15} />
                    <span>Pilih Folder via showDirectoryPicker()</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => prepFallbackInputRef.current?.click()}
                    className="w-full h-10 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] hover:border-white/40 text-xs font-semibold text-white"
                  >
                    Pilih Folder (Alternatif)
                  </button>
                  {folderName && (
                    <button
                      type="button"
                      onClick={() => {
                        onDisconnectDirectory();
                        onClose();
                      }}
                      className="w-full h-10 rounded-xl bg-[#0A0A0A] border border-[#2A2A2A] text-xs text-[#888888] hover:text-white"
                    >
                      Putuskan Folder ({folderName})
                    </button>
                  )}
                </div>
              )}

              {(selectedPrep.id === 'prep-notif-access' ||
                selectedPrep.id === 'prep-notif-perm') && (
                <button
                  type="button"
                  onClick={onRequestNotificationPerm}
                  className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Minta Izin Notification.requestPermission()
                </button>
              )}

              {selectedPrep.id === 'prep-contacts' && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard?.readText();
                    } catch {
                      // Browser handles permission prompt or rejection
                    }
                    onRefreshPermissions();
                  }}
                  className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Cek Ulang Izin navigator.permissions
                </button>
              )}

              {selectedPrep.id === 'prep-battery' && (
                <button
                  type="button"
                  onClick={onRequestPersistentStorage}
                  className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Aktifkan Penyimpanan Persisten
                </button>
              )}
            </div>
          )}

          {modal === 'premium' && (
            <div className="space-y-4">
              <div className="bg-[#0A0A0A] border border-[#262626] rounded-2xl p-4 flex items-center gap-3">
                <Lock size={22} className="text-white shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">
                    {settings.isPremium ? 'Status Premium Aktif' : 'Fitur Premium'}
                  </div>
                  <div className="text-xs text-[#888888] mt-0.5 leading-relaxed">
                    {settings.isPremium
                      ? 'Seluruh fitur premium aktif di perangkat ini.'
                      : 'Fitur Premium - Hubungi Support untuk aktivasi'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider"
              >
                Mengerti
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
