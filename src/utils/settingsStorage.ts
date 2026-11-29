import { SaverlySettings, WhatsAppSource } from '../types';

export const SETTINGS_STORAGE_KEY = 'saverly_settings';

export const INDIVIDUAL_SETTING_KEYS = {
  SAVE_MSG: 'saverly_settings_save_msg',
  SAVE_MEDIA: 'saverly_settings_save_media',
  SAVE_PROFILE: 'saverly_settings_save_profile',
  SAVE_GROUP: 'saverly_settings_save_group',
  AUTO_DELETE_OLD: 'saverly_settings_auto_delete_old',
  MEDIA_FOLDER: 'saverly_settings_media_folder',
} as const;

export function createDefaultSettings(source: WhatsAppSource = 'WhatsApp'): SaverlySettings {
  return {
    source,
    isPremium: false,
    autoSaveEnabled: false,
    autoSaveTarget: 'all',
    autoSavePrefix: 'Kontak',
    saveMessages: true,
    saveMedia: true,
    saveProfilePhotos: true,
    saveGroupMessages: true,
    premiumFastReply: false,
    premiumNotifReminder: false,
    premiumAnti24hStatus: false,
    premiumDeletedNotif: false,
    autoDeleteOld: false,
    autoDeleteDays: 30,
    mediaFolderAccess: true,
    language: 'id',
    keywordNotifications: [],
    highlightedWords: [],
    autoReplies: [],
  };
}

function readBoolKey(key: string): boolean | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return undefined;
}

export function readStoredSettings(baseSource: WhatsAppSource): SaverlySettings {
  const defaults = createDefaultSettings(baseSource);
  let parsed: Partial<SaverlySettings> = {};
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        parsed = obj as Partial<SaverlySettings>;
      }
    }
  } catch {
    // Fallback to defaults
  }

  const kSaveMsg = readBoolKey(INDIVIDUAL_SETTING_KEYS.SAVE_MSG);
  const kSaveMedia = readBoolKey(INDIVIDUAL_SETTING_KEYS.SAVE_MEDIA);
  const kSaveProfile = readBoolKey(INDIVIDUAL_SETTING_KEYS.SAVE_PROFILE);
  const kSaveGroup = readBoolKey(INDIVIDUAL_SETTING_KEYS.SAVE_GROUP);
  const kAutoDel = readBoolKey(INDIVIDUAL_SETTING_KEYS.AUTO_DELETE_OLD);
  const kMediaFolder = readBoolKey(INDIVIDUAL_SETTING_KEYS.MEDIA_FOLDER);

  return {
    ...defaults,
    ...parsed,
    source: baseSource,
    saveMessages: kSaveMsg ?? parsed.saveMessages ?? defaults.saveMessages,
    saveMedia: kSaveMedia ?? parsed.saveMedia ?? defaults.saveMedia,
    saveProfilePhotos: kSaveProfile ?? parsed.saveProfilePhotos ?? defaults.saveProfilePhotos,
    saveGroupMessages: kSaveGroup ?? parsed.saveGroupMessages ?? defaults.saveGroupMessages,
    autoDeleteOld: kAutoDel ?? parsed.autoDeleteOld ?? defaults.autoDeleteOld,
    autoDeleteDays: parsed.autoDeleteDays === 90 ? 90 : 30,
    mediaFolderAccess: kMediaFolder ?? parsed.mediaFolderAccess ?? defaults.mediaFolderAccess,
    language: parsed.language === 'en' ? 'en' : 'id',
    keywordNotifications: Array.isArray(parsed.keywordNotifications)
      ? parsed.keywordNotifications
      : [],
    highlightedWords: Array.isArray(parsed.highlightedWords)
      ? parsed.highlightedWords
      : [],
    autoReplies: Array.isArray(parsed.autoReplies) ? parsed.autoReplies : [],
  };
}

export function persistSettings(settings: SaverlySettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    localStorage.setItem(INDIVIDUAL_SETTING_KEYS.SAVE_MSG, String(settings.saveMessages));
    localStorage.setItem(INDIVIDUAL_SETTING_KEYS.SAVE_MEDIA, String(settings.saveMedia));
    localStorage.setItem(
      INDIVIDUAL_SETTING_KEYS.SAVE_PROFILE,
      String(settings.saveProfilePhotos)
    );
    localStorage.setItem(
      INDIVIDUAL_SETTING_KEYS.SAVE_GROUP,
      String(settings.saveGroupMessages)
    );
    localStorage.setItem(
      INDIVIDUAL_SETTING_KEYS.AUTO_DELETE_OLD,
      String(settings.autoDeleteOld)
    );
    localStorage.setItem(
      INDIVIDUAL_SETTING_KEYS.MEDIA_FOLDER,
      String(settings.mediaFolderAccess)
    );
  } catch {
    // Ignore quota errors
  }
}

export function clearIndividualSettingKeys(): void {
  try {
    Object.values(INDIVIDUAL_SETTING_KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore errors
  }
}
