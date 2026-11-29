import { LocalMediaItem } from '../types/saverly';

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
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function ingestSelectedFiles(
  fileList: FileList | File[],
  forceStatus?: boolean
): Promise<LocalMediaItem[]> {
  const files = Array.from(fileList);
  const results: LocalMediaItem[] = [];

  for (const file of files) {
    if (file.name.startsWith('.')) continue;
    const lower = file.name.toLowerCase();
    const isVideo =
      file.type.startsWith('video/') ||
      lower.endsWith('.mp4') ||
      lower.endsWith('.3gp') ||
      lower.endsWith('.mkv') ||
      lower.endsWith('.webm');
    const isImage =
      file.type.startsWith('image/') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png') ||
      lower.endsWith('.webp');

    if (!isVideo && !isImage) continue;

    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
    const isStatus =
      forceStatus ?? relPath.toLowerCase().includes('.statuses');

    const dataUrl = await readFileAsDataUrl(file);
    const id = `${isStatus ? 'status' : 'media'}_${file.name}_${file.size}_${file.lastModified}`;
    results.push({
      id,
      name: file.name,
      dataUrl,
      mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      isVideo,
      isStatus,
      sizeBytes: file.size,
      lastModifiedMs: file.lastModified || Date.now(),
    });
  }

  if (results.length > 0) {
    await saveMediaItemsToDb(results);
  }
  return loadAllMediaItems();
}

export function downloadMediaItem(item: LocalMediaItem): string {
  const targetName = `SAVERLY_${Date.now()}_${item.name}`;
  const a = document.createElement('a');
  a.href = item.dataUrl;
  a.download = targetName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return `Tersimpan sebagai ${targetName}`;
}

export async function shareMediaItem(item: LocalMediaItem): Promise<{ ok: boolean; message: string }> {
  try {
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

    downloadMediaItem(item);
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
