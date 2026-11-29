export type SourcePackage = 'all' | 'com.whatsapp' | 'com.whatsapp.w4b';

export type LockMethod = 'NONE' | 'PIN4' | 'PIN6' | 'PASSWORD';

export type MainTab = 'BERANDA' | 'STATUS' | 'PESAN' | 'MEDIA';

export interface SavedMessageEntity {
  id: number;
  sender: string;
  conversationTitle: string;
  text: string;
  packageName: 'com.whatsapp' | 'com.whatsapp.w4b';
  isGroup: boolean;
  isDeleted: boolean;
  isPinned: boolean;
  timestamp: number;
  notificationKey: string;
}

export interface ActivityLogEntity {
  id: number;
  dateKey: string; // yyyy-MM-dd
  actionType: 'pesan' | 'dihapus';
  detail: string;
  timestamp: number;
}

export interface LocalMediaItem {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  isVideo: boolean;
  isStatus: boolean;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface SaverlySettingsState {
  sourcePackage: SourcePackage;
  saveMessages: boolean;
  saveGroupMessages: boolean;
  foregroundServiceEnabled: boolean;
  autoDeleteOld: boolean;
  autoDeleteDays: 30 | 90;
  mediaFolderAccess: boolean;
  highlightedWords: string[];
  keywordNotifications: string[];
  lockMethod: LockMethod;
  biometricEnabled: boolean;
  biometricAutoPrompt: boolean;
  listenerEnabled: boolean;
  mediaPermGranted: boolean;
}
