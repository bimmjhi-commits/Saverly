import React, { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { getNativeVideoThumbnail, isNativeAndroid } from '../services/nativeBridge';

const VIDEO_THUMB_CACHE = new Map<string, string>();

function captureBrowserVideoFrame(
  dataUrl: string
): Promise<{ thumbUrl: string | null; durationSec?: number }> {
  if (typeof document === 'undefined' || !dataUrl) {
    return Promise.resolve({ thumbUrl: null });
  }
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';

    let settled = false;
    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };
    const finish = (thumbUrl: string | null, durationSec?: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({ thumbUrl, durationSec });
    };

    const timer = window.setTimeout(() => finish(null), 4000);

    video.onloadedmetadata = () => {
      const dur =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : undefined;
      try {
        const target = dur ? Math.min(1, Math.max(0.1, dur * 0.25)) : 0.2;
        video.currentTime = target;
      } catch {
        finish(null, dur);
      }
    };

    video.onseeked = () => {
      const dur =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : undefined;
      try {
        const w = video.videoWidth || 360;
        const h = video.videoHeight || 240;
        const maxEdge = 480;
        const scale = w > maxEdge || h > maxEdge ? maxEdge / Math.max(w, h) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null, dur);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg', 0.8);
        finish(jpeg, dur);
      } catch {
        finish(null, dur);
      }
    };

    video.onerror = () => finish(null);
    video.src = dataUrl;
  });
}

interface VideoThumbnailProps {
  item: LocalMediaItem;
  className?: string;
  onDurationDetected?: (durationSec: number) => void;
}

export const VideoThumbnail: React.FC<VideoThumbnailProps> = ({
  item,
  className = 'w-full h-full object-cover',
  onDurationDetected,
}) => {
  const cacheKey = item.filePath || item.dataUrl || item.id;
  const initialThumb =
    item.thumbnailUrl || VIDEO_THUMB_CACHE.get(cacheKey) || null;
  const [thumbSrc, setThumbSrc] = useState<string | null>(initialThumb);
  const [loading, setLoading] = useState<boolean>(!initialThumb);

  useEffect(() => {
    const known = item.thumbnailUrl || VIDEO_THUMB_CACHE.get(cacheKey) || null;
    if (known) {
      VIDEO_THUMB_CACHE.set(cacheKey, known);
      setThumbSrc(known);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const loadThumb = async () => {
      if (isNativeAndroid() && (item.filePath || item.dataUrl)) {
        const nativeThumb = await getNativeVideoThumbnail(
          item.filePath || item.dataUrl
        );
        if (cancelled) return;
        if (nativeThumb) {
          VIDEO_THUMB_CACHE.set(cacheKey, nativeThumb);
          setThumbSrc(nativeThumb);
          setLoading(false);
          return;
        }
      }

      const webRes = await captureBrowserVideoFrame(item.dataUrl);
      if (cancelled) return;
      if (webRes.durationSec && onDurationDetected && item.durationSec == null) {
        onDurationDetected(webRes.durationSec);
      }
      if (webRes.thumbUrl) {
        VIDEO_THUMB_CACHE.set(cacheKey, webRes.thumbUrl);
        setThumbSrc(webRes.thumbUrl);
      }
      setLoading(false);
    };

    void loadThumb();

    return () => {
      cancelled = true;
    };
  }, [cacheKey, item.thumbnailUrl, item.dataUrl, item.filePath, item.durationSec, onDurationDetected]);

  if (thumbSrc) {
    return (
      <img
        src={thumbSrc}
        alt={item.name}
        loading="lazy"
        className={className}
      />
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#232326] via-[#17171A] to-[#111113] flex items-center justify-center relative overflow-hidden">
      {loading && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-pulse" />
      )}
      <Film className="w-6 h-6 text-white/25" />
    </div>
  );
};

export default VideoThumbnail;
