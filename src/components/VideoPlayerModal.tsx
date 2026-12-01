import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Maximize,
  Minimize,
  Pause,
  Play,
  Share2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LocalMediaItem } from '../types/saverly';
import { saveMediaItemResult, shareMediaItem } from '../utils/mediaStore';

interface VideoPlayerModalProps {
  item: LocalMediaItem;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSecs = Math.floor(seconds);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  item,
  onClose,
  onShowToast,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(item.durationSec ?? 0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    setIsSaved(false);
    setIsSaving(false);
    setVideoError(null);
    setFrameReady(false);
  }, [item.id, item.dataUrl]);

  // Auto-play real video file when opened
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    video.currentTime = 0;
    video.muted = false;
    setIsMuted(false);
    setCurrentTime(0);
    setDuration(item.durationSec ?? 0);

    const startPlayback = async () => {
      try {
        await video.play();
        if (!cancelled) {
          setIsPlaying(true);
        }
      } catch {
        // Fallback if browser policy blocks unmuted autoplay
        if (cancelled) return;
        try {
          video.muted = true;
          setIsMuted(true);
          await video.play();
          if (!cancelled) {
            setIsPlaying(true);
          }
        } catch {
          if (!cancelled) {
            setIsPlaying(false);
          }
        }
      }
    };

    void startPlayback();

    return () => {
      cancelled = true;
      video.pause();
    };
  }, [item.id, item.dataUrl, item.durationSec]);

  // Track native fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const togglePlayPause = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused || video.ended) {
      try {
        await video.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
  }, []);

  const toggleFullscreen = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    const stage = stageRef.current;
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (!stage) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (videoRef.current && Number.isFinite(nextTime)) {
      videoRef.current.currentTime = nextTime;
    }
  };

  const handleClose = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    videoRef.current?.pause();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4">
      {/* Top Bar: Filename + Close X */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-mono text-[#888888] truncate">
          {item.name}
        </p>
        <button
          type="button"
          onClick={() => void handleClose()}
          aria-label="Tutup"
          title="Tutup"
          className="w-11 h-11 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#181818] cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Video Player Stage (supports native fullscreen with custom controls intact) */}
      <div
        ref={stageRef}
        onClick={() => void togglePlayPause()}
        className="relative flex-1 my-3 rounded-2xl bg-[#050505] border border-[#1E1E1E] overflow-hidden flex items-center justify-center cursor-pointer select-none"
      >
        {!frameReady && item.thumbnailUrl && (
          <img
            src={item.thumbnailUrl}
            alt={item.name}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          />
        )}
        <video
          ref={videoRef}
          src={item.dataUrl}
          poster={item.thumbnailUrl}
          playsInline
          autoPlay
          preload="metadata"
          onLoadedData={() => setFrameReady(true)}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDuration(dur);
            }
          }}
          onTimeUpdate={(e) => {
            if (!isSeeking) {
              setCurrentTime(e.currentTarget.currentTime);
            }
          }}
          onPlay={() => {
            setVideoError(null);
            setFrameReady(true);
            setIsPlaying(true);
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false);
            const msg = 'Gagal memutar video. File belum lengkap atau tidak didukung.';
            setVideoError(msg);
            onShowToast(msg);
          }}
          className="w-full h-full max-h-full object-contain"
        />

        {videoError && (
          <div className="absolute inset-x-4 top-4 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 px-3.5 py-2.5 text-center">
            <p className="text-xs font-semibold text-[#FCA5A5]">{videoError}</p>
          </div>
        )}

        {/* Large Center Play Button when Paused */}
        {!isPlaying && !videoError && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void togglePlayPause();
            }}
            aria-label="Putar video"
            className="absolute inset-0 m-auto w-20 h-20 rounded-full bg-black/75 border border-white/25 flex items-center justify-center text-white shadow-2xl hover:bg-black/90 transition-transform active:scale-95 cursor-pointer"
          >
            <Play className="w-9 h-9 fill-white ml-1" />
          </button>
        )}

        {/* Bottom Custom ExoPlayer-style Controls Overlay */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pt-8 pb-3 space-y-2.5"
        >
          {/* Seekbar Slider */}
          <input
            type="range"
            aria-label="Posisi durasi video"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.05}
            value={duration > 0 ? Math.min(currentTime, duration) : 0}
            onMouseDown={() => setIsSeeking(true)}
            onTouchStart={() => setIsSeeking(true)}
            onMouseUp={() => setIsSeeking(false)}
            onTouchEnd={() => setIsSeeking(false)}
            onChange={handleSeekChange}
            className="w-full h-1.5 rounded-full bg-[#333333] accent-white cursor-pointer"
          />

          {/* Controls Row: Play/Pause, 00:00 / 00:15, Mute, Fullscreen */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
                className="w-9 h-9 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#1E1E1E] cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-white" />
                ) : (
                  <Play className="w-4 h-4 fill-white ml-0.5" />
                )}
              </button>

              <span className="text-xs font-mono text-white tabular-nums whitespace-nowrap">
                {formatPlayerTime(currentTime)} / {formatPlayerTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Aktifkan suara' : 'Bisukan suara'}
                title={isMuted ? 'Aktifkan suara' : 'Bisukan suara'}
                className="w-9 h-9 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#1E1E1E] cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-[#888888]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-white" />
                )}
              </button>

              <button
                type="button"
                onClick={(e) => void toggleFullscreen(e)}
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                className="w-9 h-9 rounded-full bg-[#121212] border border-[#262626] flex items-center justify-center text-white hover:bg-[#1E1E1E] cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Save & Share Buttons */}
      <div className="w-full max-w-lg mx-auto">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={async () => {
              if (isSaving) return;
              setIsSaving(true);
              try {
                const res = await saveMediaItemResult(item, 'SAVERLY/Video');
                if (res.ok) {
                  setIsSaved(true);
                  onShowToast('Berhasil disimpan');
                } else {
                  onShowToast(res.message);
                }
              } finally {
                setIsSaving(false);
              }
            }}
            className={`h-[46px] rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              isSaved
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-black hover:bg-neutral-200'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>
              {isSaving ? 'MENYIMPAN...' : isSaved ? 'TERSIMPAN ✓' : 'SIMPAN'}
            </span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await shareMediaItem(item);
              onShowToast(res.message);
            }}
            className="h-[46px] rounded-xl bg-transparent border border-[#262626] text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#181818] cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span>BAGIKAN</span>
          </button>
        </div>
      </div>
    </div>
  );
};
