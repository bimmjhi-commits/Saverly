export type SourcePackage = 'all' | 'com.whatsapp' | 'com.whatsapp.w4b';

export type LockMethod = 'NONE' | 'PIN4' | 'PIN6' | 'PASSWORD';

export type MainTab = 'BERANDA' | 'STATUS' | 'PESAN' | 'MEDIA';

export type AutoSvMediaType = 'PHOTO' | 'VIDEO' | 'BOTH';
export type AutoSvFolderMode = 'DEFAULT' | 'CUSTOM';
export type AutoSvQuality = 'ORIGINAL' | 'COMPRESSED';

export type AutoResponseTarget = 'ALL' | 'CONTACTS_ONLY' | 'SPECIFIC_NUMBERS';
export type AutoResponseCooldownMinutes = 10 | 30 | 60;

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

export interface AutoSavedStatusRecord {
  id: string;
  sourceId: string;
  fileName: string;
  creatorName: string;
  isVideo: boolean;
  mimeType: string;
  savedPath: string;
  dataUrl: string;
  quality: AutoSvQuality;
  sizeBytes: number;
  savedAtMs: number;
}

export interface AutoResponseRule {
  id: string;
  trigger: string;
  reply: string;
  active: boolean;
}

export interface AutoResponseHistoryItem {
  id: string;
  recipient: string;
  incomingText: string;
  replyText: string;
  matchedKeyword?: string;
  packageName: 'com.whatsapp' | 'com.whatsapp.w4b';
  timestamp: number;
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

  autoResponseEnabled: boolean;
  autoResponseDefaultReply: string;
  autoResponseTarget: AutoResponseTarget;
  autoResponseSpecificNumbers: string[];
  autoResponseScheduleEnabled: boolean;
  autoResponseStartTime: string;
  autoResponseEndTime: string;
  autoResponseDays: number[]; // 1 (Sen) .. 7 (Min)
  autoResponseCooldownMinutes: AutoResponseCooldownMinutes;
  autoResponseRules: AutoResponseRule[];

  lockMethod: LockMethod;
  biometricEnabled: boolean;
  biometricAutoPrompt: boolean;
  listenerEnabled: boolean;
  mediaPermGranted: boolean;
}
