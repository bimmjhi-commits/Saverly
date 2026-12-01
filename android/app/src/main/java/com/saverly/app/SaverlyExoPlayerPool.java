package com.saverly.app;

import android.content.Context;
import android.net.Uri;
import android.os.Looper;

import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Singleton pool that reuses a single lightweight ExoPlayer instance across the app
 * and optionally pre-warms thumbnails + first 256KB bytes of at most 2 upcoming Status videos.
 */
public final class SaverlyExoPlayerPool {

    private static final int PRECACHE_MAX_VIDEOS = 2;
    private static final int PRECACHE_HEADER_BYTES = 256 * 1024;

    private static SaverlyExoPlayerPool instance;
    private ExoPlayer sharedPlayer;
    private final ExecutorService precacheExecutor = Executors.newSingleThreadExecutor();
    private final Set<String> warmedPaths = Collections.synchronizedSet(new HashSet<>());

    private SaverlyExoPlayerPool() {
    }

    public static synchronized SaverlyExoPlayerPool getInstance() {
        if (instance == null) {
            instance = new SaverlyExoPlayerPool();
        }
        return instance;
    }

    public synchronized ExoPlayer acquirePlayer(Context context) {
        if (sharedPlayer == null) {
            Context appCtx = context.getApplicationContext();
            DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(
                    2000,  // minBufferMs: lightweight RAM footprint
                    10000, // maxBufferMs
                    300,   // bufferForPlaybackMs: instant start
                    600    // bufferForPlaybackAfterRebufferMs
                )
                .setPrioritizeTimeOverSizeThresholds(true)
                .build();

            sharedPlayer = new ExoPlayer.Builder(appCtx)
                .setLoadControl(loadControl)
                .setLooper(Looper.getMainLooper())
                .build();
        } else {
            try {
                sharedPlayer.stop();
                sharedPlayer.clearMediaItems();
            } catch (Exception ignored) {
            }
        }
        return sharedPlayer;
    }

    public synchronized void parkPlayer() {
        if (sharedPlayer != null) {
            try {
                sharedPlayer.setPlayWhenReady(false);
                sharedPlayer.pause();
                sharedPlayer.stop();
                sharedPlayer.clearMediaItems();
            } catch (Exception ignored) {
            }
        }
    }

    public synchronized void releaseCompletely() {
        if (sharedPlayer != null) {
            try {
                sharedPlayer.release();
            } catch (Exception ignored) {
            }
            sharedPlayer = null;
        }
    }

    /**
     * Pre-warms thumbnail cache + OS read-ahead buffer (first 256KB) for up to 2 upcoming videos.
     */
    public void precacheNextTwoVideos(Context context, List<String> paths) {
        if (context == null || paths == null || paths.isEmpty()) return;
        final Context appCtx = context.getApplicationContext();
        final int limit = Math.min(PRECACHE_MAX_VIDEOS, paths.size());
        for (int i = 0; i < limit; i++) {
            final String path = paths.get(i);
            if (path == null || path.trim().isEmpty()) continue;
            final String cleanPath = path.trim();
            if (warmedPaths.contains(cleanPath)) continue;

            if (warmedPaths.size() > 64) {
                warmedPaths.clear();
            }
            warmedPaths.add(cleanPath);

            precacheExecutor.execute(() -> {
                try {
                    SaverlyMediaHelper.getOrGenerateVideoThumbnail(appCtx, cleanPath);
                    warmHeaderBytes(appCtx, cleanPath);
                } catch (Exception ignored) {
                }
            });
        }
    }

    private static void warmHeaderBytes(Context context, String cleanPath) {
        InputStream in = null;
        try {
            if (cleanPath.startsWith("content://")) {
                in = context.getContentResolver().openInputStream(Uri.parse(cleanPath));
            } else {
                String fsPath = cleanPath.startsWith("file://")
                    ? Uri.parse(cleanPath).getPath()
                    : cleanPath;
                if (fsPath == null || fsPath.isEmpty()) return;
                File file = new File(fsPath);
                if (!file.exists() || !file.canRead()) return;
                in = new FileInputStream(file);
            }
            if (in == null) return;
            byte[] buf = new byte[16 * 1024];
            int totalRead = 0;
            while (totalRead < PRECACHE_HEADER_BYTES) {
                int r = in.read(buf);
                if (r <= 0) break;
                totalRead += r;
            }
        } catch (Exception ignored) {
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
        }
    }
}
