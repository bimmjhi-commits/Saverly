import {
  StickerShape,
  StickerTextColor,
  StickerTextPosition,
} from '../types';

export interface RenderStickerParams {
  imageSrc: string;
  shape: StickerShape;
  removeBg: boolean;
  zoom: number;
  rotationDeg: number;
  offsetX: number; // normalized -1..1 relative to 512 canvas
  offsetY: number; // normalized -1..1 relative to 512 canvas
  text: string;
  textPos: StickerTextPosition;
  textColor: StickerTextColor;
}

export interface RenderedStickerOutput {
  dataUrl: string;
  blob: Blob;
  sizeBytes: number;
}

const CANVAS_SIZE = 512;
const MAX_WHATSAPP_BYTES = 100 * 1024; // < 100 KB WhatsApp rule

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}

/**
 * Simple, reliable offline background removal:
 * Removes edge-connected light/white background pixels AND uniform near-white background pixels.
 * If the image is too bright everywhere (which would erase >85% of pixels), gracefully falls back cleanly.
 */
function applySimpleBackgroundRemoval(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const totalPixels = width * height;

    // Sample corner pixel to detect uniform background tone
    const corners = [
      0,
      (width - 1) * 4,
      (height - 1) * width * 4,
      (height * width - 1) * 4,
    ];
    let bgR = 255;
    let bgG = 255;
    let bgB = 255;
    let sampleCount = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;

    for (const idx of corners) {
      if (data[idx + 3] > 200) {
        sumR += data[idx];
        sumG += data[idx + 1];
        sumB += data[idx + 2];
        sampleCount++;
      }
    }
    if (sampleCount > 0) {
      bgR = Math.round(sumR / sampleCount);
      bgG = Math.round(sumG / sampleCount);
      bgB = Math.round(sumB / sampleCount);
    }

    const isWhiteOrMatchingBg = (i: number): boolean => {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) return false;

      // Near-white pixel check
      const isNearWhite = r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 22;
      if (isNearWhite) return true;

      // Distance from detected corner background color (if corners are light/uniform)
      const bgLuma = (bgR + bgG + bgB) / 3;
      if (bgLuma >= 180) {
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist <= 64) return true;
      }
      return false;
    };

    const mask = new Uint8Array(totalPixels);
    let removedCount = 0;

    for (let p = 0; p < totalPixels; p++) {
      if (isWhiteOrMatchingBg(p * 4)) {
        mask[p] = 1;
        removedCount++;
      }
    }

    // Safety guard: if removal would wipe >88% of image, fallback cleanly without erasing
    if (removedCount === 0 || removedCount > totalPixels * 0.88) {
      return;
    }

    for (let p = 0; p < totalPixels; p++) {
      if (mask[p] === 1) {
        data[p * 4 + 3] = 0;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback gracefully: leave canvas as-is
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal mengonversi stiker ke base64.'));
    reader.readAsDataURL(blob);
  });
}

export async function renderStickerWebP(
  params: RenderStickerParams
): Promise<RenderedStickerOutput> {
  const img = await loadImage(params.imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak didukung browser.');
  }

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Offscreen photo layer so background removal only touches the photo before shape/text
  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = CANVAS_SIZE;
  photoCanvas.height = CANVAS_SIZE;
  const pCtx = photoCanvas.getContext('2d');
  if (!pCtx) {
    throw new Error('Canvas 2D tidak didukung browser.');
  }

  pCtx.save();
  if (params.shape === 'circle') {
    pCtx.beginPath();
    pCtx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 4, 0, Math.PI * 2);
    pCtx.closePath();
    pCtx.clip();
  } else {
    // Rounded-square crisp sticker edge
    const r = 32;
    pCtx.beginPath();
    pCtx.moveTo(r, 0);
    pCtx.lineTo(CANVAS_SIZE - r, 0);
    pCtx.quadraticCurveTo(CANVAS_SIZE, 0, CANVAS_SIZE, r);
    pCtx.lineTo(CANVAS_SIZE, CANVAS_SIZE - r);
    pCtx.quadraticCurveTo(CANVAS_SIZE, CANVAS_SIZE, CANVAS_SIZE - r, CANVAS_SIZE);
    pCtx.lineTo(r, CANVAS_SIZE);
    pCtx.quadraticCurveTo(0, CANVAS_SIZE, 0, CANVAS_SIZE - r);
    pCtx.lineTo(0, r);
    pCtx.quadraticCurveTo(0, 0, r, 0);
    pCtx.closePath();
    pCtx.clip();
  }

  // Fallback subtle white canvas only when background is NOT removed? Keep transparent outside photo so WhatsApp stickers look native!
  const baseScale = Math.max(CANVAS_SIZE / img.width, CANVAS_SIZE / img.height);
  const scale = baseScale * Math.max(0.4, Math.min(3, params.zoom));
  const drawW = img.width * scale;
  const drawH = img.height * scale;

  pCtx.translate(
    CANVAS_SIZE / 2 + params.offsetX * (CANVAS_SIZE / 2),
    CANVAS_SIZE / 2 + params.offsetY * (CANVAS_SIZE / 2)
  );
  pCtx.rotate((params.rotationDeg * Math.PI) / 180);
  pCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  pCtx.restore();

  if (params.removeBg) {
    applySimpleBackgroundRemoval(pCtx, CANVAS_SIZE, CANVAS_SIZE);
  }

  ctx.drawImage(photoCanvas, 0, 0);

  // Optional crisp WhatsApp-style text overlay
  const trimmedText = params.text.trim();
  if (trimmedText) {
    ctx.save();
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;

    const fillColor =
      params.textColor === 'yellow'
        ? '#FACC15'
        : params.textColor === 'black'
        ? '#0A0A0A'
        : '#FFFFFF';
    const strokeColor =
      params.textColor === 'black' ? '#FFFFFF' : '#0A0A0A';

    const y = params.textPos === 'top' ? 64 : CANVAS_SIZE - 64;
    ctx.strokeStyle = strokeColor;
    ctx.strokeText(trimmedText, CANVAS_SIZE / 2, y, CANVAS_SIZE - 48);
    ctx.fillStyle = fillColor;
    ctx.fillText(trimmedText, CANVAS_SIZE / 2, y, CANVAS_SIZE - 48);
    ctx.restore();
  }

  // Encode WebP starting at quality 0.9, stepping down automatically if > 100 KB
  const qualities = [0.9, 0.82, 0.74, 0.65, 0.55, 0.45];
  let bestBlob: Blob | null = null;
  for (const q of qualities) {
    const candidate = await canvasToBlob(canvas, 'image/webp', q);
    if (candidate) {
      bestBlob = candidate;
      if (candidate.size <= MAX_WHATSAPP_BYTES) {
        break;
      }
    }
  }

  if (!bestBlob) {
    const fallbackDataUrl = canvas.toDataURL('image/webp', 0.9);
    const res = await fetch(fallbackDataUrl);
    bestBlob = await res.blob();
  }

  const dataUrl = await blobToDataUrl(bestBlob);
  return {
    dataUrl,
    blob: bestBlob,
    sizeBytes: bestBlob.size,
  };
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

/**
 * Pure TypeScript offline CRC32 + Uncompressed ZIP builder (works completely offline with zero external libs).
 * WebP files are already compressed, so Store method (0) yields clean, fast, universally compatible ZIP archives.
 */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

export function buildOfflineZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    // Local file header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Method: Store (0)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, entry.data);

    // Central directory header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + size;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    ...centralParts.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer),
    endRecord.buffer.slice(endRecord.byteOffset, endRecord.byteOffset + endRecord.byteLength) as ArrayBuffer,
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}
