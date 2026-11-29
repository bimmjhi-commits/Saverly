import { MediaCategoryData, MediaCategoryKey, MediaFileItem, StatusItem } from '../types';

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.heic'];
const VIDEO_EXTS = ['.mp4', '.mov', '.3gp', '.mkv', '.webm'];
const AUDIO_EXTS = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.flac'];
const VOICE_EXTS = ['.opus'];
const DOC_EXTS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.zip', '.rar', '.apk'];

function getExt(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

function formatDate(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

function computeHoursLeft(lastModified: number): number | null {
  const expiresAt = lastModified + 24 * 60 * 60 * 1000;
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) return null;
  return Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
}

export function createEmptyMediaMap(): Record<MediaCategoryKey, MediaCategoryData> {
  return {
    foto: { key: 'foto', label: 'Foto', items: [] },
    video: { key: 'video', label: 'Video', items: [] },
    stiker: { key: 'stiker', label: 'Stiker', items: [] },
    gif: { key: 'gif', label: 'GIF', items: [] },
    audio: { key: 'audio', label: 'Audio', items: [] },
    'voice-note': { key: 'voice-note', label: 'Voice Note', items: [] },
    dokumen: { key: 'dokumen', label: 'Dokumen', items: [] },
    'foto-profil': { key: 'foto-profil', label: 'Foto Profil', items: [] },
  };
}

interface ScannedEntry {
  file: File;
  relativePath: string;
}

export interface ScanCaptureOptions {
  captureMedia?: boolean;
  captureProfile?: boolean;
}

async function walkDirectory(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
  depth = 0,
  out: ScannedEntry[] = []
): Promise<ScannedEntry[]> {
  if (depth > 4) return out;
  const entries = (
    dirHandle as unknown as {
      entries: () => AsyncIterable<[string, FileSystemHandle]>;
    }
  ).entries();

  for await (const [name, handle] of entries) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'file') {
      try {
        const file = await (handle as FileSystemFileHandle).getFile();
        out.push({ file, relativePath: rel });
      } catch {
        // Skip unreadable file
      }
    } else if (handle.kind === 'directory') {
      await walkDirectory(handle as FileSystemDirectoryHandle, rel, depth + 1, out);
    }
  }
  return out;
}

function classifyEntries(
  entries: ScannedEntry[],
  savedKeys: Set<string>,
  rootFolderName: string,
  options: ScanCaptureOptions = {}
): { statuses: StatusItem[]; media: Record<MediaCategoryKey, MediaCategoryData> } {
  const captureMedia = options.captureMedia ?? true;
  const captureProfile = options.captureProfile ?? true;

  const statuses: StatusItem[] = [];
  const media = createEmptyMediaMap();

  const rootIsStatuses =
    rootFolderName.toLowerCase().includes('status') ||
    rootFolderName.toLowerCase() === '.statuses';

  for (const { file, relativePath } of entries) {
    if (file.name === '.nomedia' || file.name.startsWith('._')) continue;

    const lowerPath = relativePath.toLowerCase();
    const ext = getExt(file.name);
    const isImg = IMAGE_EXTS.includes(ext) || file.type.startsWith('image/');
    const isVid = VIDEO_EXTS.includes(ext) || file.type.startsWith('video/');

    const inStatusFolder =
      rootIsStatuses ||
      lowerPath.includes('.statuses/') ||
      lowerPath.includes('/statuses/') ||
      lowerPath.startsWith('statuses/');

    if (inStatusFolder && (isImg || isVid)) {
      if (!captureMedia) continue;
      const key = `${file.name}_${file.size}_${file.lastModified}`;
      statuses.push({
        id: `st_${key}`,
        name: file.name,
        type: isVid ? 'video' : 'photo',
        lastModified: file.lastModified,
        hoursLeft: computeHoursLeft(file.lastModified),
        saved: savedKeys.has(key),
        sizeBytes: file.size,
        objectUrl: URL.createObjectURL(file),
        file,
      });
      continue;
    }

    const isProfilePath = lowerPath.includes('profile');
    if (isProfilePath) {
      if (!captureProfile) continue;
      media['foto-profil'].items.push({
        id: `med_${relativePath}_${file.size}_${file.lastModified}`,
        name: file.name,
        sizeBytes: file.size,
        lastModified: file.lastModified,
        date: formatDate(file.lastModified),
        objectUrl: isImg || isVid ? URL.createObjectURL(file) : undefined,
        file,
      });
      continue;
    }

    if (!captureMedia) continue;

    const isAudioFile =
      lowerPath.includes('voice') ||
      lowerPath.includes('audio') ||
      VOICE_EXTS.includes(ext) ||
      AUDIO_EXTS.includes(ext) ||
      file.type.startsWith('audio/') ||
      file.name.startsWith('PTT-');
    const isDocFile = lowerPath.includes('document') || DOC_EXTS.includes(ext);

    const item: MediaFileItem = {
      id: `med_${relativePath}_${file.size}_${file.lastModified}`,
      name: file.name,
      sizeBytes: file.size,
      lastModified: file.lastModified,
      date: formatDate(file.lastModified),
      objectUrl:
        isImg || isVid || isAudioFile || isDocFile
          ? URL.createObjectURL(file)
          : undefined,
      file,
    };

    if (lowerPath.includes('sticker') || ext === '.webp') {
      media.stiker.items.push(item);
    } else if (lowerPath.includes('gif') || ext === '.gif') {
      media.gif.items.push(item);
    } else if (lowerPath.includes('voice') || VOICE_EXTS.includes(ext) || file.name.startsWith('PTT-')) {
      media['voice-note'].items.push(item);
    } else if (lowerPath.includes('audio') || AUDIO_EXTS.includes(ext) || file.type.startsWith('audio/')) {
      media.audio.items.push(item);
    } else if (lowerPath.includes('document') || DOC_EXTS.includes(ext)) {
      media.dokumen.items.push(item);
    } else if (isVid) {
      media.video.items.push(item);
    } else if (isImg) {
      media.foto.items.push(item);
    }
  }

  if (captureMedia && statuses.length === 0 && !rootIsStatuses) {
    for (const { file } of entries) {
      if (file.name === '.nomedia' || file.name.startsWith('._')) continue;
      const ext = getExt(file.name);
      const isImg = IMAGE_EXTS.includes(ext) || file.type.startsWith('image/');
      const isVid = VIDEO_EXTS.includes(ext) || file.type.startsWith('video/');
      if (isImg || isVid) {
        const key = `${file.name}_${file.size}_${file.lastModified}`;
        statuses.push({
          id: `st_${key}`,
          name: file.name,
          type: isVid ? 'video' : 'photo',
          lastModified: file.lastModified,
          hoursLeft: computeHoursLeft(file.lastModified),
          saved: savedKeys.has(key),
          sizeBytes: file.size,
          objectUrl: URL.createObjectURL(file),
          file,
        });
      }
    }
  }

  statuses.sort((a, b) => b.lastModified - a.lastModified);
  (Object.keys(media) as MediaCategoryKey[]).forEach((k) => {
    media[k].items.sort((a, b) => b.lastModified - a.lastModified);
  });

  return { statuses, media };
}

export async function scanDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  savedKeys: Set<string>,
  options?: ScanCaptureOptions
): Promise<{ statuses: StatusItem[]; media: Record<MediaCategoryKey, MediaCategoryData> }> {
  const entries = await walkDirectory(dirHandle);
  return classifyEntries(entries, savedKeys, dirHandle.name, options);
}

export function scanFileList(
  fileList: FileList,
  savedKeys: Set<string>,
  options?: ScanCaptureOptions
): {
  folderName: string;
  statuses: StatusItem[];
  media: Record<MediaCategoryKey, MediaCategoryData>;
} {
  const entries: ScannedEntry[] = [];
  let folderName = 'Folder Terpilih';
  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (i === 0 && rel.includes('/')) {
      folderName = rel.split('/')[0];
    }
    entries.push({ file, relativePath: rel });
  }
  const { statuses, media } = classifyEntries(entries, savedKeys, folderName, options);
  return { folderName, statuses, media };
}

export function triggerFileDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function revokeMediaAndStatusUrls(
  statuses: StatusItem[],
  media: Record<MediaCategoryKey, MediaCategoryData>
): void {
  for (const status of statuses) {
    if (status.objectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(status.objectUrl);
    }
  }
  for (const category of Object.values(media)) {
    for (const item of category.items) {
      if (item.objectUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(item.objectUrl);
      }
    }
  }
}
