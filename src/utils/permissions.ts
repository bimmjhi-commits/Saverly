import { Capacitor } from '@capacitor/core';
import { DeviceInfoData, PermissionStatusKind, PrepItem } from '../types';

export async function queryBrowserPermission(
  name: PermissionName | 'notifications' | 'clipboard-read' | 'persistent-storage'
): Promise<PermissionStatusKind> {
  try {
    if (name === 'notifications' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      return 'prompt';
    }
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      const res = await navigator.permissions.query({ name: name as PermissionName });
      if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
        return res.state;
      }
    }
  } catch {
    return 'unsupported';
  }
  return 'unsupported';
}

export async function checkAllPrepItems(params: {
  folderConnected: boolean;
  folderName: string | null;
  folderNeedsPrompt: boolean;
}): Promise<PrepItem[]> {
  const notifAccessState = await queryBrowserPermission('notifications');
  const notifPermState: PermissionStatusKind =
    'Notification' in window
      ? Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
        ? 'denied'
        : 'prompt'
      : 'unsupported';

  const clipboardState = await queryBrowserPermission('clipboard-read');
  let persisted = false;
  try {
    if (navigator.storage && typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = false;
  }

  const isNative = Capacitor.isNativePlatform();

  return [
    {
      id: 'prep-folder',
      title: 'Folder WhatsApp',
      statusText: params.folderConnected
        ? `Terhubung (${params.folderName || 'Folder'})`
        : params.folderNeedsPrompt
        ? 'Perlu izin ulang'
        : 'Belum terhubung',
      actionLabel: 'UBAH',
      active: params.folderConnected,
      statusKind: params.folderConnected ? 'granted' : 'prompt',
      detail: isNative
        ? 'Di APK Android, pilih folder atau file lewat Pilih Folder (Alternatif) / Impor Chat (.txt).'
        : 'Dipilih lewat showDirectoryPicker() dan disimpan di IndexedDB.',
    },
    {
      id: 'prep-notif-access',
      title: 'Akses notifikasi',
      statusText:
        notifAccessState === 'granted'
          ? 'Aktif'
          : notifAccessState === 'denied'
          ? 'Ditolak'
          : notifAccessState === 'prompt'
          ? 'Belum diatur'
          : isNative
          ? 'Izin APK (Android 13+)'
          : 'Tidak didukung',
      actionLabel: 'ATUR',
      active: notifAccessState === 'granted',
      statusKind: notifAccessState,
      detail: isNative
        ? 'Menggunakan izin POST_NOTIFICATIONS pada AndroidManifest APK.'
        : 'Dicek langsung via navigator.permissions.query({ name: "notifications" }).',
    },
    {
      id: 'prep-notif-perm',
      title: 'Izin notifikasi',
      statusText:
        notifPermState === 'granted'
          ? 'Diizinkan'
          : notifPermState === 'denied'
          ? 'Ditolak'
          : notifPermState === 'prompt'
          ? 'Belum diizinkan'
          : 'Tidak didukung',
      actionLabel: 'ATUR',
      active: notifPermState === 'granted',
      statusKind: notifPermState,
      detail: 'Dicek langsung via Notification.permission.',
    },
    {
      id: 'prep-contacts',
      title: 'Izin kontak & papan klip',
      statusText:
        clipboardState === 'granted'
          ? 'Diizinkan'
          : clipboardState === 'denied'
          ? 'Ditolak'
          : clipboardState === 'prompt'
          ? 'Belum diatur'
          : 'Terbatas di browser',
      actionLabel: 'ATUR',
      active: clipboardState === 'granted',
      statusKind: clipboardState,
      detail: 'Dicek via navigator.permissions.query() pada API peramban.',
    },
    {
      id: 'prep-battery',
      title: 'Penyimpanan persisten',
      statusText: persisted ? 'Aktif (Persisten)' : 'Standar',
      actionLabel: 'ATUR',
      active: persisted,
      statusKind: persisted ? 'granted' : 'prompt',
      detail: 'Dicek via navigator.storage.persisted() agar data IndexedDB tidak terhapus.',
    },
  ];
}

export async function readRealDeviceInfo(): Promise<DeviceInfoData> {
  const ua = navigator.userAgent;

  // Parse OS from real userAgent
  let os = navigator.platform || 'Web';
  const androidMatch = ua.match(/Android\s+([\d.]+)/i);
  const winMatch = ua.match(/Windows NT\s+([\d.]+)/i);
  const macMatch = ua.match(/Mac OS X\s+([\d_]+)/i);
  const iosMatch = ua.match(/OS\s+([\d_]+)\s+like Mac OS X/i);
  if (androidMatch) {
    os = `Android ${androidMatch[1]}`;
  } else if (iosMatch) {
    os = `iOS ${iosMatch[1].replace(/_/g, '.')}`;
  } else if (macMatch) {
    os = `macOS ${macMatch[1].replace(/_/g, '.')}`;
  } else if (winMatch) {
    os = `Windows ${winMatch[1]}`;
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  // Parse device model from real userAgent if present
  let model = navigator.platform || 'Perangkat Web';
  const androidModelMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+)/i);
  if (androidModelMatch && androidModelMatch[1]) {
    model = androidModelMatch[1].trim();
  } else if (/Chrome/i.test(ua)) {
    model = `${navigator.platform || 'Desktop'} · Chrome`;
  } else if (/Firefox/i.test(ua)) {
    model = `${navigator.platform || 'Desktop'} · Firefox`;
  } else if (/Safari/i.test(ua)) {
    model = `${navigator.platform || 'Desktop'} · Safari`;
  }

  const cores = navigator.hardwareConcurrency;
  const cpu = cores ? `${cores} inti logis` : 'Tidak tersedia';

  const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const ram = devMem ? `${devMem} GB` : 'Tidak tersedia';

  let storage = 'Tidak tersedia';
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number' && typeof est.quota === 'number' && est.quota > 0) {
        const usedMb = (est.usage / (1024 * 1024)).toFixed(1);
        const quotaGb = (est.quota / (1024 * 1024 * 1024)).toFixed(1);
        storage = `${usedMb} MB / ${quotaGb} GB`;
      }
    }
  } catch {
    storage = 'Tidak tersedia';
  }

  let battery = 'Tidak tersedia';
  let batteryPercent: number | null = null;
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (nav.getBattery) {
      const b = await nav.getBattery();
      batteryPercent = Math.round(b.level * 100);
      battery = `${batteryPercent}%${b.charging ? ' (Mengisi)' : ''}`;
    }
  } catch {
    battery = 'Tidak tersedia';
  }

  return {
    model,
    os,
    cpu,
    ram,
    storage,
    battery,
    batteryPercent,
  };
}

export function getRealLocalStorageBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('saverly_')) {
        const val = localStorage.getItem(key) ?? '';
        total += (key.length + val.length) * 2;
      }
    }
  } catch {
    return 0;
  }
  return total;
}
