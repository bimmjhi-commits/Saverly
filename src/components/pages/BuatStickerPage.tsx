import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Crop,
  Circle,
  Sparkles,
  Download,
  Share2,
  Trash2,
  Plus,
  Check,
  RotateCw,
  ZoomIn,
  Layers,
  Eye,
  FolderArchive,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import {
  MediaFileItem,
  StickerPackRecord,
  StickerShape,
  StickerTextColor,
  StickerTextPosition,
} from '../../types';
import { triggerFileDownload } from '../../utils/filesystem';
import {
  getAllStickerPacks,
  saveStickerPackRecord,
  deleteStickerPackRecord,
} from '../../utils/idb';
import {
  buildOfflineZipBlob,
  dataUrlToBlob,
  renderStickerWebP,
} from '../../utils/stickerEngine';

interface BuatStickerPageProps {
  singleStickers: MediaFileItem[];
  onClose: () => void;
  onSaveSingleSticker: (
    caption: string,
    stickerDataUrl: string,
    sizeBytes: number
  ) => Promise<void>;
  onDeleteSingleSticker: (id: string) => Promise<void>;
  onShowToast: (msg: string) => void;
}

interface PackDraftItem {
  id: string;
  sourceDataUrl: string;
  webpDataUrl: string;
  sizeBytes: number;
  shape: StickerShape;
  removeBg: boolean;
  zoom: number;
  rotationDeg: number;
  offsetX: number;
  offsetY: number;
  text: string;
  textPos: StickerTextPosition;
  textColor: StickerTextColor;
}

type StickerModeTab = 'satuan' | 'pack';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

async function shareOrDownloadStickerWebP(
  dataUrl: string,
  filename: string,
  onShowToast: (msg: string) => void
): Promise<void> {
  const blob = await dataUrlToBlob(dataUrl);
  const file = new File([blob], filename, { type: 'image/webp' });
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: 'Stiker SAVERLY',
        text: 'Stiker WhatsApp 512x512 WebP dari SAVERLY',
      });
      onShowToast('Stiker siap dibagikan ke WhatsApp.');
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }

  triggerFileDownload(dataUrl, filename);
  if (Capacitor.isNativePlatform()) {
    onShowToast('WebP tersimpan. Membuka WhatsApp...');
    setTimeout(() => {
      window.location.href = 'whatsapp://';
    }, 350);
  } else {
    onShowToast('Stiker WebP 512x512 diunduh. Kirim lewat WhatsApp atau impor stiker.');
  }
}

export const BuatStickerPage: React.FC<BuatStickerPageProps> = ({
  singleStickers,
  onClose,
  onSaveSingleSticker,
  onDeleteSingleSticker,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<StickerModeTab>('satuan');

  // --- MODE SATUAN STATE ---
  const [satuanSourceUrl, setSatuanSourceUrl] = useState<string | null>(null);
  const [satuanPreviewUrl, setSatuanPreviewUrl] = useState<string | null>(null);
  const [satuanPreviewBytes, setSatuanPreviewBytes] = useState<number>(0);
  const [satuanShape, setSatuanShape] = useState<StickerShape>('square');
  const [satuanRemoveBg, setSatuanRemoveBg] = useState(false);
  const [satuanZoom, setSatuanZoom] = useState(1);
  const [satuanRotation, setSatuanRotation] = useState(0);
  const [satuanOffsetX, setSatuanOffsetX] = useState(0);
  const [satuanOffsetY, setSatuanOffsetY] = useState(0);
  const [satuanText, setSatuanText] = useState('');
  const [satuanTextPos, setSatuanTextPos] = useState<StickerTextPosition>('bottom');
  const [satuanTextColor, setSatuanTextColor] = useState<StickerTextColor>('white');
  const [satuanBusy, setSatuanBusy] = useState(false);
  const [previewSingleItem, setPreviewSingleItem] = useState<MediaFileItem | null>(
    null
  );

  const satuanInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  // --- MODE PACK STATE ---
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [packName, setPackName] = useState('');
  const [packAuthor, setPackAuthor] = useState('RafzX');
  const [packItems, setPackItems] = useState<PackDraftItem[]>([]);
  const [packCoverIndex, setPackCoverIndex] = useState<number>(0);
  const [packProcessing, setPackProcessing] = useState(false);
  const [savedPacks, setSavedPacks] = useState<StickerPackRecord[]>([]);
  const [editingPackItemId, setEditingPackItemId] = useState<string | null>(null);
  const [viewingPack, setViewingPack] = useState<StickerPackRecord | null>(null);
  const [exportGuidePackName, setExportGuidePackName] = useState<string | null>(
    null
  );

  // Temp editor state when editing a sticker inside a pack
  const [itemShape, setItemShape] = useState<StickerShape>('square');
  const [itemRemoveBg, setItemRemoveBg] = useState(false);
  const [itemZoom, setItemZoom] = useState(1);
  const [itemRotation, setItemRotation] = useState(0);
  const [itemText, setItemText] = useState('');
  const [itemTextPos, setItemTextPos] = useState<StickerTextPosition>('bottom');
  const [itemTextColor, setItemTextColor] = useState<StickerTextColor>('white');
  const [itemLivePreview, setItemLivePreview] = useState<string | null>(null);

  const packInputRef = useRef<HTMLInputElement | null>(null);
  const packSayaRef = useRef<HTMLDivElement | null>(null);

  const loadSavedPacks = useCallback(async () => {
    const packs = await getAllStickerPacks();
    setSavedPacks(packs);
  }, []);

  useEffect(() => {
    void loadSavedPacks();
  }, [loadSavedPacks]);

  // Live render Mode Satuan 512x512 WebP whenever crop/text options change
  useEffect(() => {
    if (!satuanSourceUrl) {
      setSatuanPreviewUrl(null);
      setSatuanPreviewBytes(0);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const rendered = await renderStickerWebP({
          imageSrc: satuanSourceUrl,
          shape: satuanShape,
          removeBg: satuanRemoveBg,
          zoom: satuanZoom,
          rotationDeg: satuanRotation,
          offsetX: satuanOffsetX,
          offsetY: satuanOffsetY,
          text: satuanText,
          textPos: satuanTextPos,
          textColor: satuanTextColor,
        });
        if (active) {
          setSatuanPreviewUrl(rendered.dataUrl);
          setSatuanPreviewBytes(rendered.sizeBytes);
        }
      } catch {
        // Keep previous preview on transient error
      }
    }, 35);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    satuanSourceUrl,
    satuanShape,
    satuanRemoveBg,
    satuanZoom,
    satuanRotation,
    satuanOffsetX,
    satuanOffsetY,
    satuanText,
    satuanTextPos,
    satuanTextColor,
  ]);

  const activeEditingPackItem =
    packItems.find((p) => p.id === editingPackItemId) ?? null;

  // Live preview for pack item editor modal
  useEffect(() => {
    if (!activeEditingPackItem) {
      setItemLivePreview(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const rendered = await renderStickerWebP({
          imageSrc: activeEditingPackItem.sourceDataUrl,
          shape: itemShape,
          removeBg: itemRemoveBg,
          zoom: itemZoom,
          rotationDeg: itemRotation,
          offsetX: activeEditingPackItem.offsetX,
          offsetY: activeEditingPackItem.offsetY,
          text: itemText,
          textPos: itemTextPos,
          textColor: itemTextColor,
        });
        if (active) {
          setItemLivePreview(rendered.dataUrl);
        }
      } catch {
        // Ignore
      }
    }, 35);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    activeEditingPackItem,
    itemShape,
    itemRemoveBg,
    itemZoom,
    itemRotation,
    itemText,
    itemTextPos,
    itemTextColor,
  ]);

  const handleSelectSatuanFile = async (file: File) => {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setSatuanSourceUrl(dataUrl);
      setSatuanShape('square');
      setSatuanRemoveBg(false);
      setSatuanZoom(1);
      setSatuanRotation(0);
      setSatuanOffsetX(0);
      setSatuanOffsetY(0);
      setSatuanText('');
    } catch {
      onShowToast('Gagal memuat foto yang dipilih.');
    }
  };

  const handleSaveSatuan = async () => {
    if (!satuanSourceUrl || satuanBusy) return;
    setSatuanBusy(true);
    try {
      const rendered = await renderStickerWebP({
        imageSrc: satuanSourceUrl,
        shape: satuanShape,
        removeBg: satuanRemoveBg,
        zoom: satuanZoom,
        rotationDeg: satuanRotation,
        offsetX: satuanOffsetX,
        offsetY: satuanOffsetY,
        text: satuanText,
        textPos: satuanTextPos,
        textColor: satuanTextColor,
      });
      await onSaveSingleSticker(
        satuanText.trim() || 'Stiker',
        rendered.dataUrl,
        rendered.sizeBytes
      );
      onShowToast('Stiker tersimpan');
    } catch {
      onShowToast('Gagal menyimpan stiker.');
    } finally {
      setSatuanBusy(false);
    }
  };

  const handleSendSatuanWhatsApp = async () => {
    if (!satuanSourceUrl || satuanBusy) return;
    setSatuanBusy(true);
    try {
      const rendered = await renderStickerWebP({
        imageSrc: satuanSourceUrl,
        shape: satuanShape,
        removeBg: satuanRemoveBg,
        zoom: satuanZoom,
        rotationDeg: satuanRotation,
        offsetX: satuanOffsetX,
        offsetY: satuanOffsetY,
        text: satuanText,
        textPos: satuanTextPos,
        textColor: satuanTextColor,
      });
      await shareOrDownloadStickerWebP(
        rendered.dataUrl,
        `saverly-sticker-${Date.now()}.webp`,
        onShowToast
      );
    } catch {
      onShowToast('Gagal mengonversi stiker ke WebP.');
    } finally {
      setSatuanBusy(false);
    }
  };

  const handleAddPackPhotos = async (fileList: FileList) => {
    const remainingSlots = 30 - packItems.length;
    if (remainingSlots <= 0) {
      onShowToast('Maksimal 30 stiker per pack sudah tercapai.');
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    if (files.length === 0) return;

    setPackProcessing(true);
    try {
      const created: PackDraftItem[] = [];
      for (const file of files) {
        const srcUrl = await readFileAsDataUrl(file);
        const rendered = await renderStickerWebP({
          imageSrc: srcUrl,
          shape: 'square',
          removeBg: false,
          zoom: 1,
          rotationDeg: 0,
          offsetX: 0,
          offsetY: 0,
          text: '',
          textPos: 'bottom',
          textColor: 'white',
        });
        created.push({
          id: crypto.randomUUID(),
          sourceDataUrl: srcUrl,
          webpDataUrl: rendered.dataUrl,
          sizeBytes: rendered.sizeBytes,
          shape: 'square',
          removeBg: false,
          zoom: 1,
          rotationDeg: 0,
          offsetX: 0,
          offsetY: 0,
          text: '',
          textPos: 'bottom',
          textColor: 'white',
        });
      }

      setPackItems((prev) => {
        const next = [...prev, ...created].slice(0, 30);
        return next;
      });
      if (fileList.length > remainingSlots) {
        onShowToast(
          `Ditambahkan ${created.length} foto (batas maksimal 30 stiker per pack).`
        );
      } else {
        onShowToast(`${created.length} foto ditambahkan ke pack.`);
      }
    } catch {
      onShowToast('Sebagian foto gagal diproses.');
    } finally {
      setPackProcessing(false);
    }
  };

  const openPackItemEditor = (item: PackDraftItem) => {
    setItemShape(item.shape);
    setItemRemoveBg(item.removeBg);
    setItemZoom(item.zoom);
    setItemRotation(item.rotationDeg);
    setItemText(item.text);
    setItemTextPos(item.textPos);
    setItemTextColor(item.textColor);
    setItemLivePreview(item.webpDataUrl);
    setEditingPackItemId(item.id);
  };

  const handleSavePackItemEdit = async () => {
    if (!activeEditingPackItem) return;
    try {
      const rendered = await renderStickerWebP({
        imageSrc: activeEditingPackItem.sourceDataUrl,
        shape: itemShape,
        removeBg: itemRemoveBg,
        zoom: itemZoom,
        rotationDeg: itemRotation,
        offsetX: activeEditingPackItem.offsetX,
        offsetY: activeEditingPackItem.offsetY,
        text: itemText,
        textPos: itemTextPos,
        textColor: itemTextColor,
      });
      setPackItems((prev) =>
        prev.map((it) =>
          it.id === activeEditingPackItem.id
            ? {
                ...it,
                shape: itemShape,
                removeBg: itemRemoveBg,
                zoom: itemZoom,
                rotationDeg: itemRotation,
                text: itemText,
                textPos: itemTextPos,
                textColor: itemTextColor,
                webpDataUrl: rendered.dataUrl,
                sizeBytes: rendered.sizeBytes,
              }
            : it
        )
      );
      setEditingPackItemId(null);
      onShowToast('Perubahan stiker pack disimpan.');
    } catch {
      onShowToast('Gagal memperbarui stiker.');
    }
  };

  const handleSavePackToIdb = async (): Promise<StickerPackRecord | null> => {
    const cleanName = packName.trim().slice(0, 20);
    if (!cleanName) {
      onShowToast('Nama Pack wajib diisi.');
      return null;
    }
    if (packItems.length === 0) {
      onShowToast('Tambahkan minimal 1 foto dulu ke dalam pack.');
      return null;
    }
    const safeCoverIdx =
      packCoverIndex >= 0 && packCoverIndex < packItems.length ? packCoverIndex : 0;
    const record: StickerPackRecord = {
      id: editingPackId ?? crypto.randomUUID(),
      nama: cleanName,
      pembuat: packAuthor.trim() || 'RafzX',
      cover: packItems[safeCoverIdx].webpDataUrl,
      stickers: packItems.map((i) => i.webpDataUrl),
      created_at: Date.now(),
    };
    await saveStickerPackRecord(record);
    setEditingPackId(record.id);
    await loadSavedPacks();
    onShowToast(`Pack "${record.nama}" disimpan ke SAVERLY.`);
    return record;
  };

  const exportPackArchive = async (pack: {
    nama: string;
    pembuat: string;
    cover: string;
    stickers: string[];
  }) => {
    if (pack.stickers.length < 3) {
      onShowToast('Butuh minimal 3 stiker untuk export.');
      return;
    }
    setPackProcessing(true);
    try {
      const encoder = new TextEncoder();
      const entries: { name: string; data: Uint8Array }[] = [];

      entries.push({
        name: 'title.txt',
        data: encoder.encode(pack.nama),
      });
      entries.push({
        name: 'author.txt',
        data: encoder.encode(pack.pembuat || 'RafzX'),
      });
      entries.push({
        name: 'metadata.json',
        data: encoder.encode(
          JSON.stringify(
            {
              name: pack.nama,
              publisher: pack.pembuat || 'RafzX',
              stickerCount: pack.stickers.length,
              format: 'webp-512x512',
              exportedBy: 'SAVERLY',
              exportedAt: new Date().toISOString(),
            },
            null,
            2
          )
        ),
      });

      const coverBlob = await dataUrlToBlob(pack.cover);
      entries.push({
        name: 'cover.webp',
        data: new Uint8Array(await coverBlob.arrayBuffer()),
      });

      for (let i = 0; i < pack.stickers.length; i++) {
        const sBlob = await dataUrlToBlob(pack.stickers[i]);
        const num = String(i + 1).padStart(2, '0');
        entries.push({
          name: `stiker_${num}.webp`,
          data: new Uint8Array(await sBlob.arrayBuffer()),
        });
      }

      const zipBlob = buildOfflineZipBlob(entries);
      const safePack =
        pack.nama.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24) || 'pack';
      const zipFileName = `${safePack}-wastickers.zip`;
      const zipFile = new File([zipBlob], zipFileName, {
        type: 'application/zip',
      });

      const url = URL.createObjectURL(zipBlob);
      triggerFileDownload(url, zipFileName);
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && nav.canShare?.({ files: [zipFile] })) {
        try {
          await nav.share({
            files: [zipFile],
            title: pack.nama,
            text: `Pack stiker ${pack.nama} (${pack.stickers.length} stiker)`,
          });
        } catch {
          // Ignore share cancel; download already triggered cleanly
        }
      } else if (Capacitor.isNativePlatform()) {
        setTimeout(() => {
          window.location.href = 'whatsapp://';
        }, 450);
      }

      setExportGuidePackName(pack.nama);
      onShowToast(`Pack "${pack.nama}" diekspor (${pack.stickers.length} stiker).`);
    } catch {
      onShowToast('Gagal mengekspor pack stiker.');
    } finally {
      setPackProcessing(false);
    }
  };

  const handleExportCurrentPack = async () => {
    const cleanName = packName.trim().slice(0, 20);
    if (!cleanName) {
      onShowToast('Masukkan Nama Pack terlebih dahulu.');
      return;
    }
    if (packItems.length < 3) {
      onShowToast('Butuh minimal 3 stiker');
      return;
    }
    const saved = await handleSavePackToIdb();
    if (saved) {
      await exportPackArchive(saved);
    }
  };

  const jumpToMyPacks = () => {
    setActiveTab('pack');
    setTimeout(() => {
      packSayaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const packCanExport = packItems.length >= 3 && packItems.length <= 30 && Boolean(packName.trim());

  return (
    <div className="min-h-screen bg-[#0A0A0A] saverly-grid-bg text-white flex flex-col">
      {/* Hidden File Inputs */}
      <input
        ref={satuanInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleSelectSatuanFile(file);
          e.target.value = '';
        }}
      />
      <input
        ref={packInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleAddPackPhotos(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Sticky Header: X + "Buat Sticker" + "Pack Saya" */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-[#1A1A1A] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Buat Sticker"
              className="w-10 h-10 rounded-full bg-[#121212] border border-[#262626] hover:border-white/40 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X size={18} />
            </button>
            <h1 className="text-[20px] font-bold tracking-tight text-white">
              Buat Sticker
            </h1>
          </div>

          <button
            type="button"
            onClick={jumpToMyPacks}
            className="px-3.5 py-2 rounded-full bg-[#121212] border border-[#262626] hover:border-white/40 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Layers size={14} className="text-[#FF6B00]" />
            <span>Pack Saya ({savedPacks.length})</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-5 pb-14 space-y-5">
        {/* 2 Large Mode Tabs */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('satuan')}
              className={`h-12 rounded-2xl border text-xs font-bold tracking-wide uppercase transition-colors ${
                activeTab === 'satuan'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#121212] text-[#A3A3A3] border-[#262626] hover:text-white'
              }`}
            >
              SATUAN - 1 Foto
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pack')}
              className={`h-12 rounded-2xl border text-xs font-bold tracking-wide uppercase transition-colors ${
                activeTab === 'pack'
                  ? 'bg-white text-black border-white'
                  : 'bg-[#121212] text-[#A3A3A3] border-[#262626] hover:text-white'
              }`}
            >
              PACK - 3 s/d 30 Foto
            </button>
          </div>
          <p className="text-xs text-[#888888] leading-relaxed">
            Satuan: 1 foto jadi 1 stiker. Pack: Kumpulkan 3-30 stiker jadi 1 pack WhatsApp.
          </p>
        </div>

        {/* ==================== MODE SATUAN ==================== */}
        {activeTab === 'satuan' && (
          <div className="space-y-6">
            {!satuanSourceUrl ? (
              <button
                type="button"
                onClick={() => satuanInputRef.current?.click()}
                className="w-full min-h-[210px] rounded-2xl bg-[#121212] border-2 border-dashed border-[#2C2C2C] hover:border-[#FF6B00] p-6 flex flex-col items-center justify-center gap-3 text-center transition-colors"
              >
                <span className="w-14 h-14 rounded-2xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center text-[#FF6B00]">
                  <Upload size={24} />
                </span>
                <div>
                  <div className="text-sm font-bold text-white">
                    Pilih Foto / Ambil dari Kamera
                  </div>
                  <div className="text-xs text-[#888888] mt-1">
                    Format JPG, PNG, WebP · Otomatis diubah ke WebP 512x512 (&lt;100KB)
                  </div>
                </div>
              </button>
            ) : (
              <div className="bg-[#121212] border border-[#262626] rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-[#888888] uppercase">
                    EDITOR CROP 512x512 ·{' '}
                    {satuanPreviewBytes > 0
                      ? `${(satuanPreviewBytes / 1024).toFixed(1)} KB WebP`
                      : 'Memproses...'}
                  </div>
                  <button
                    type="button"
                    onClick={() => satuanInputRef.current?.click()}
                    className="px-3 py-1 rounded-lg bg-[#0A0A0A] border border-[#262626] text-xs font-medium text-white hover:border-white/40"
                  >
                    Ganti Foto
                  </button>
                </div>

                {/* 512x512 Drag-to-Pan Preview Box */}
                <div
                  className="relative w-full max-w-[270px] aspect-square mx-auto rounded-2xl overflow-hidden border border-[#333333] touch-none select-none cursor-grab active:cursor-grabbing"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #1a1a1a 25%, transparent 25%), linear-gradient(-45deg, #1a1a1a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a1a1a 75%), linear-gradient(-45deg, transparent 75%, #1a1a1a 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                    backgroundColor: '#101010',
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragStartRef.current = {
                      clientX: e.clientX,
                      clientY: e.clientY,
                      startX: satuanOffsetX,
                      startY: satuanOffsetY,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!dragStartRef.current) return;
                    const dx = (e.clientX - dragStartRef.current.clientX) / 135;
                    const dy = (e.clientY - dragStartRef.current.clientY) / 135;
                    setSatuanOffsetX(
                      Math.max(-1, Math.min(1, dragStartRef.current.startX + dx))
                    );
                    setSatuanOffsetY(
                      Math.max(-1, Math.min(1, dragStartRef.current.startY + dy))
                    );
                  }}
                  onPointerUp={() => {
                    dragStartRef.current = null;
                  }}
                  onPointerCancel={() => {
                    dragStartRef.current = null;
                  }}
                >
                  {satuanPreviewUrl && (
                    <img
                      src={satuanPreviewUrl}
                      alt="Pratinjau Stiker 512x512"
                      className="w-full h-full object-contain pointer-events-none"
                    />
                  )}
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-[#D4D4D4] pointer-events-none whitespace-nowrap">
                    Geser foto untuk posisi
                  </span>
                </div>

                {/* Zoom & Rotate Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#888888]">
                      <span className="inline-flex items-center gap-1">
                        <ZoomIn size={12} /> Zoom
                      </span>
                      <span>{satuanZoom.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={satuanZoom}
                      onChange={(e) => setSatuanZoom(Number(e.target.value))}
                      className="w-full accent-white"
                    />
                  </div>

                  <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[#888888] inline-flex items-center gap-1">
                      <RotateCw size={12} /> Putar ({satuanRotation}°)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSatuanRotation((r) => (r - 90 + 360) % 360)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#141414] border border-[#262626] text-xs font-mono text-white"
                      >
                        -90°
                      </button>
                      <button
                        type="button"
                        onClick={() => setSatuanRotation((r) => (r + 90) % 360)}
                        className="px-2.5 py-1 rounded-lg bg-[#141414] border border-[#262626] text-xs font-mono text-white"
                      >
                        +90°
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3 Quick Edit Buttons */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSatuanShape('square')}
                    className={`h-10 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      satuanShape === 'square'
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                    }`}
                  >
                    <Crop size={13} />
                    <span>Potong Kotak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSatuanShape('circle')}
                    className={`h-10 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      satuanShape === 'circle'
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                    }`}
                  >
                    <Circle size={13} />
                    <span>Bulat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSatuanRemoveBg((v) => !v)}
                    className={`h-10 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      satuanRemoveBg
                        ? 'bg-[#FF6B00] text-black border-[#FF6B00]'
                        : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                    }`}
                  >
                    <Sparkles size={13} />
                    <span>Hapus Latar</span>
                  </button>
                </div>

                {/* Optional Text Overlay Controls */}
                <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 space-y-2.5">
                  <input
                    type="text"
                    maxLength={40}
                    value={satuanText}
                    onChange={(e) => setSatuanText(e.target.value)}
                    placeholder="Teks di atas stiker (opsional)..."
                    className="w-full h-9 px-3 rounded-lg bg-[#141414] border border-[#262626] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'top', label: 'Atas' },
                          { id: 'bottom', label: 'Bawah' },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => setSatuanTextPos(pos.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
                            satuanTextPos === pos.id
                              ? 'bg-white text-black border-white'
                              : 'bg-[#141414] text-[#888888] border-[#262626]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'white', label: 'Putih', swatch: 'bg-white' },
                          { id: 'black', label: 'Hitam', swatch: 'bg-black border border-white/40' },
                          { id: 'yellow', label: 'Kuning', swatch: 'bg-[#FACC15]' },
                        ] as const
                      ).map((col) => (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setSatuanTextColor(col.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border inline-flex items-center gap-1.5 ${
                            satuanTextColor === col.id
                              ? 'border-white text-white bg-[#1A1A1A]'
                              : 'border-[#262626] text-[#888888] bg-[#141414]'
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${col.swatch}`} />
                          <span>{col.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 2 Bottom CTAs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={satuanBusy}
                    onClick={handleSaveSatuan}
                    className="h-12 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-50 text-black font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Check size={15} />
                    <span>SIMPAN KE SAVERLY</span>
                  </button>
                  <button
                    type="button"
                    disabled={satuanBusy}
                    onClick={handleSendSatuanWhatsApp}
                    className="h-12 rounded-xl bg-transparent border border-[#25D366] hover:bg-[#25D366]/10 disabled:opacity-50 text-[#25D366] font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Share2 size={15} />
                    <span>KIRIM KE WHATSAPP</span>
                  </button>
                </div>
              </div>
            )}

            {/* Stiker Satuan Saya - 4-column grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-mono tracking-[0.2em] text-[#888888] uppercase">
                  STIKER SATUAN SAYA
                </h2>
                <span className="text-[11px] font-mono text-[#666666] tabular-nums">
                  {singleStickers.length} stiker
                </span>
              </div>

              {singleStickers.length === 0 ? (
                <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 text-center text-xs text-[#888888]">
                  Belum ada stiker satuan tersimpan. Pilih foto di atas untuk membuat stiker pertamamu.
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2.5">
                  {singleStickers.map((stk) => {
                    const src = stk.stickerDataUrl || stk.objectUrl;
                    if (!src) return null;
                    return (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => setPreviewSingleItem(stk)}
                        className="aspect-square rounded-xl bg-[#121212] border border-[#262626] hover:border-white/50 p-1.5 flex items-center justify-center overflow-hidden transition-colors"
                      >
                        <img
                          src={src}
                          alt={stk.name}
                          className="w-full h-full object-contain"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== MODE PACK STICKER ==================== */}
        {activeTab === 'pack' && (
          <div className="space-y-6">
            {/* Step 1: Buat Pack */}
            <section className="bg-[#121212] border border-[#262626] rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FF6B00] uppercase">
                  STEP 1 · BUAT PACK
                </div>
                {editingPackId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPackId(null);
                      setPackName('');
                      setPackAuthor('RafzX');
                      setPackItems([]);
                      setPackCoverIndex(0);
                    }}
                    className="text-[11px] font-mono text-[#888888] hover:text-white underline"
                  >
                    Buat Pack Baru
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-mono text-[#888888] uppercase">
                      Nama Pack *
                    </label>
                    <span className="text-[10px] font-mono text-[#666666] tabular-nums">
                      {packName.length}/20
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={20}
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    placeholder="Contoh: Stiker RafzX"
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#888888] uppercase mb-1">
                    Pembuat
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={packAuthor}
                    onChange={(e) => setPackAuthor(e.target.value)}
                    placeholder="RafzX"
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              {/* Cover Pack Preview */}
              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#141414] border border-[#262626] flex items-center justify-center overflow-hidden shrink-0">
                  {packItems[packCoverIndex] ? (
                    <img
                      src={packItems[packCoverIndex].webpDataUrl}
                      alt="Cover Pack"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Layers size={18} className="text-[#666666]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">Cover Pack</div>
                  <div className="text-[11px] text-[#888888] leading-snug">
                    {packItems[packCoverIndex]
                      ? 'Ketuk foto lain di grid di bawah untuk mengganti cover pack.'
                      : 'Foto pertama yang kamu tambah otomatis menjadi cover pack.'}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Tambah Stiker */}
            <section className="bg-[#121212] border border-[#262626] rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono tracking-[0.18em] text-[#FF6B00] uppercase">
                    STEP 2 · TAMBAH STIKER
                  </div>
                  <div className="text-xs font-mono text-[#D4D4D4] mt-0.5 tabular-nums">
                    {packItems.length} / 30 stiker - Minimal 3 untuk export
                  </div>
                </div>

                <button
                  type="button"
                  disabled={packProcessing || packItems.length >= 30}
                  onClick={() => packInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-40 text-black font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Plus size={14} />
                  <span>{packProcessing ? 'Memproses...' : 'Tambah Foto'}</span>
                </button>
              </div>

              {packItems.length === 0 ? (
                <button
                  type="button"
                  onClick={() => packInputRef.current?.click()}
                  className="w-full py-8 rounded-xl bg-[#0A0A0A] border border-dashed border-[#2C2C2C] hover:border-[#FF6B00] flex flex-col items-center justify-center gap-2 text-center transition-colors"
                >
                  <Plus size={22} className="text-[#FF6B00]" />
                  <span className="text-xs font-semibold text-white">
                    Pilih 3 s/d 30 Foto Sekaligus
                  </span>
                  <span className="text-[11px] text-[#888888]">
                    Semua foto otomatis diubah ke WebP 512x512 (&lt;100KB)
                  </span>
                </button>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {packItems.map((item, idx) => {
                    const isCover = idx === packCoverIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openPackItemEditor(item)}
                        className={`relative aspect-square rounded-xl bg-[#0A0A0A] border p-1.5 flex items-center justify-center overflow-hidden transition-colors ${
                          isCover
                            ? 'border-[#FF6B00]'
                            : 'border-[#262626] hover:border-white/50'
                        }`}
                      >
                        <img
                          src={item.webpDataUrl}
                          alt={`Stiker ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                        {isCover && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#FF6B00] text-black text-[9px] font-mono font-bold uppercase">
                            COVER
                          </span>
                        )}
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-[#D4D4D4] tabular-nums">
                          {Math.round(item.sizeBytes / 1024)}KB
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Step 3: Simpan & Export */}
            <section className="bg-[#121212] border border-[#262626] rounded-2xl p-4 space-y-3">
              <div className="text-[11px] font-mono tracking-[0.18em] text-[#FF6B00] uppercase">
                STEP 3 · SIMPAN &amp; EXPORT
              </div>

              {packItems.length < 3 && (
                <div className="text-xs font-semibold text-[#EF4444]">
                  Butuh minimal 3 stiker
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={packProcessing || packItems.length === 0 || !packName.trim()}
                  onClick={() => void handleSavePackToIdb()}
                  className="h-12 rounded-xl bg-white hover:bg-neutral-200 disabled:bg-[#262626] disabled:text-[#666666] text-black font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
                >
                  <Check size={15} />
                  <span>SIMPAN PACK</span>
                </button>
                <button
                  type="button"
                  disabled={packProcessing || !packCanExport}
                  onClick={() => void handleExportCurrentPack()}
                  className="h-12 rounded-xl bg-transparent border border-[#25D366] disabled:border-[#333333] disabled:text-[#666666] text-[#25D366] hover:bg-[#25D366]/10 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
                >
                  <FolderArchive size={15} />
                  <span>TAMBAH KE WHATSAPP</span>
                </button>
              </div>
            </section>

            {/* Pack Saya - Horizontal Card List */}
            <section ref={packSayaRef} id="pack-saya-section" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-mono tracking-[0.2em] text-[#888888] uppercase">
                  PACK SAYA
                </h2>
                <span className="text-[11px] font-mono text-[#666666] tabular-nums">
                  {savedPacks.length} pack
                </span>
              </div>

              {savedPacks.length === 0 ? (
                <div className="bg-[#121212] border border-[#262626] rounded-2xl p-6 text-center text-xs text-[#888888]">
                  Belum ada pack tersimpan di IndexedDB. Buat pack minimal 3 stiker lalu tekan SIMPAN PACK.
                </div>
              ) : (
                <div className="flex flex-row gap-3 overflow-x-auto pb-2 no-scrollbar">
                  {savedPacks.map((pack) => (
                    <div
                      key={pack.id}
                      className="w-[230px] shrink-0 bg-[#121212] border border-[#262626] rounded-2xl p-3.5 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-[#0A0A0A] border border-[#222222] overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            src={pack.cover}
                            alt={pack.nama}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {pack.nama}
                          </div>
                          <div className="text-xs font-mono text-[#888888]">
                            {pack.stickers.length} stiker
                          </div>
                          <div className="text-[10px] font-mono text-[#666666] truncate">
                            by {pack.pembuat}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingPack(pack)}
                          className="h-8 rounded-lg bg-[#0A0A0A] border border-[#262626] hover:border-white/40 text-[11px] font-semibold text-white flex items-center justify-center gap-1"
                        >
                          <Eye size={11} />
                          <span>Lihat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void exportPackArchive(pack)}
                          className="h-8 rounded-lg bg-[#0A0A0A] border border-[#25D366]/60 text-[11px] font-semibold text-[#25D366] flex items-center justify-center gap-1"
                        >
                          <Download size={11} />
                          <span>Export</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteStickerPackRecord(pack.id);
                            await loadSavedPacks();
                            onShowToast(`Pack "${pack.nama}" dihapus.`);
                          }}
                          className="h-8 rounded-lg bg-[#0A0A0A] border border-[#EF4444]/40 text-[11px] font-semibold text-[#F87171] flex items-center justify-center gap-1"
                        >
                          <Trash2 size={11} />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* ==================== MODAL: SINGLE STICKER PREVIEW ==================== */}
      {previewSingleItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewSingleItem(null)}
        >
          <div
            className="w-full max-w-sm bg-[#121212] border border-[#262626] rounded-2xl p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <div className="text-sm font-bold text-white truncate">
                  {previewSingleItem.stickerText || previewSingleItem.name}
                </div>
                <div className="text-[11px] font-mono text-[#888888]">
                  {(previewSingleItem.sizeBytes / 1024).toFixed(1)} KB · 512x512 WebP
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSingleItem(null)}
                className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="aspect-square bg-[#0A0A0A] border border-[#222222] rounded-xl p-4 flex items-center justify-center">
              <img
                src={previewSingleItem.stickerDataUrl || previewSingleItem.objectUrl}
                alt={previewSingleItem.name}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const src =
                    previewSingleItem.stickerDataUrl || previewSingleItem.objectUrl;
                  if (src) {
                    void shareOrDownloadStickerWebP(
                      src,
                      previewSingleItem.name.endsWith('.webp')
                        ? previewSingleItem.name
                        : `${previewSingleItem.name}.webp`,
                      onShowToast
                    );
                  }
                }}
                className="h-11 rounded-xl bg-transparent border border-[#25D366] text-[#25D366] font-bold text-xs uppercase flex items-center justify-center gap-1.5"
              >
                <Share2 size={14} />
                <span>Kirim</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteSingleSticker(previewSingleItem.id);
                  setPreviewSingleItem(null);
                }}
                className="h-11 rounded-xl bg-[#0A0A0A] border border-[#EF4444]/50 text-[#F87171] font-bold text-xs uppercase flex items-center justify-center gap-1.5"
              >
                <Trash2 size={14} />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT STICKER INSIDE PACK ==================== */}
      {activeEditingPackItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingPackItemId(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#121212] border border-[#262626] rounded-t-3xl sm:rounded-2xl p-4 space-y-3.5 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Edit Stiker Pack</h2>
              <button
                type="button"
                onClick={() => setEditingPackItemId(null)}
                className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="w-48 h-48 mx-auto rounded-2xl bg-[#0A0A0A] border border-[#262626] p-2 flex items-center justify-center">
              <img
                src={itemLivePreview || activeEditingPackItem.webpDataUrl}
                alt="Preview Edit"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setItemShape('square')}
                className={`h-9 rounded-xl border text-[11px] font-semibold ${
                  itemShape === 'square'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                }`}
              >
                Kotak
              </button>
              <button
                type="button"
                onClick={() => setItemShape('circle')}
                className={`h-9 rounded-xl border text-[11px] font-semibold ${
                  itemShape === 'circle'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                }`}
              >
                Bulat
              </button>
              <button
                type="button"
                onClick={() => setItemRemoveBg((v) => !v)}
                className={`h-9 rounded-xl border text-[11px] font-semibold ${
                  itemRemoveBg
                    ? 'bg-[#FF6B00] text-black border-[#FF6B00]'
                    : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3]'
                }`}
              >
                Hapus Latar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[#0A0A0A] border border-[#222222] rounded-xl px-3 py-2">
                <div className="text-[10px] font-mono text-[#888888] flex justify-between">
                  <span>Zoom</span>
                  <span>{itemZoom.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={itemZoom}
                  onChange={(e) => setItemZoom(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setItemRotation((r) => (r + 90) % 360)}
                className="bg-[#0A0A0A] border border-[#222222] rounded-xl px-3 py-2 text-xs font-mono text-white flex items-center justify-center gap-1.5"
              >
                <RotateCw size={13} />
                <span>Putar ({itemRotation}°)</span>
              </button>
            </div>

            <div className="space-y-2 bg-[#0A0A0A] border border-[#222222] rounded-xl p-2.5">
              <input
                type="text"
                maxLength={40}
                value={itemText}
                onChange={(e) => setItemText(e.target.value)}
                placeholder="Teks stiker (opsional)..."
                className="w-full h-9 px-3 rounded-lg bg-[#141414] border border-[#262626] text-xs text-white focus:outline-none focus:border-white"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {(['top', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setItemTextPos(pos)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono ${
                        itemTextPos === pos
                          ? 'bg-white text-black'
                          : 'bg-[#141414] text-[#888888]'
                      }`}
                    >
                      {pos === 'top' ? 'Atas' : 'Bawah'}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {(['white', 'black', 'yellow'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setItemTextColor(c)}
                      className={`px-2 py-1 rounded text-[11px] font-mono ${
                        itemTextColor === c
                          ? 'bg-white text-black'
                          : 'bg-[#141414] text-[#888888]'
                      }`}
                    >
                      {c === 'white' ? 'Putih' : c === 'black' ? 'Hitam' : 'Kuning'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const idx = packItems.findIndex(
                    (p) => p.id === activeEditingPackItem.id
                  );
                  if (idx >= 0) {
                    setPackCoverIndex(idx);
                    onShowToast('Cover pack diperbarui.');
                  }
                }}
                className="h-10 rounded-xl bg-[#0A0A0A] border border-[#FF6B00]/60 text-[#FF6B00] text-xs font-semibold"
              >
                Jadikan Cover
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = packItems.findIndex(
                    (p) => p.id === activeEditingPackItem.id
                  );
                  setPackItems((prev) =>
                    prev.filter((p) => p.id !== activeEditingPackItem.id)
                  );
                  if (idx <= packCoverIndex && packCoverIndex > 0) {
                    setPackCoverIndex((c) => Math.max(0, c - 1));
                  }
                  setEditingPackItemId(null);
                  onShowToast('Stiker dihapus dari pack.');
                }}
                className="h-10 rounded-xl bg-[#0A0A0A] border border-[#EF4444]/50 text-[#F87171] text-xs font-semibold"
              >
                Hapus
              </button>
              <button
                type="button"
                onClick={() => void handleSavePackItemEdit()}
                className="h-10 rounded-xl bg-white text-black text-xs font-bold"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: VIEW SAVED PACK ==================== */}
      {viewingPack && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setViewingPack(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#121212] border border-[#262626] rounded-t-3xl sm:rounded-2xl p-4 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={viewingPack.cover}
                  alt={viewingPack.nama}
                  className="w-10 h-10 rounded-lg bg-[#0A0A0A] border border-[#222222] object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {viewingPack.nama}
                  </div>
                  <div className="text-[11px] font-mono text-[#888888]">
                    {viewingPack.stickers.length} stiker · by {viewingPack.pembuat}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPack(null)}
                className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-4 gap-2">
              {viewingPack.stickers.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    void shareOrDownloadStickerWebP(
                      url,
                      `${viewingPack.nama}-${idx + 1}.webp`,
                      onShowToast
                    )
                  }
                  title="Ketuk untuk kirim / unduh WebP"
                  className="aspect-square rounded-xl bg-[#0A0A0A] border border-[#222222] hover:border-[#25D366] p-1 flex items-center justify-center"
                >
                  <img
                    src={url}
                    alt={`Stiker ${idx + 1}`}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                void exportPackArchive(viewingPack);
                setViewingPack(null);
              }}
              className="w-full h-11 rounded-xl bg-transparent border border-[#25D366] text-[#25D366] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
            >
              <FolderArchive size={15} />
              <span>Export Pack ZIP (.webp)</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODAL: 3-STEP EXPORT GUIDE ==================== */}
      {exportGuidePackName && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setExportGuidePackName(null)}
        >
          <div
            className="w-full max-w-sm bg-[#121212] border border-[#262626] rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#25D366] uppercase">
                  EXPORT BERHASIL
                </div>
                <h2 className="text-base font-bold text-white">
                  Cara Pasang "{exportGuidePackName}"
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExportGuidePackName(null)}
                className="w-8 h-8 rounded-full bg-[#1A1A1A] flex items-center justify-center text-white"
              >
                <X size={15} />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-[#D4D4D4] leading-relaxed">
              <li className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3">
                <span className="font-bold text-white">1. Ekstrak File ZIP:</span>{' '}
                Buka folder Download di HP kamu lalu ekstrak file ZIP pack stiker (semua sudah berformat WebP 512x512 &lt;100KB).
              </li>
              <li className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3">
                <span className="font-bold text-white">2. Tambahkan ke WhatsApp:</span>{' '}
                Buka aplikasi <em>Personal Stickers for WhatsApp</em> / <em>Sticker Maker</em>, lalu pilih folder hasil ekstrak tadi atau kirim stiker langsung via menu Bagikan WhatsApp.
              </li>
              <li className="bg-[#0A0A0A] border border-[#222222] rounded-xl p-3">
                <span className="font-bold text-white">3. Pakai di Chat:</span>{' '}
                Buka WhatsApp &rarr; ikon Stiker &rarr; pack <strong>{exportGuidePackName}</strong> siap dikirim ke teman.
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setExportGuidePackName(null)}
              className="w-full h-11 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
