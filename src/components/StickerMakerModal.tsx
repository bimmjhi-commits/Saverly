import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, Save, Smile, X } from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';

interface StickerMakerModalProps {
  existingPhotos: LocalMediaItem[];
  onSaveSticker: (name: string, dataUrl: string, mimeType: string) => Promise<void>;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

type CropShape = 'SQUARE' | 'ROUNDED' | 'CIRCLE';

export const StickerMakerModal: React.FC<StickerMakerModalProps> = ({
  existingPhotos,
  onSaveSticker,
  onClose,
  onShowToast,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(
    existingPhotos[0]?.dataUrl ?? null
  );
  const [stickerText, setStickerText] = useState('');
  const [shape, setShape] = useState<CropShape>('ROUNDED');
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 512;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    if (!sourceUrl) return;

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      ctx.save();

      // Clip path (cross-browser safe)
      ctx.beginPath();
      if (shape === 'CIRCLE') {
        ctx.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
      } else if (shape === 'ROUNDED') {
        const x = 8;
        const y = 8;
        const w = size - 16;
        const h = size - 16;
        const r = 64;
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      } else {
        ctx.rect(8, 8, size - 16, size - 16);
      }
      ctx.clip();

      // Cover crop
      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const offsetX = (size - drawW) / 2;
      const offsetY = (size - drawH) / 2;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      // Optional bottom caption
      if (stickerText.trim()) {
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = '#FFFFFF';
        const label = stickerText.trim().slice(0, 28);
        ctx.strokeText(label, size / 2, size - 44);
        ctx.fillText(label, size / 2, size - 44);
      }

      ctx.restore();
    };
    img.src = sourceUrl;
  }, [sourceUrl, stickerText, shape]);

  const exportStickerData = (): { dataUrl: string; mimeType: string; ext: string } | null => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceUrl) return null;
    const webpUrl = canvas.toDataURL('image/webp', 0.92);
    if (webpUrl.startsWith('data:image/webp')) {
      return { dataUrl: webpUrl, mimeType: 'image/webp', ext: 'webp' };
    }
    return {
      dataUrl: canvas.toDataURL('image/png'),
      mimeType: 'image/png',
      ext: 'png',
    };
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSourceUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async () => {
    const exported = exportStickerData();
    if (!exported) {
      onShowToast('Pilih gambar terlebih dahulu untuk membuat stiker.');
      return;
    }
    setSaving(true);
    try {
      const filename = `STK-${Date.now()}.${exported.ext}`;
      await onSaveSticker(filename, exported.dataUrl, exported.mimeType);
      onShowToast('Stiker berhasil disimpan ke galeri Stiker.');
      onClose();
    } catch {
      onShowToast('Gagal menyimpan stiker.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    const exported = exportStickerData();
    if (!exported) {
      onShowToast('Pilih gambar terlebih dahulu untuk mengunduh stiker.');
      return;
    }
    const a = document.createElement('a');
    a.href = exported.dataUrl;
    a.download = `SAVERLY_STK_${Date.now()}.${exported.ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onShowToast('File stiker diunduh ke perangkat.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col p-4 overflow-y-auto">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="max-w-lg w-full mx-auto flex-1 flex flex-col justify-between space-y-4 py-2">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white">
              <Smile className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono text-[#888888] tracking-[0.15em]">
                EDITOR STIKER GRATIS
              </p>
              <h2 className="text-lg font-bold text-white">Buat Sticker</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Canvas Preview */}
        <div className="rounded-[20px] bg-[#0A0A0A] border border-[#222222] p-5 flex flex-col items-center justify-center min-h-[280px]">
          {sourceUrl ? (
            <canvas
              ref={canvasRef}
              className="w-56 h-56 rounded-xl bg-transparent object-contain"
            />
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center gap-2.5 text-[#888888] hover:text-white cursor-pointer py-8"
            >
              <ImagePlus className="w-10 h-10" />
              <span className="text-xs font-semibold">
                Ketuk untuk memilih gambar dari perangkat
              </span>
            </button>
          )}
        </div>

        {/* Controls */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-3.5 rounded-xl bg-[#121212] border border-[#262626] text-xs font-semibold text-white hover:bg-[#181818] flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{sourceUrl ? 'Ganti Gambar' : 'Pilih Gambar'}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['SQUARE', 'Kotak'],
                  ['ROUNDED', 'Sudut'],
                  ['CIRCLE', 'Bulat'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setShape(key)}
                  className={`h-10 px-3 rounded-xl text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                    shape === key
                      ? 'bg-white text-black border-white'
                      : 'bg-[#121212] text-[#888888] border-[#262626]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={stickerText}
            onChange={(e) => setStickerText(e.target.value)}
            placeholder="Teks stiker opsional..."
            maxLength={28}
            className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-[#262626] text-xs text-white placeholder:text-[#888888] focus:outline-none focus:border-white"
          />

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving || !sourceUrl}
              onClick={() => void handleSave()}
              className="h-[46px] rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-neutral-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>SIMPAN STIKER</span>
            </button>

            <button
              type="button"
              disabled={!sourceUrl}
              onClick={handleDownload}
              className="h-[46px] rounded-xl bg-transparent border border-[#262626] text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#181818] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>UNDUH</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
