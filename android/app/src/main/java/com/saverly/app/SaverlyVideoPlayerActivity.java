package com.saverly.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.VideoSize;
import androidx.media3.exoplayer.ExoPlayer;

import java.io.File;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class SaverlyVideoPlayerActivity extends AppCompatActivity {

    public static final String EXTRA_VIDEO_PATH = "videoPath";
    public static final String EXTRA_VIDEO_NAME = "videoName";
    public static final String EXTRA_THUMB_PATH = "thumbPath";

    private FrameLayout stageLayout;
    private TextureView textureView;
    private ImageView thumbPosterView;
    private ProgressBar loadingSpinner;
    private LinearLayout topBar;
    private LinearLayout bottomControls;
    private SeekBar seekBar;
    private TextView timeText;
    private Button playPauseBtn;
    private Button muteBtn;
    private Button saveBtn;
    private Button centerPlayBtn;

    private String videoPath = "";
    private String videoName = "Video WhatsApp";
    private String thumbPath = "";
    private ExoPlayer player;
    private Player.Listener playerListener;
    private boolean isMuted = false;
    private boolean isSeeking = false;
    private boolean controlsVisible = true;
    private boolean isSaved = false;
    private long totalDurationMs = 0L;
    private int videoWidth = 0;
    private int videoHeight = 0;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    private final Runnable progressUpdater = new Runnable() {
        @Override
        public void run() {
            if (player != null && !isSeeking) {
                try {
                    long pos = Math.max(0L, player.getCurrentPosition());
                    long rawDur = player.getDuration();
                    if (rawDur > 0 && rawDur != androidx.media3.common.C.TIME_UNSET) {
                        totalDurationMs = rawDur;
                    }
                    if (totalDurationMs > 0) {
                        seekBar.setMax((int) totalDurationMs);
                        seekBar.setProgress((int) Math.min(pos, totalDurationMs));
                        timeText.setText(formatMs(pos) + " / " + formatMs(totalDurationMs));
                    }
                } catch (Exception ignored) {
                }
            }
            handler.postDelayed(this, 250);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        );
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        Intent intent = getIntent();
        if (intent != null) {
            String p = intent.getStringExtra(EXTRA_VIDEO_PATH);
            String n = intent.getStringExtra(EXTRA_VIDEO_NAME);
            String t = intent.getStringExtra(EXTRA_THUMB_PATH);
            if (p != null) videoPath = p.trim();
            if (n != null && !n.trim().isEmpty()) videoName = n.trim();
            if (t != null) thumbPath = t.trim();
        }

        if (videoPath.isEmpty()) {
            Toast.makeText(this, "File video tidak ditemukan.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        buildUi();
        loadPosterThumbnailAtZeroMs();
        startVideo();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private GradientDrawable pillBg(int fillColor, int strokeColor, int radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(fillColor);
        gd.setCornerRadius(dp(radiusDp));
        if (strokeColor != Color.TRANSPARENT) {
            gd.setStroke(dp(1), strokeColor);
        }
        return gd;
    }

    private void buildUi() {
        stageLayout = new FrameLayout(this);
        stageLayout.setBackgroundColor(Color.BLACK);
        stageLayout.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Hardware-accelerated TextureView for ExoPlayer
        FrameLayout.LayoutParams videoLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
            Gravity.CENTER
        );
        textureView = new TextureView(this);
        textureView.setLayoutParams(videoLp);
        stageLayout.addView(textureView);

        // 0ms Cached Thumbnail Poster shown instantly until first frame renders
        thumbPosterView = new ImageView(this);
        thumbPosterView.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
            Gravity.CENTER
        ));
        thumbPosterView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        thumbPosterView.setBackgroundColor(Color.BLACK);
        stageLayout.addView(thumbPosterView);

        // Lightweight spinner over poster during brief async prepare
        loadingSpinner = new ProgressBar(this);
        FrameLayout.LayoutParams spinLp = new FrameLayout.LayoutParams(dp(42), dp(42), Gravity.CENTER);
        loadingSpinner.setLayoutParams(spinLp);
        stageLayout.addView(loadingSpinner);

        // Center Play overlay when paused
        centerPlayBtn = new Button(this);
        centerPlayBtn.setText("▶");
        centerPlayBtn.setTextColor(Color.WHITE);
        centerPlayBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        centerPlayBtn.setBackground(pillBg(Color.argb(215, 0, 0, 0), Color.argb(90, 255, 255, 255), 40));
        centerPlayBtn.setVisibility(View.GONE);
        FrameLayout.LayoutParams centerLp = new FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER);
        centerPlayBtn.setLayoutParams(centerLp);
        centerPlayBtn.setOnClickListener(v -> togglePlayPause());
        stageLayout.addView(centerPlayBtn);

        stageLayout.setOnClickListener(v -> toggleControlsVisibility());
        stageLayout.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            if ((right - left) != (oldRight - oldLeft) || (bottom - top) != (oldBottom - oldTop)) {
                updateTextureAspectRatio();
            }
        });

        // Top Bar (Back + Title)
        topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(Color.argb(215, 10, 10, 10));
        topBar.setPadding(dp(14), dp(14), dp(14), dp(14));
        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.TOP
        );
        topBar.setLayoutParams(topLp);

        Button closeBtn = new Button(this);
        closeBtn.setText("←");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        closeBtn.setBackground(pillBg(Color.parseColor("#141414"), Color.parseColor("#2B2B2B"), 22));
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(dp(42), dp(42));
        closeBtn.setLayoutParams(closeLp);
        closeBtn.setOnClickListener(v -> finish());
        topBar.addView(closeBtn);

        TextView titleView = new TextView(this);
        titleView.setText(videoName);
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        titleView.setTypeface(null, Typeface.BOLD);
        titleView.setSingleLine(true);
        titleView.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        );
        titleLp.setMarginStart(dp(12));
        titleView.setLayoutParams(titleLp);
        topBar.addView(titleView);

        stageLayout.addView(topBar);

        // Bottom Controls Overlay
        bottomControls = new LinearLayout(this);
        bottomControls.setOrientation(LinearLayout.VERTICAL);
        bottomControls.setBackgroundColor(Color.argb(225, 10, 10, 10));
        bottomControls.setPadding(dp(16), dp(12), dp(16), dp(18));
        FrameLayout.LayoutParams bottomLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM
        );
        bottomControls.setLayoutParams(bottomLp);
        bottomControls.setOnClickListener(v -> { /* keep clicks inside controls */ });

        seekBar = new SeekBar(this);
        seekBar.setLayoutParams(new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar bar, int progress, boolean fromUser) {
                if (fromUser && totalDurationMs > 0) {
                    timeText.setText(formatMs(progress) + " / " + formatMs(totalDurationMs));
                }
            }

            @Override
            public void onStartTrackingTouch(SeekBar bar) {
                isSeeking = true;
            }

            @Override
            public void onStopTrackingTouch(SeekBar bar) {
                isSeeking = false;
                if (player != null) {
                    player.seekTo(bar.getProgress());
                }
            }
        });
        bottomControls.addView(seekBar);

        LinearLayout playRow = new LinearLayout(this);
        playRow.setOrientation(LinearLayout.HORIZONTAL);
        playRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams playRowLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        playRowLp.topMargin = dp(8);
        playRow.setLayoutParams(playRowLp);

        playPauseBtn = new Button(this);
        playPauseBtn.setText("❚❚");
        playPauseBtn.setTextColor(Color.WHITE);
        playPauseBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        playPauseBtn.setBackground(pillBg(Color.parseColor("#141414"), Color.parseColor("#2B2B2B"), 20));
        playPauseBtn.setLayoutParams(new LinearLayout.LayoutParams(dp(44), dp(38)));
        playPauseBtn.setOnClickListener(v -> togglePlayPause());
        playRow.addView(playPauseBtn);

        timeText = new TextView(this);
        timeText.setText("00:00 / 00:00");
        timeText.setTextColor(Color.WHITE);
        timeText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        timeText.setTypeface(Typeface.MONOSPACE);
        LinearLayout.LayoutParams timeLp = new LinearLayout.LayoutParams(
            0,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            1f
        );
        timeLp.setMarginStart(dp(12));
        timeText.setLayoutParams(timeLp);
        playRow.addView(timeText);

        muteBtn = new Button(this);
        muteBtn.setText("🔊");
        muteBtn.setTextColor(Color.WHITE);
        muteBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        muteBtn.setBackground(pillBg(Color.parseColor("#141414"), Color.parseColor("#2B2B2B"), 20));
        muteBtn.setLayoutParams(new LinearLayout.LayoutParams(dp(44), dp(38)));
        muteBtn.setOnClickListener(v -> toggleMute());
        playRow.addView(muteBtn);

        bottomControls.addView(playRow);

        LinearLayout actionRow = new LinearLayout(this);
        actionRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actionRowLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        actionRowLp.topMargin = dp(12);
        actionRow.setLayoutParams(actionRowLp);

        saveBtn = new Button(this);
        saveBtn.setText("SIMPAN VIDEO");
        saveBtn.setTextColor(Color.BLACK);
        saveBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        saveBtn.setTypeface(null, Typeface.BOLD);
        saveBtn.setBackground(pillBg(Color.WHITE, Color.WHITE, 12));
        LinearLayout.LayoutParams saveLp = new LinearLayout.LayoutParams(0, dp(44), 1f);
        saveLp.setMarginEnd(dp(6));
        saveBtn.setLayoutParams(saveLp);
        saveBtn.setOnClickListener(v -> saveVideoToGallery());
        actionRow.addView(saveBtn);

        Button shareBtn = new Button(this);
        shareBtn.setText("BAGIKAN");
        shareBtn.setTextColor(Color.WHITE);
        shareBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        shareBtn.setTypeface(null, Typeface.BOLD);
        shareBtn.setBackground(pillBg(Color.parseColor("#121212"), Color.parseColor("#2B2B2B"), 12));
        LinearLayout.LayoutParams shareLp = new LinearLayout.LayoutParams(0, dp(44), 1f);
        shareLp.setMarginStart(dp(6));
        shareBtn.setLayoutParams(shareLp);
        shareBtn.setOnClickListener(v -> shareVideo());
        actionRow.addView(shareBtn);

        bottomControls.addView(actionRow);
        stageLayout.addView(bottomControls);

        setContentView(stageLayout);
    }

    private void loadPosterThumbnailAtZeroMs() {
        String candidate = thumbPath;
        if (candidate == null || candidate.isEmpty() || candidate.startsWith("http")) {
            String cached = SaverlyMediaHelper.findCachedVideoThumbnailUri(getApplicationContext(), videoPath);
            if (cached != null) candidate = cached;
        }
        if (candidate != null && !candidate.isEmpty()) {
            String filePath = candidate.startsWith("file://")
                ? Uri.parse(candidate).getPath()
                : candidate;
            if (filePath != null && !filePath.isEmpty()) {
                File f = new File(filePath);
                if (f.exists() && f.length() > 0) {
                    Bitmap bmp = BitmapFactory.decodeFile(f.getAbsolutePath());
                    if (bmp != null) {
                        thumbPosterView.setImageBitmap(bmp);
                        thumbPosterView.setVisibility(View.VISIBLE);
                        return;
                    }
                }
            }
        }
        thumbPosterView.setVisibility(View.GONE);
    }

    private void updateTextureAspectRatio() {
        if (textureView == null || stageLayout == null || videoWidth <= 0 || videoHeight <= 0) return;
        int stageW = stageLayout.getWidth();
        int stageH = stageLayout.getHeight();
        if (stageW <= 0 || stageH <= 0) return;

        float videoRatio = (float) videoWidth / (float) videoHeight;
        float stageRatio = (float) stageW / (float) stageH;

        int targetW;
        int targetH;
        if (videoRatio > stageRatio) {
            targetW = stageW;
            targetH = Math.round(stageW / videoRatio);
        } else {
            targetH = stageH;
            targetW = Math.round(stageH * videoRatio);
        }
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) textureView.getLayoutParams();
        if (lp.width != targetW || lp.height != targetH) {
            lp.width = targetW;
            lp.height = targetH;
            lp.gravity = Gravity.CENTER;
            textureView.setLayoutParams(lp);
        }
    }

    private void startVideo() {
        Uri uri;
        if (videoPath.startsWith("content://") || videoPath.startsWith("file://")) {
            uri = Uri.parse(videoPath);
        } else {
            uri = Uri.fromFile(new File(videoPath));
        }

        player = SaverlyExoPlayerPool.getInstance().acquirePlayer(this);
        player.setVideoTextureView(textureView);

        playerListener = new Player.Listener() {
            @Override
            public void onVideoSizeChanged(@NonNull VideoSize videoSize) {
                if (videoSize.width > 0 && videoSize.height > 0) {
                    videoWidth = videoSize.width;
                    videoHeight = videoSize.height;
                    updateTextureAspectRatio();
                }
            }

            @Override
            public void onRenderedFirstFrame() {
                thumbPosterView.setVisibility(View.GONE);
                loadingSpinner.setVisibility(View.GONE);
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_BUFFERING) {
                    loadingSpinner.setVisibility(View.VISIBLE);
                } else if (playbackState == Player.STATE_READY) {
                    loadingSpinner.setVisibility(View.GONE);
                    thumbPosterView.setVisibility(View.GONE);
                    long dur = player.getDuration();
                    if (dur > 0 && dur != androidx.media3.common.C.TIME_UNSET) {
                        totalDurationMs = dur;
                        seekBar.setMax((int) totalDurationMs);
                        timeText.setText(formatMs(player.getCurrentPosition()) + " / " + formatMs(totalDurationMs));
                    }
                    handler.removeCallbacks(progressUpdater);
                    handler.post(progressUpdater);
                } else if (playbackState == Player.STATE_ENDED) {
                    loadingSpinner.setVisibility(View.GONE);
                    playPauseBtn.setText("▶");
                    centerPlayBtn.setVisibility(View.VISIBLE);
                    if (totalDurationMs > 0) {
                        seekBar.setProgress((int) totalDurationMs);
                        timeText.setText(formatMs(totalDurationMs) + " / " + formatMs(totalDurationMs));
                    }
                }
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                playPauseBtn.setText(isPlaying ? "❚❚" : "▶");
                centerPlayBtn.setVisibility(isPlaying ? View.GONE : View.VISIBLE);
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                loadingSpinner.setVisibility(View.GONE);
                Toast.makeText(
                    SaverlyVideoPlayerActivity.this,
                    "Gagal memutar video ini.",
                    Toast.LENGTH_SHORT
                ).show();
            }
        };

        player.addListener(playerListener);
        applyMuteState();
        player.setMediaItem(MediaItem.fromUri(uri));
        player.prepare();
        player.setPlayWhenReady(true);
    }

    private void togglePlayPause() {
        if (player == null) return;
        if (player.getPlaybackState() == Player.STATE_ENDED) {
            player.seekTo(0);
            player.setPlayWhenReady(true);
            player.play();
            return;
        }
        if (player.isPlaying()) {
            player.pause();
            playPauseBtn.setText("▶");
            centerPlayBtn.setVisibility(View.VISIBLE);
        } else {
            player.play();
            playPauseBtn.setText("❚❚");
            centerPlayBtn.setVisibility(View.GONE);
        }
    }

    private void toggleMute() {
        isMuted = !isMuted;
        applyMuteState();
    }

    private void applyMuteState() {
        if (player != null) {
            try {
                player.setVolume(isMuted ? 0f : 1f);
            } catch (Exception ignored) {
            }
        }
        muteBtn.setText(isMuted ? "🔇" : "🔊");
    }

    private void toggleControlsVisibility() {
        controlsVisible = !controlsVisible;
        int vis = controlsVisible ? View.VISIBLE : View.GONE;
        topBar.setVisibility(vis);
        bottomControls.setVisibility(vis);
    }

    private void saveVideoToGallery() {
        if (isSaved) {
            Toast.makeText(this, "Video sudah tersimpan di SAVERLY/Video", Toast.LENGTH_SHORT).show();
            return;
        }
        saveBtn.setEnabled(false);
        saveBtn.setText("MENYIMPAN...");
        ioExecutor.execute(() -> {
            try {
                SaverlyMediaHelper.copyMediaToSaverlyFolder(
                    getApplicationContext(),
                    videoPath,
                    videoName,
                    true,
                    "SAVERLY/Video"
                );
                runOnUiThread(() -> {
                    isSaved = true;
                    saveBtn.setEnabled(true);
                    saveBtn.setText("TERSIMPAN ✓");
                    saveBtn.setBackground(pillBg(Color.parseColor("#059669"), Color.parseColor("#059669"), 12));
                    saveBtn.setTextColor(Color.WHITE);
                    Toast.makeText(
                        SaverlyVideoPlayerActivity.this,
                        "Video berhasil disimpan",
                        Toast.LENGTH_SHORT
                    ).show();
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    saveBtn.setEnabled(true);
                    saveBtn.setText("SIMPAN VIDEO");
                    Toast.makeText(
                        SaverlyVideoPlayerActivity.this,
                        "Gagal menyimpan video",
                        Toast.LENGTH_SHORT
                    ).show();
                });
            }
        });
    }

    private void shareVideo() {
        try {
            SaverlyMediaHelper.shareLocalFile(this, videoPath, "video/mp4");
        } catch (Exception e) {
            Toast.makeText(this, "Gagal membagikan video", Toast.LENGTH_SHORT).show();
        }
    }

    private String formatMs(long ms) {
        long totalSecs = Math.max(0L, ms / 1000L);
        long mins = totalSecs / 60L;
        long secs = totalSecs % 60L;
        return String.format(Locale.US, "%02d:%02d", mins, secs);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (player != null && player.isPlaying()) {
            player.pause();
            playPauseBtn.setText("▶");
            centerPlayBtn.setVisibility(View.VISIBLE);
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        handler.removeCallbacks(progressUpdater);
        if (player != null) {
            if (playerListener != null) {
                player.removeListener(playerListener);
            }
            player.clearVideoTextureView(textureView);
            SaverlyExoPlayerPool.getInstance().parkPlayer();
        }
        ioExecutor.shutdownNow();
    }
}
