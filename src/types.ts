export type TabKey = 'beranda' | 'status' | 'pesan' | 'media' | 'developer';

export type WhatsAppSource = 'WhatsApp' | 'WA Business';

export type ModalType =
  | null
  | 'sorot-kata'
  | 'buat-sticker'
  | 'donate'
  | 'panduan'
  | 'pengaturan'
  | 'otomatis-balas'
  | 'persiapan'
  | 'premium';

export interface MessageItem {
  id: string;
  text: string;
  time: string;
  fromMe?: boolean;
  deleted?: boolean;
  isMediaLabel?: boolean;
}

export interface ChatThread {
  id: string;
  name: string;
  initials: string;
  avatarType: 'person' | 'brand' | 'ai' | 'photo';
  avatarImage?: string;
  dateLabel: string;
  source: WhatsAppSource;
  messages: MessageItem[];
}

export interface StatusItem {
  id: string;
  type: 'photo' | 'video';
  author: string;
  hoursLeft: number;
  saved: boolean;
  sizeMb: number;
  imageUrl?: string;
  caption: string;
  cardTitle?: string;
  cardLines?: string[];
  source: WhatsAppSource;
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
  sizeKb: number;
  date: string;
  previewImage?: string;
  stickerText?: string;
}

export interface MediaCategoryData {
  key: MediaCategoryKey;
  label: string;
  baseCount: number;
  items: MediaFileItem[];
}

export interface PrepItem {
  id: string;
  title: string;
  statusActiveText: string;
  statusInactiveText: string;
  actionLabel: 'UBAH' | 'ATUR';
  active: boolean;
  detail: string;
}

export interface ActivityPoint {
  dayShort: string;
  dayNum: string;
  pesan: number;
  dihapus: number;
  media: number;
  status: number;
}

export interface AutoReplyRule {
  id: string;
  trigger: string;
  reply: string;
  enabled: boolean;
}

export interface SaverlyState {
  source: WhatsAppSource;
  isPremium: boolean;
  autoSaveEnabled: boolean;
  batteryPercent: number;
  chats: ChatThread[];
  statuses: StatusItem[];
  media: Record<MediaCategoryKey, MediaCategoryData>;
  prepItems: PrepItem[];
  highlightedWords: string[];
  autoReplies: AutoReplyRule[];
  activity: ActivityPoint[];
  whatsappFolder: string;
}
