import { LocalMediaItem } from '../types/saverly';
import {
  saveNativeMediaToSaverly,
  shareNativeMediaItem,
} from '../services/nativeBridge';

const DB_NAME = 'saverly_media_db';
const STORE_NAME = 'media_items';
const DB_VERSION = 1;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

export async function loadAllMediaItems(): Promise<LocalMediaItem[]> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as LocalMediaItem[]) || [];
        resolve(items.sort((a, b) => b.lastModifiedMs - a.lastModifiedMs));
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveMediaItemsToDb(items: LocalMediaItem[]): Promise<void> {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Transaksi dibatalkan'));
    };
  });
}

export async function clearAllLocalMedia(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore storage errors cleanly
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function extractVideoDuration(dataUrl: string): Promise<number | undefined> {
  if (typeof document === 'undefined') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    let settled = false;
    const finish = (val: number | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(undefined), 2500);
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
      finish(dur);
    };
    video.onerror = () => finish(undefined);
    video.src = dataUrl;
  });
}

function detectMediaCategory(
  file: File,
  relPath: string
): LocalMediaItem['category'] | null {
  const lower = file.name.toLowerCase();
  const mime = file.type.toLowerCase();
  const pathLower = relPath.toLowerCase();

  if (mime.includes('gif') || lower.endsWith('.gif')) return 'GIF';
  if (
    mime.includes('webp') ||
    lower.endsWith('.webp') ||
    pathLower.includes('sticker')
  ) {
    return 'STICKER';
  }
  if (
    mime.startsWith('video/') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.3gp') ||
    lower.endsWith('.mkv') ||
    lower.endsWith('.webm')
  ) {
    return 'VIDEO';
  }
  if (
    mime.includes('ogg') ||
    lower.endsWith('.opus') ||
    lower.endsWith('.oga') ||
    lower.endsWith('.ogg') ||
    pathLower.includes('voice notes')
  ) {
    return 'VOICE';
  }
  if (
    mime.startsWith('audio/') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.aac') ||
    lower.endsWith('.wav')
  ) {
    return 'AUDIO';
  }
  if (
    mime.includes('pdf') ||
    mime.includes('document') ||
    mime.includes('msword') ||
    mime.includes('spreadsheet') ||
    mime.includes('presentation') ||
    mime.startsWith('text/') ||
    lower.endsWith('.pdf') ||
    lower.endsWith('.doc') ||
    lower.endsWith('.docx') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    pathLower.includes('documents')
  ) {
    return 'DOC';
  }
  if (
    pathLower.includes('profile photos') ||
    pathLower.includes('avatar') ||
    lower.includes('profile')
  ) {
    return 'PROFILE';
  }
  if (
    mime.startsWith('image/') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png')
  ) {
    return 'PHOTO';
  }
  return null;
}

export async function ingestSelectedFiles(
  fileList: FileList | File[],
  forceStatus?: boolean
): Promise<LocalMediaItem[]> {
  const files = Array.from(fileList);
  const results: LocalMediaItem[] = [];

  for (const file of files) {
    if (file.name.startsWith('.')) continue;
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
    const category = detectMediaCategory(file, relPath);
    if (!category) continue;

    const isVideo = category === 'VIDEO';
    const isStatus =
      forceStatus ?? relPath.toLowerCase().includes('.statuses');

    const dataUrl = await readFileAsDataUrl(file);
    const durationSec = isVideo ? await extractVideoDuration(dataUrl) : undefined;
    const id = `${isStatus ? 'status' : 'media'}_${file.name}_${file.size}_${file.lastModified}`;
    results.push({
      id,
      name: file.name,
      dataUrl,
      mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      isVideo,
      isStatus,
      category,
      durationSec,
      sizeBytes: file.size,
      lastModifiedMs: file.lastModified || Date.now(),
    });
  }

  if (results.length > 0) {
    await saveMediaItemsToDb(results);
  }
  return loadAllMediaItems();
}

function resolveDefaultSubFolder(item: LocalMediaItem, explicitSubFolder?: string): string {
  if (explicitSubFolder && explicitSubFolder.trim().length > 0) {
    return explicitSubFolder.trim();
  }
  const lowerName = (item.name || '').toLowerCase();
  const lowerPath = (item.filePath || '').toLowerCase();
  if (
    item.category === 'STICKER' ||
    lowerName.endsWith('.webp') ||
    lowerPath.includes('sticker')
  ) {
    return 'SAVERLY/Stickers';
  }
  if (item.isVideo || item.category === 'VIDEO' || /\.(mp4|mkv|3gp|webm)$/i.test(lowerName)) {
    return 'SAVERLY/Video';
  }
  return 'SAVERLY/Foto';
}

export async function saveMediaItemResult(
  item: LocalMediaItem,
  subFolder?: string
): Promise<{ ok: boolean; message: string }> {
  const targetSubFolder = resolveDefaultSubFolder(item, subFolder);

  try {
    const nativeMsg = await saveNativeMediaToSaverly(item, targetSubFolder);
    if (nativeMsg) {
      return { ok: true, message: 'Berhasil disimpan' };
    }
  } catch (err) {
    const reason =
      err instanceof Error && err.message
        ? err.message
        : item.isVideo
          ? 'Gagal menyimpan video ke folder SAVERLY/Video'
          : 'Gagal menyimpan file ke folder SAVERLY';
    return {
      ok: false,
      message: reason,
    };
  }

  if (!item.dataUrl || item.dataUrl.trim().length === 0) {
    return {
      ok: false,
      message: 'File belum ditemukan, buka WhatsApp dulu agar file ter-download',
    };
  }

  try {
    const targetName = item.name.startsWith('SAVERLY_')
      ? item.name
      : `SAVERLY_${Date.now()}_${item.name}`;
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = targetName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {
      ok: true,
      message: 'Berhasil disimpan',
    };
  } catch {
    return {
      ok: false,
      message: 'Gagal mengunduh file media. Periksa izin penyimpanan.',
    };
  }
}

export async function downloadMediaItem(
  item: LocalMediaItem,
  subFolder?: string
): Promise<string> {
  const res = await saveMediaItemResult(item, subFolder);
  return res.message;
}

export async function shareMediaItem(item: LocalMediaItem): Promise<{ ok: boolean; message: string }> {
  try {
    if (await shareNativeMediaItem(item)) {
      return { ok: true, message: 'Membuka menu bagikan...' };
    }

    const res = await fetch(item.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], item.name, { type: item.mimeType });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      await navigator.share({
        title: 'Bagikan Media SAVERLY',
        files: [file],
      });
      return { ok: true, message: 'Media dibagikan.' };
    }

    await downloadMediaItem(item);
    return {
      ok: true,
      message: 'Share API tidak didukung; media diunduh ke perangkat.',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, message: 'Berbagi dibatalkan.' };
    }
    return { ok: false, message: 'Gagal membagikan media.' };
  }
}
