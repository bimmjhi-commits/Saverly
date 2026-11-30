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
  avatarUrl?: string;
}

export interface ActivityLogEntity {
  id: number;
  dateKey: string; // yyyy-MM-dd
  actionType: 'pesan' | 'dihapus' | 'auto_response' | 'auto_status';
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
  durationSec?: number;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface AutoResponseRule {
  id: string;
  trigger: string;
  reply: string;
  active: boolean;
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
  autoResponseEnabled: boolean;
  autoResponseRules: AutoResponseRule[];
  lockMethod: LockMethod;
  biometricEnabled: boolean;
  biometricAutoPrompt: boolean;
  listenerEnabled: boolean;
  mediaPermGranted: boolean;
}
