import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Edit3,
  History,
  MessageSquareReply,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AutoResponseCooldownMinutes,
  AutoResponseHistoryItem,
  AutoResponseRule,
  AutoResponseTarget,
  SaverlySettingsState,
} from '../types/saverly';
import {
  clearNativeAutoResponseHistory,
  fetchNativeAutoResponseHistory,
  isNativeAndroid,
} from '../services/nativeBridge';

interface AutoResponseDetailPageProps {
  settings: SaverlySettingsState;
  history: AutoResponseHistoryItem[];
  onBack: () => void;
  onUpdateSettings: (
    updater: (prev: SaverlySettingsState) => SaverlySettingsState
  ) => void;
  onSyncHistory: (items: AutoResponseHistoryItem[]) => void;
  onClearHistory: () => void;
  onSimulateIncomingMessage?: (sender: string, text: string) => void;
  onShowToast: (msg: string) => void;
}

const WEEK_DAYS: { id: number; label: string }[] = [
  { id: 1, label: 'Sen' },
  { id: 2, label: 'Sel' },
  { id: 3, label: 'Rab' },
  { id: 4, label: 'Kam' },
  { id: 5, label: 'Jum' },
  { id: 6, label: 'Sab' },
  { id: 7, label: 'Min' },
];

function formatDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const AutoResponseDetailPage: React.FC<AutoResponseDetailPageProps> = ({
  settings,
  history,
  onBack,
  onUpdateSettings,
  onSyncHistory,
  onClearHistory,
  onSimulateIncomingMessage,
  onShowToast,
}) => {
  const [newNumber, setNewNumber] = useState('');

  // Keyword rule add/edit state
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleTrigger, setRuleTrigger] = useState('');
  const [ruleReply, setRuleReply] = useState('');

  // Optional live test
  const [testSender, setTestSender] = useState('Budi');
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void fetchNativeAutoResponseHistory().then((items) => {
      if (items) onSyncHistory(items);
    });
  }, [onSyncHistory]);

  const activeKeywordCount = settings.autoResponseRules.filter(
    (r) => r.active && r.trigger.trim().length > 0
  ).length;

  const handleAddSpecificNumber = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newNumber.trim();
    if (!cleaned) return;
    if (settings.autoResponseSpecificNumbers.includes(cleaned)) {
      onShowToast('Nomor / nama kontak sudah ada di daftar.');
      return;
    }
    onUpdateSettings((prev) => ({
      ...prev,
      autoResponseSpecificNumbers: [...prev.autoResponseSpecificNumbers, cleaned],
    }));
    setNewNumber('');
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    const trigger = ruleTrigger.trim();
    const reply = ruleReply.trim();
    if (!trigger || !reply) {
      onShowToast('Isi kata kunci dan pesan balasannya.');
      return;
    }

    if (editingRuleId) {
      onUpdateSettings((prev) => ({
        ...prev,
        autoResponseRules: prev.autoResponseRules.map((r) =>
          r.id === editingRuleId ? { ...r, trigger, reply } : r
        ),
      }));
      onShowToast('Kata kunci diperbarui.');
    } else {
      const nextRule: AutoResponseRule = {
        id: `rule_${Date.now()}`,
        trigger,
        reply,
        active: true,
      };
      onUpdateSettings((prev) => ({
        ...prev,
        autoResponseRules: [...prev.autoResponseRules, nextRule],
      }));
      onShowToast('Kata kunci ditambahkan.');
    }
    setEditingRuleId(null);
    setRuleTrigger('');
    setRuleReply('');
  };

  const handleToggleDay = (dayId: number) => {
    onUpdateSettings((prev) => {
      const exists = prev.autoResponseDays.includes(dayId);
      const next = exists
        ? prev.autoResponseDays.filter((d) => d !== dayId)
        : [...prev.autoResponseDays, dayId].sort((a, b) => a - b);
      return {
        ...prev,
        autoResponseDays: next.length > 0 ? next : [dayId],
      };
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#0A0A0A] text-white">
      <div className="max-w-3xl mx-auto px-4 py-4 space-y-5 pb-12">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-white truncate">
                Auto Response (Balasan Otomatis)
              </h1>
              <p className="text-[11px] font-mono text-[#888888]">
                {settings.autoResponseEnabled
                  ? `AKTIF · ${activeKeywordCount} kata kunci`
                  : 'NONAKTIF'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoResponseEnabled}
            onClick={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                autoResponseEnabled: !prev.autoResponseEnabled,
              }))
            }
            className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
              settings.autoResponseEnabled
                ? 'bg-white border-white'
                : 'bg-[#0A0A0A] border-[#262626]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full transition-transform ${
                settings.autoResponseEnabled
                  ? 'translate-x-5 bg-black'
                  : 'translate-x-0 bg-[#888888]'
              }`}
            />
          </button>
        </div>

        {/* Kolom Pesan Balasan Otomatis Default */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            PESAN BALASAN OTOMATIS
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-2">
            <textarea
              rows={3}
              value={settings.autoResponseDefaultReply}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  autoResponseDefaultReply: e.target.value,
                }))
              }
              placeholder="Maaf, saya sedang sibuk, nanti saya balas ya"
              className="w-full p-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-white resize-none"
            />
            <p className="text-[11px] text-[#888888] leading-snug">
              Dipakai otomatis saat pesan masuk sesuai jadwal &amp; target, jika tidak ada kata kunci khusus yang cocok.
            </p>
          </div>
        </section>

        {/* Pilihan Balas Ke */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>BALAS KE</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                ['ALL', 'Semua orang'],
                ['CONTACTS_ONLY', 'Hanya kontak yang disimpan'],
                ['SPECIFIC_NUMBERS', 'Hanya nomor tertentu'],
              ] as [AutoResponseTarget, string][]
            ).map(([val, label]) => {
              const active = settings.autoResponseTarget === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      autoResponseTarget: val,
                    }))
                  }
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black border-white font-bold'
                      : 'bg-[#121212] text-[#CCCCCC] border-[#262626] hover:border-[#444444]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {settings.autoResponseTarget === 'SPECIFIC_NUMBERS' && (
            <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-2.5">
              <form onSubmit={handleAddSpecificNumber} className="flex gap-2">
                <input
                  type="text"
                  value={newNumber}
                  onChange={(e) => setNewNumber(e.target.value)}
                  placeholder="Contoh: +6281234567890 atau Nama Kontak"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                />
                <button
                  type="submit"
                  className="h-10 px-3.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer shrink-0"
                >
                  Tambah
                </button>
              </form>

              {settings.autoResponseSpecificNumbers.length === 0 ? (
                <p className="text-[11px] text-[#888888]">
                  Belum ada nomor atau nama kontak tujuan.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {settings.autoResponseSpecificNumbers.map((num) => (
                    <span
                      key={num}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A0A0A] border border-[#262626] text-xs text-white"
                    >
                      <span>{num}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            autoResponseSpecificNumbers:
                              prev.autoResponseSpecificNumbers.filter((n) => n !== num),
                          }))
                        }
                        className="text-[#EF4444] font-bold hover:underline cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Pengaturan Jadwal Aktif */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>JADWAL AKTIF</span>
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Batasi jam &amp; hari aktif</p>
                <p className="text-[11px] text-[#888888]">
                  {settings.autoResponseScheduleEnabled
                    ? `Aktif pukul ${settings.autoResponseStartTime} - ${settings.autoResponseEndTime}`
                    : 'Nonaktif (Balas otomatis aktif 24 jam setiap hari)'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoResponseScheduleEnabled}
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    autoResponseScheduleEnabled: !prev.autoResponseScheduleEnabled,
                  }))
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 border ${
                  settings.autoResponseScheduleEnabled
                    ? 'bg-white border-white'
                    : 'bg-[#0A0A0A] border-[#262626]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform ${
                    settings.autoResponseScheduleEnabled
                      ? 'translate-x-5 bg-black'
                      : 'translate-x-0 bg-[#888888]'
                  }`}
                />
              </button>
            </div>

            {settings.autoResponseScheduleEnabled && (
              <div className="space-y-3 pt-1 border-t border-[#262626]">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-mono text-[#888888] mb-1">
                      Jam mulai
                    </label>
                    <input
                      type="time"
                      value={settings.autoResponseStartTime}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoResponseStartTime: e.target.value || '08:00',
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs font-mono text-white focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#888888] mb-1">
                      Jam selesai
                    </label>
                    <input
                      type="time"
                      value={settings.autoResponseEndTime}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoResponseEndTime: e.target.value || '17:00',
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs font-mono text-white focus:outline-none focus:border-white"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-mono text-[#888888] mb-1.5">
                    Hari aktif
                  </p>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEK_DAYS.map((d) => {
                      const active = settings.autoResponseDays.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleToggleDay(d.id)}
                          className={`h-9 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-white text-black border-white'
                              : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Daftar Kata Kunci */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em] flex items-center gap-1.5">
            <MessageSquareReply className="w-3.5 h-3.5" />
            <span>DAFTAR KATA KUNCI ({settings.autoResponseRules.length})</span>
          </h2>

          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-3">
            <form onSubmit={handleSaveRule} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ruleTrigger}
                  onChange={(e) => setRuleTrigger(e.target.value)}
                  placeholder="Kata kunci masuk (misal: harga)"
                  className="h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                />
                <input
                  type="text"
                  value={ruleReply}
                  onChange={(e) => setRuleReply(e.target.value)}
                  placeholder="Pesan balasan khusus..."
                  className="h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                {editingRuleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRuleId(null);
                      setRuleTrigger('');
                      setRuleReply('');
                    }}
                    className="h-9 px-3 rounded-xl border border-[#262626] text-xs font-semibold text-[#CCCCCC] hover:bg-[#1A1A1A] cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-white text-black text-xs font-bold flex items-center gap-1.5 hover:bg-neutral-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingRuleId ? 'Simpan Perubahan' : 'Tambah Kata Kunci'}</span>
                </button>
              </div>
            </form>

            {settings.autoResponseRules.length === 0 ? (
              <p className="text-xs text-[#888888]">
                Belum ada kata kunci khusus. Tambahkan di atas jika ingin balasan berbeda tiap kata kunci.
              </p>
            ) : (
              <div className="space-y-2 pt-1">
                {settings.autoResponseRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-xl bg-[#0A0A0A] border border-[#262626] p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#FF6B00] truncate">
                          "{rule.trigger}"
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            rule.active ? 'text-emerald-400' : 'text-[#666666]'
                          }`}
                        >
                          {rule.active ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </div>
                      <p className="text-xs text-[#CCCCCC] break-words">
                        Balas: {rule.reply}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            autoResponseRules: prev.autoResponseRules.map((r) =>
                              r.id === rule.id ? { ...r, active: !r.active } : r
                            ),
                          }))
                        }
                        className="h-8 px-2.5 rounded-lg border border-[#262626] text-[10px] font-bold text-white hover:bg-[#181818] cursor-pointer"
                      >
                        {rule.active ? 'Matikan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        aria-label="Edit kata kunci"
                        onClick={() => {
                          setEditingRuleId(rule.id);
                          setRuleTrigger(rule.trigger);
                          setRuleReply(rule.reply);
                        }}
                        className="w-8 h-8 rounded-lg border border-[#262626] text-[#CCCCCC] hover:bg-[#181818] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus kata kunci"
                        onClick={() => {
                          onUpdateSettings((prev) => ({
                            ...prev,
                            autoResponseRules: prev.autoResponseRules.filter(
                              (r) => r.id !== rule.id
                            ),
                          }));
                          if (editingRuleId === rule.id) {
                            setEditingRuleId(null);
                            setRuleTrigger('');
                            setRuleReply('');
                          }
                        }}
                        className="w-8 h-8 rounded-lg border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Opsi Jeda Anti-Spam */}
        <section className="space-y-2">
          <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
            JEDA BALASAN (ANTI-SPAM)
          </h2>
          <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-2.5">
            <p className="text-xs text-[#CCCCCC]">
              Jangan balas orang yang sama lebih dari 1 kali dalam:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  [10, '10 menit'],
                  [30, '30 menit'],
                  [60, '1 jam'],
                ] as [AutoResponseCooldownMinutes, string][]
              ).map(([mins, label]) => {
                const active = settings.autoResponseCooldownMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        autoResponseCooldownMinutes: mins,
                      }))
                    }
                    className={`h-10 rounded-xl border text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0A0A0A] text-[#CCCCCC] border-[#262626]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Uji Simulasi Langsung (Opsional ketika bukan native atau untuk cek aturan) */}
        {onSimulateIncomingMessage && (
          <section className="space-y-2">
            <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em]">
              UJI ATURAN BALASAN
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!testSender.trim() || !testMessage.trim()) return;
                onSimulateIncomingMessage(testSender.trim(), testMessage.trim());
                setTestMessage('');
              }}
              className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={testSender}
                onChange={(e) => setTestSender(e.target.value)}
                placeholder="Nama pengirim"
                className="sm:w-36 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white focus:outline-none focus:border-white"
              />
              <input
                type="text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Ketik contoh pesan masuk..."
                className="flex-1 h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs text-white focus:outline-none focus:border-white"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-white text-black text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-neutral-200 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Uji</span>
              </button>
            </form>
          </section>
        )}

        {/* Riwayat Balasan Otomatis Terkirim */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-mono text-[#888888] tracking-[0.18em] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>RIWAYAT BALASAN TERKIRIM ({history.length})</span>
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (isNativeAndroid()) {
                    await clearNativeAutoResponseHistory();
                  }
                  onClearHistory();
                  onShowToast('Riwayat balasan otomatis dibersihkan.');
                }}
                className="text-[11px] font-semibold text-[#EF4444] hover:underline cursor-pointer"
              >
                Bersihkan Riwayat
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="rounded-[14px] bg-[#121212] border border-[#262626] p-5 text-center">
              <p className="text-xs text-[#888888]">
                Belum ada balasan otomatis yang terkirim.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[14px] bg-[#121212] border border-[#262626] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-white truncate">
                      Ke: {item.recipient}
                    </span>
                    <span className="text-[10px] font-mono text-[#888888] shrink-0">
                      {formatDateTime(item.timestamp)}
                    </span>
                  </div>
                  {item.incomingText && (
                    <p className="text-[11px] text-[#888888] truncate">
                      Pesan masuk: "{item.incomingText}"
                      {item.matchedKeyword ? ` · Kata kunci: ${item.matchedKeyword}` : ''}
                    </p>
                  )}
                  <p className="text-xs text-[#CCCCCC]">
                    Terkirim: "{item.replyText}"
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
