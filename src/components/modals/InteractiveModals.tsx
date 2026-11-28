import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Coffee,
  Copy,
  Check,
  FileBadge,
  Crown,
  BookOpen,
  SlidersHorizontal,
  Reply,
  Folder,
} from 'lucide-react';
import {
  AutoReplyRule,
  ModalType,
  PrepItem,
  SaverlyState,
} from '../../types';
import { STATUS_IMAGES } from '../../data/initialState';

interface InteractiveModalsProps {
  modal: ModalType;
  selectedPrep: PrepItem | null;
  state: SaverlyState;
  onClose: () => void;
  onAddHighlightWord: (word: string) => void;
  onRemoveHighlightWord: (word: string) => void;
  onCreateSticker: (caption: string, bgStyle: 'dark' | 'orange' | 'white', previewImage?: string) => void;
  onTogglePrep: (prepId: string) => void;
  onChangeWhatsappFolder: (folder: string) => void;
  onToggleAutoSave: () => void;
  onToggleAutoReply: (id: string) => void;
  onAddAutoReply: (trigger: string, reply: string) => void;
  onDeleteAutoReply: (id: string) => void;
  onTogglePremium: () => void;
  onResetState: () => void;
  onShowToast: (msg: string) => void;
}

export const InteractiveModals: React.FC<InteractiveModalsProps> = ({
  modal,
  selectedPrep,
  state,
  onClose,
  onAddHighlightWord,
  onRemoveHighlightWord,
  onCreateSticker,
  onTogglePrep,
  onChangeWhatsappFolder,
  onToggleAutoSave,
  onToggleAutoReply,
  onAddAutoReply,
  onDeleteAutoReply,
  onTogglePremium,
  onResetState,
  onShowToast,
}) => {
  const [wordInput, setWordInput] = useState('');
  const [stickerCaption, setStickerCaption] = useState('GAS KEUN!');
  const [stickerBg, setStickerBg] = useState<'dark' | 'orange' | 'white'>('dark');
  const [stickerPhoto, setStickerPhoto] = useState<string | undefined>(undefined);
  const [donationAmount, setDonationAmount] = useState('Rp 25.000');
  const [copiedSaweria, setCopiedSaweria] = useState(false);
  const [arTrigger, setArTrigger] = useState('');
  const [arReply, setArReply] = useState('');

  if (!modal) return null;

  const renderTitle = () => {
    switch (modal) {
      case 'sorot-kata':
        return 'Sorot Kata';
      case 'buat-sticker':
        return 'Buat Sticker';
      case 'donate':
        return 'Dukung Developer';
      case 'panduan':
        return 'Panduan SAVERLY';
      case 'pengaturan':
        return 'Pengaturan';
      case 'otomatis-balas':
        return 'Otomatis Balas';
      case 'persiapan':
        return selectedPrep?.title ?? 'Persiapan';
      case 'premium':
        return 'SAVERLY Premium';
      default:
        return '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#141414] border border-[#222222] rounded-t-3xl sm:rounded-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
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

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {modal === 'sorot-kata' && (
            <>
              <p className="text-xs text-[#888888] leading-relaxed">
                Tambahkan kata penting atau kata kasar. Setiap pesan di halaman Pesan yang mengandung kata ini akan otomatis disorot warna orange.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!wordInput.trim()) return;
                  onAddHighlightWord(wordInput.trim());
                  setWordInput('');
                }}
                className="flex items-center gap-2"
              >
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
              </form>

              <div className="flex flex-wrap gap-2">
                {state.highlightedWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#2A2A2A] text-xs font-mono text-[#FF6B00]"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveHighlightWord(word)}
                      className="text-[#888888] hover:text-white"
                      aria-label={`Hapus kata ${word}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </>
          )}

          {modal === 'buat-sticker' && (
            <>
              <div className="flex justify-center">
                <div
                  className={`w-40 h-40 rounded-2xl border flex flex-col items-center justify-center p-3 text-center overflow-hidden relative ${
                    stickerBg === 'orange'
                      ? 'bg-[#FF6B00] border-[#FF6B00] text-black'
                      : stickerBg === 'white'
                      ? 'bg-white border-white text-black'
                      : 'bg-[#0A0A0A] border-[#2A2A2A] text-white'
                  }`}
                >
                  {stickerPhoto ? (
                    <>
                      <img
                        src={stickerPhoto}
                        alt="Pratinjau stiker"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 bg-black/45" />
                      <span className="relative z-10 text-base font-extrabold tracking-tight text-white drop-shadow uppercase">
                        {stickerCaption || 'SAVERLY'}
                      </span>
                    </>
                  ) : (
                    <>
                      <FileBadge size={28} className="mb-2 opacity-80" />
                      <span className="text-base font-extrabold tracking-tight uppercase leading-tight">
                        {stickerCaption || 'SAVERLY'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1.5">
                    Teks Stiker
                  </label>
                  <input
                    type="text"
                    value={stickerCaption}
                    onChange={(e) => setStickerCaption(e.target.value)}
                    maxLength={24}
                    placeholder="Tulis teks stiker..."
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#222222] text-sm text-white focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1.5">
                    Gaya Latar
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['dark', 'orange', 'white'] as const).map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => {
                          setStickerBg(bg);
                          setStickerPhoto(undefined);
                        }}
                        className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                          stickerBg === bg && !stickerPhoto
                            ? 'border-[#FF6B00] text-[#FF6B00] bg-[#1C1C1C]'
                            : 'border-[#222222] text-[#888888] bg-[#0A0A0A]'
                        }`}
                      >
                        {bg === 'dark' ? 'Hitam' : bg === 'orange' ? 'Orange' : 'Putih'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1.5">
                    Atau Pakai Foto Status
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      STATUS_IMAGES.futsal,
                      STATUS_IMAGES.coffee,
                      STATUS_IMAGES.motorcycle,
                      STATUS_IMAGES.sunset,
                    ].map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setStickerPhoto(img)}
                        className={`aspect-square rounded-lg overflow-hidden border ${
                          stickerPhoto === img
                            ? 'border-[#FF6B00]'
                            : 'border-[#222222]'
                        }`}
                      >
                        <img
                          src={img}
                          alt={`Pilihan foto ${i + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onCreateSticker(
                      stickerCaption.trim() || 'SAVERLY',
                      stickerBg,
                      stickerPhoto
                    );
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Simpan ke Paket Stiker
                </button>
              </div>
            </>
          )}

          {modal === 'donate' && (
            <>
              <div className="bg-[#0A0A0A] border border-[#222222] rounded-2xl p-4 flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-[#141414] border border-[#FF6B00]/50 flex items-center justify-center text-[#FF6B00] shrink-0">
                  <Coffee size={20} />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">
                    Suka SAVERLY? Traktir DAPP lewat Saweria.
                  </div>
                  <div className="text-xs text-[#888888] mt-0.5">
                    Dukungan kamu membantu pemeliharaan & fitur baru.
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {['Rp 10.000', 'Rp 25.000', 'Rp 50.000'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDonationAmount(amt)}
                    className={`h-10 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                      donationAmount === amt
                        ? 'bg-[#FF6B00] border-[#FF6B00] text-black'
                        : 'bg-[#0A0A0A] border-[#222222] text-white'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>

              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-[#D4D4D4] truncate">
                  saweria.co/dapp-saverly
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText('https://saweria.co/dapp-saverly').catch(() => {});
                    setCopiedSaweria(true);
                    onShowToast(`Tautan Saweria (${donationAmount}) disalin!`);
                    setTimeout(() => setCopiedSaweria(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1C1C] text-xs font-mono text-white flex items-center gap-1.5 shrink-0"
                >
                  {copiedSaweria ? <Check size={12} className="text-[#FF6B00]" /> : <Copy size={12} />}
                  <span>{copiedSaweria ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </>
          )}

          {modal === 'panduan' && (
            <div className="space-y-3">
              {[
                {
                  step: '01',
                  title: 'Aktifkan Persiapan',
                  desc: 'Pastikan Folder WhatsApp dan Akses Notifikasi berstatus aktif di halaman Beranda.',
                },
                {
                  step: '02',
                  title: 'Pantau Pesan Terhapus',
                  desc: 'Pesan yang ditarik pengirim otomatis masuk ke tab Pesan dengan filter Dihapus dan terhitung di angka TERHAPUS.',
                },
                {
                  step: '03',
                  title: 'Simpan Status 24 Jam',
                  desc: 'Buka tab Status untuk mengunduh foto atau video sebelum waktu tayangnya habis.',
                },
                {
                  step: '04',
                  title: 'Buat Sticker & Sorot Kata',
                  desc: 'Kelola kata penting di Sorot Kata dan buat stiker kustom di halaman Media.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3.5 flex gap-3"
                >
                  <span className="text-xs font-mono font-bold text-[#FF6B00] pt-0.5">
                    {item.step}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <p className="text-xs text-[#888888] mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {modal === 'pengaturan' && (
            <div className="space-y-3">
              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <SlidersHorizontal size={17} className="text-white" />
                  <div>
                    <div className="text-sm font-semibold text-white">Otomatis SV</div>
                    <div className="text-xs text-[#888888]">
                      Simpan status baru secara otomatis
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleAutoSave}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold ${
                    state.autoSaveEnabled
                      ? 'bg-[#FF6B00] text-black'
                      : 'bg-[#1C1C1C] text-[#888888]'
                  }`}
                >
                  {state.autoSaveEnabled ? 'AKTIF' : 'MATI'}
                </button>
              </div>

              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3.5">
                <div className="text-xs font-mono text-[#888888] uppercase">
                  Folder Sumber Aktif
                </div>
                <div className="text-xs font-mono text-white mt-1 break-all">
                  {state.whatsappFolder}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onResetState();
                  onClose();
                }}
                className="w-full h-10 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/50 text-[#FF6B00] text-xs font-mono uppercase tracking-wider"
              >
                Reset Semua Data Lokal
              </button>
            </div>
          )}

          {modal === 'otomatis-balas' && (
            <div className="space-y-3">
              <p className="text-xs text-[#888888]">
                Atur balasan otomatis berdasarkan kata kunci pesan masuk.
              </p>

              <div className="space-y-2">
                {state.autoReplies.map((rule: AutoReplyRule) => (
                  <div
                    key={rule.id}
                    className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#FF6B00]">
                        Kata kunci: "{rule.trigger}"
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
                  placeholder="Kata pemicu (misal: halo)"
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
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    {selectedPrep.title}
                  </span>
                  <span
                    className={`text-xs font-mono ${
                      selectedPrep.active ? 'text-[#FF6B00]' : 'text-[#888888]'
                    }`}
                  >
                    {selectedPrep.active
                      ? selectedPrep.statusActiveText
                      : selectedPrep.statusInactiveText}
                  </span>
                </div>
                <p className="text-xs text-[#888888] mt-1.5">{selectedPrep.detail}</p>
              </div>

              {selectedPrep.id === 'prep-folder' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-[#888888] uppercase">
                    Pilih Direktori WhatsApp
                  </div>
                  {[
                    'Android/media/com.whatsapp/WhatsApp',
                    'Android/media/com.whatsapp.w4b/WhatsApp Business',
                    'Internal Storage/WhatsApp/Media',
                  ].map((path) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => onChangeWhatsappFolder(path)}
                      className={`w-full p-2.5 rounded-xl border text-left text-xs font-mono flex items-center gap-2 ${
                        state.whatsappFolder === path
                          ? 'bg-[#1C1C1C] border-[#FF6B00] text-white'
                          : 'bg-[#0A0A0A] border-[#222222] text-[#888888]'
                      }`}
                    >
                      <Folder size={13} className="shrink-0" />
                      <span className="truncate">{path}</span>
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => onTogglePrep(selectedPrep.id)}
                className={`w-full h-11 rounded-xl font-semibold text-xs uppercase tracking-wider ${
                  selectedPrep.active
                    ? 'bg-[#0A0A0A] border border-[#2A2A2A] text-white'
                    : 'bg-[#FF6B00] text-black'
                }`}
              >
                {selectedPrep.active ? 'Nonaktifkan Sementara' : 'Aktifkan Sekarang'}
              </button>
            </div>
          )}

          {modal === 'premium' && (
            <div className="space-y-4">
              <div className="bg-[#0A0A0A] border border-[#FF6B00]/50 rounded-2xl p-4 flex items-center gap-3">
                <Crown size={24} className="text-[#FF6B00] shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">
                    {state.isPremium ? 'Status Premium Aktif' : 'Buka Akses Penuh SAVERLY'}
                  </div>
                  <div className="text-xs text-[#888888] mt-0.5">
                    Nikmati backup tanpa batas, tema eksklusif, dan paket stiker tak terbatas.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onTogglePremium();
                  onClose();
                }}
                className="w-full h-11 rounded-xl bg-[#FF6B00] text-black font-semibold text-xs uppercase tracking-wider"
              >
                {state.isPremium ? 'Kembali ke Mode Standar' : 'Aktifkan Mode Premium'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
