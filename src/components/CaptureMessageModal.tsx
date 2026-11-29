import React, { useRef, useState } from 'react';
import { FileUp, MessageSquarePlus, Power, Trash2, X } from 'lucide-react';
import { NotificationPayloadInput } from '../services/notificationProcessor';
import { SaverlySettingsState } from '../types/saverly';

interface CaptureMessageModalProps {
  settings: SaverlySettingsState;
  onClose: () => void;
  onToggleListener: (enabled: boolean) => void;
  onSubmitNotification: (payload: NotificationPayloadInput) => void;
  onImportChatFile: (
    content: string,
    packageName: 'com.whatsapp' | 'com.whatsapp.w4b'
  ) => void;
}

export const CaptureMessageModal: React.FC<CaptureMessageModalProps> = ({
  settings,
  onClose,
  onToggleListener,
  onSubmitNotification,
  onImportChatFile,
}) => {
  const [sender, setSender] = useState('');
  const [conversationTitle, setConversationTitle] = useState('');
  const [text, setText] = useState('');
  const [packageName, setPackageName] = useState<'com.whatsapp' | 'com.whatsapp.w4b'>(
    settings.sourcePackage === 'com.whatsapp.w4b'
      ? 'com.whatsapp.w4b'
      : 'com.whatsapp'
  );
  const [isGroup, setIsGroup] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveIncoming = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sender.trim() || !text.trim()) return;
    onSubmitNotification({
      rawTitle: sender.trim(),
      rawText: text.trim(),
      packageName,
      conversationTitle: isGroup
        ? conversationTitle.trim() || sender.trim()
        : sender.trim(),
      isGroupExtra: isGroup,
    });
    setText('');
  };

  const handleTriggerDeleted = () => {
    if (!sender.trim()) return;
    onSubmitNotification({
      rawTitle: sender.trim(),
      rawText: 'Pesan ini telah dihapus',
      packageName,
      conversationTitle: isGroup
        ? conversationTitle.trim() || sender.trim()
        : sender.trim(),
      isGroupExtra: isGroup,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    onImportChatFile(content, packageName);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-[20px] bg-[#121212] border border-[#262626] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Penangkapan Notifikasi WhatsApp
            </h2>
            <p className="text-xs text-[#888888]">
              Aktifkan pemantauan, catat pesan masuk/terhapus, atau impor ekspor chat .txt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-10 rounded-full bg-[#0A0A0A] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-[14px] bg-[#0A0A0A] border border-[#262626]">
          <div className="flex items-center gap-3">
            <Power
              className={`w-5 h-5 ${
                settings.listenerEnabled ? 'text-[#22C55E]' : 'text-[#FF6B00]'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-white">
                Status Listener Penangkapan
              </p>
              <p className="text-xs text-[#888888]">
                {settings.listenerEnabled
                  ? 'Aktif menyimpan pesan & deteksi pesan terhapus'
                  : 'Nonaktif — pesan baru tidak disimpan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleListener(!settings.listenerEnabled)}
            className={`px-3.5 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              settings.listenerEnabled
                ? 'bg-[#181818] border border-[#262626] text-[#22C55E]'
                : 'bg-white text-black'
            }`}
          >
            {settings.listenerEnabled ? 'AKTIF' : 'AKTIFKAN'}
          </button>
        </div>

        <form onSubmit={handleSaveIncoming} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPackageName('com.whatsapp')}
              className={`py-2.5 px-3 rounded-[10px] text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                packageName === 'com.whatsapp'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
              }`}
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setPackageName('com.whatsapp.w4b')}
              className={`py-2.5 px-3 rounded-[10px] text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                packageName === 'com.whatsapp.w4b'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#0A0A0A] text-[#888888] border-[#262626]'
              }`}
            >
              WA Business
            </button>
          </div>

          <div className="flex items-center justify-between px-1">
            <label className="text-xs text-[#888888] flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isGroup}
                onChange={(e) => setIsGroup(e.target.checked)}
                className="accent-white w-4 h-4"
              />
              <span>Pesan Grup</span>
            </label>
          </div>

          {isGroup && (
            <input
              type="text"
              value={conversationTitle}
              onChange={(e) => setConversationTitle(e.target.value)}
              placeholder="Nama grup (mis. Tim Proyek)"
              className="w-full h-11 px-3.5 rounded-[12px] bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white"
            />
          )}

          <input
            type="text"
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            placeholder="Nama pengirim (mis. Budi)"
            required
            className="w-full h-11 px-3.5 rounded-[12px] bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white"
          />

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Isi pesan masuk..."
            rows={3}
            className="w-full p-3.5 rounded-[12px] bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#888888] focus:outline-none focus:border-white resize-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="submit"
              disabled={!sender.trim() || !text.trim() || !settings.listenerEnabled}
              className="h-11 px-4 rounded-[12px] bg-white text-black font-bold text-xs flex items-center justify-center gap-2 hover:bg-neutral-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>SIMPAN PESAN MASUK</span>
            </button>
            <button
              type="button"
              onClick={handleTriggerDeleted}
              disabled={!sender.trim() || !settings.listenerEnabled}
              className="h-11 px-4 rounded-[12px] bg-[#0A0A0A] border border-[#EF4444]/50 text-[#EF4444] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#EF4444]/10 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>TANDAI DIHAPUS PENGIRIM</span>
            </button>
          </div>
        </form>

        <div className="pt-2 border-t border-[#262626]">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-11 px-4 rounded-[12px] bg-[#181818] border border-[#262626] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#222222] cursor-pointer whitespace-nowrap"
          >
            <FileUp className="w-4 h-4" />
            <span>IMPOR EKSPOR CHAT WHATSAPP (.TXT)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
