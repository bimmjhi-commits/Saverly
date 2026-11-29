export type TabKey = 'beranda' | 'status' | 'pesan' | 'media';

export type WhatsAppSource = 'WhatsApp' | 'WA Business';

export type WhatsAppPackage = 'com.whatsapp' | 'com.whatsapp.w4b';

export type AppLockType = 'pattern' | 'pin4' | 'pin5' | 'pin6' | 'password';

export type ModalType =
  | null
  | 'sorot-kata'
  | 'buat-sticker'
  | 'pengaturan'
  | 'otomatis-balas'
  | 'persiapan'
  | 'premium'
  | 'confirm-clear';

export type HighlightColorKey = 'orange' | 'red' | 'yellow' | 'white';

export interface HighlightWordRule {
  word: string;
  color: HighlightColorKey;
}

export interface MessageItem {
  id: string;
  text: string;
  time: string;
  timestamp: number;
  fromMe?: boolean;
  deleted?: boolean;
  pinned?: boolean;
  isMediaLabel?: boolean;
}

export interface ChatThread {
  id: string;
  name: string;
  initials: string;
  dateLabel: string;
  updatedAt: number;
  source: WhatsAppSource;
  pinned?: boolean;
  isGroup?: boolean;
  messages: MessageItem[];
}

export interface DeletedMessageRecord {
  id: string;
  chatId: string;
  sender: string;
  text: string;
  deletedAt: number;
  source?: WhatsAppSource;
}

export interface SaverlyLogEntry {
  date: string; // YYYY-MM-DD
  type?: 'status' | 'pesan' | 'dihapus';
  action?: 'status' | 'pesan' | 'hapus' | 'media' | 'sticker';
  detail: string;
  timestamp: number;
}

export interface StatusItem {
  id: string;
  name: string;
  type: 'photo' | 'video';
  lastModified: number;
  hoursLeft: number | null;
  saved: boolean;
  sizeBytes: number;
  objectUrl: string;
  file?: File;
}

export type MediaCategoryKey =
  | 'foto'
  | 'video'
  | 'stiker'
  | 'gif'
  | 'audio'
  | 'voice-note'
  | 'dokumen'
  | 'foto-profil';

export interface MediaFileItem {
  id: string;
  name: string;
  sizeBytes: number;
  lastModified: number;
  date: string;
  objectUrl?: string;
  stickerDataUrl?: string;
  stickerText?: string;
  file?: File;
}

export type StickerShape = 'square' | 'circle';
export type StickerTextPosition = 'top' | 'bottom';
export type StickerTextColor = 'white' | 'black' | 'yellow';

export interface StickerPackRecord {
  id: string;
  nama: string;
  pembuat: string;
  cover: string; // WebP base64 data URL
  stickers: string[]; // Array of 512x512 WebP base64 data URLs
  created_at: number;
}

export interface MediaCategoryData {
  key: MediaCategoryKey;
  label: string;
  items: MediaFileItem[];
}

export type PermissionStatusKind = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface PrepItem {
  id: string;
  title: string;
  statusText: string;
  actionLabel: 'UBAH' | 'ATUR';
  active: boolean;
  statusKind: PermissionStatusKind;
  detail: string;
}

export interface AutoReplyRule {
  id: string;
  trigger: string;
  reply: string;
  enabled: boolean;
}

export interface DeviceInfoData {
  model: string;
  os: string;
  cpu: string;
  ram: string;
  storage: string;
  battery: string;
  batteryPercent: number | null;
}

export interface SaverlySettings {
  source: WhatsAppSource;
  isPremium: boolean;
  autoSaveEnabled: boolean;
  autoSaveTarget: 'all' | 'regular' | 'business';
  autoSavePrefix: string;
  saveMessages: boolean;
  saveMedia: boolean;
  saveProfilePhotos: boolean;
  saveGroupMessages: boolean;
  premiumFastReply: boolean;
  premiumNotifReminder: boolean;
  premiumAnti24hStatus: boolean;
  premiumDeletedNotif: boolean;
  autoDeleteOld: boolean;
  autoDeleteDays: 30 | 90;
  mediaFolderAccess: boolean;
  language: 'id' | 'en';
  keywordNotifications: string[];
  highlightedWords: (string | HighlightWordRule)[];
  autoReplies: AutoReplyRule[];
}
