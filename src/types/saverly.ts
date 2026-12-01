export type SourcePackage = 'all' | 'com.whatsapp' | 'com.whatsapp.w4b';

export type LockMethod = 'NONE' | 'PIN' | 'PIN4' | 'PIN6' | 'PASSWORD';
export type LockPrimaryMethod = 'PIN' | 'BIOMETRIC';
export type LockTimeoutMode = 'IMMEDIATE' | 'ONE_MINUTE';

export type MainTab = 'BERANDA' | 'STATUS' | 'PESAN' | 'MEDIA';

export type AutoSvMediaType = 'PHOTO' | 'VIDEO' | 'BOTH';
export type AutoSvFolderMode = 'DEFAULT' | 'CUSTOM';
export type AutoSvQuality = 'ORIGINAL' | 'COMPRESSED';
export type AutoSvTargetMode = 'ALL' | 'EXCEPT_HIDDEN';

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
  avatarUrl?: string;
  mediaUrl?: string;
  mediaPath?: string;
  mediaType?: 'PHOTO' | 'VIDEO' | 'STICKER';
}

export interface ActivityLogEntity {
  id: number;
  dateKey: string; // yyyy-MM-dd
  actionType: 'pesan' | 'dihapus' | 'auto_status';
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
  category?: 'PHOTO' | 'VIDEO' | 'STICKER' | 'GIF' | 'AUDIO' | 'VOICE' | 'DOC' | 'PROFILE';
  filePath?: string;
  thumbnailUrl?: string;
  durationSec?: number;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface AutoSavedStatusRecord {
  id: string;
  sourceId: string;
  fileName: string;
  creatorName: string;
  isVideo: boolean;
  mimeType: string;
  savedPath: string;
  dataUrl: string;
  thumbnailUrl?: string;
  contentHash?: string;
  quality: AutoSvQuality;
  sizeBytes: number;
  savedAtMs: number;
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
  keywordVibrationEnabled: boolean;
  stickerSavingEnabled: boolean;

  autoStatusViewEnabled: boolean;
  autoSvMediaType: AutoSvMediaType;
  autoSvFolderMode: AutoSvFolderMode;
  autoSvCustomFolderLabel: string;
  autoSvQuality: AutoSvQuality;
  autoSvTargetMode: AutoSvTargetMode;
  autoSvExcludedNames: string[];
  autoSvOnlyWhenWhatsAppActive: boolean;

  lockMethod: LockMethod;
  lockPrimaryMethod: LockPrimaryMethod;
  lockTimeout: LockTimeoutMode;
  lockPinLength: 4 | 5 | 6;
  biometricEnabled: boolean;
  biometricAutoPrompt: boolean;
  listenerEnabled: boolean;
  mediaPermGranted: boolean;
}
