import { StickerPackRecord, WhatsAppPackage } from '../types';

const DB_NAME = 'saverly_db';
const DB_VERSION = 2;
const STORE_HANDLES = 'handles';
const STORE_STICKERS = 'stickers';
const STORE_SAVERLY_STICKERS = 'saverly_stickers';
const STORE_SAVERLY_STICKER_PACKS = 'saverly_sticker_packs';
const STORE_SAVED_STATUS = 'saved_status';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
      if (!db.objectStoreNames.contains(STORE_STICKERS)) {
        db.createObjectStore(STORE_STICKERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SAVERLY_STICKERS)) {
        db.createObjectStore(STORE_SAVERLY_STICKERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SAVERLY_STICKER_PACKS)) {
        db.createObjectStore(STORE_SAVERLY_STICKER_PACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SAVED_STATUS)) {
        db.createObjectStore(STORE_SAVED_STATUS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getHandleKey(pkg?: WhatsAppPackage): string {
  return pkg ? `whatsapp_folder_${pkg}` : 'whatsapp_folder';
}

export async function saveDirectoryHandle(
  handle: FileSystemDirectoryHandle,
  pkg?: WhatsAppPackage
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).put(handle, getHandleKey(pkg));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getDirectoryHandle(
  pkg?: WhatsAppPackage
): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const store = tx.objectStore(STORE_HANDLES);
      const req = store.get(getHandleKey(pkg));
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result as FileSystemDirectoryHandle);
          return;
        }
        if (!pkg || pkg === 'com.whatsapp') {
          const legacyReq = store.get('whatsapp_folder');
          legacyReq.onsuccess = () =>
            resolve((legacyReq.result as FileSystemDirectoryHandle) ?? null);
          legacyReq.onerror = () => reject(legacyReq.error);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(pkg?: WhatsAppPackage): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      const store = tx.objectStore(STORE_HANDLES);
      if (pkg) {
        store.delete(getHandleKey(pkg));
        if (pkg === 'com.whatsapp') {
          store.delete('whatsapp_folder');
        }
      } else {
        store.clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export interface StoredStickerRecord {
  id: string;
  name: string;
  sizeBytes: number;
  lastModified: number;
  date: string;
  stickerDataUrl: string;
  stickerText: string;
}

export async function saveStickerRecord(record: StoredStickerRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORE_SAVERLY_STICKERS, STORE_STICKERS],
      'readwrite'
    );
    tx.objectStore(STORE_SAVERLY_STICKERS).put(record);
    tx.objectStore(STORE_STICKERS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllStickerRecords(): Promise<StoredStickerRecord[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [STORE_SAVERLY_STICKERS, STORE_STICKERS],
        'readonly'
      );
      const req1 = tx.objectStore(STORE_SAVERLY_STICKERS).getAll();
      const req2 = tx.objectStore(STORE_STICKERS).getAll();
      let list1: StoredStickerRecord[] = [];
      let list2: StoredStickerRecord[] = [];

      req1.onsuccess = () => {
        list1 = (req1.result as StoredStickerRecord[]) ?? [];
      };
      req2.onsuccess = () => {
        list2 = (req2.result as StoredStickerRecord[]) ?? [];
      };
      tx.oncomplete = () => {
        const merged = new Map<string, StoredStickerRecord>();
        for (const item of [...list2, ...list1]) {
          merged.set(item.id, item);
        }
        resolve(Array.from(merged.values()));
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return [];
  }
}

export async function deleteStickerRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [STORE_SAVERLY_STICKERS, STORE_STICKERS],
        'readwrite'
      );
      tx.objectStore(STORE_SAVERLY_STICKERS).delete(id);
      tx.objectStore(STORE_STICKERS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearAllStickerRecords(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [STORE_SAVERLY_STICKERS, STORE_STICKERS, STORE_SAVERLY_STICKER_PACKS],
        'readwrite'
      );
      tx.objectStore(STORE_SAVERLY_STICKERS).clear();
      tx.objectStore(STORE_STICKERS).clear();
      tx.objectStore(STORE_SAVERLY_STICKER_PACKS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveStickerPackRecord(
  pack: StickerPackRecord
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAVERLY_STICKER_PACKS, 'readwrite');
    tx.objectStore(STORE_SAVERLY_STICKER_PACKS).put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllStickerPacks(): Promise<StickerPackRecord[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVERLY_STICKER_PACKS, 'readonly');
      const req = tx.objectStore(STORE_SAVERLY_STICKER_PACKS).getAll();
      req.onsuccess = () =>
        resolve(
          ((req.result as StickerPackRecord[]) ?? []).sort(
            (a, b) => b.created_at - a.created_at
          )
        );
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteStickerPackRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVERLY_STICKER_PACKS, 'readwrite');
      tx.objectStore(STORE_SAVERLY_STICKER_PACKS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function markStatusSavedInIdb(key: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVED_STATUS, 'readwrite');
      tx.objectStore(STORE_SAVED_STATUS).put(Date.now(), key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function getSavedStatusKeys(): Promise<Set<string>> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVED_STATUS, 'readonly');
      const req = tx.objectStore(STORE_SAVED_STATUS).getAllKeys();
      req.onsuccess = () => resolve(new Set((req.result as string[]) ?? []));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return new Set();
  }
}

export async function clearAllSavedStatusKeys(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVED_STATUS, 'readwrite');
      tx.objectStore(STORE_SAVED_STATUS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
