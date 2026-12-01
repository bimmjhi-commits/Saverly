package com.saverly.app;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import androidx.appcompat.app.AppCompatActivity;

import java.io.File;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class SaverlyVideoPlayerActivity extends AppCompatActivity {

    public static final String EXTRA_VIDEO_PATH = "videoPath";
    public static final String EXTRA_VIDEO_NAME = "videoName";

    private VideoView videoView;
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
    private MediaPlayer activePlayer;
    private boolean isMuted = false;
    private boolean isSeeking = false;
    private boolean controlsVisible = true;
    private boolean isSaved = false;
    private int totalDurationMs = 0;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    private final Runnable progressUpdater = new Runnable() {
        @Override
        public void run() {
            if (videoView != null && !isSeeking) {
                try {
                    int pos = videoView.getCurrentPosition();
                    int dur = totalDurationMs > 0 ? totalDurationMs : videoView.getDuration();
                    if (dur > 0) {
                        totalDurationMs = dur;
                        seekBar.setMax(dur);
                        seekBar.setProgress(Math.min(pos, dur));
                        timeText.setText(formatMs(pos) + " / " + formatMs(dur));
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
            if (p != null) videoPath = p.trim();
            if (n != null && !n.trim().isEmpty()) videoName = n.trim();
        }

        if (videoPath.isEmpty()) {
            Toast.makeText(this, "File video tidak ditemukan.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        buildUi();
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
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Centered VideoView
        FrameLayout.LayoutParams videoLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
            Gravity.CENTER
        );
        videoView = new VideoView(this);
        videoView.setLayoutParams(videoLp);
        root.addView(videoView);

        // Loading spinner while buffering/preparing
        loadingSpinner = new ProgressBar(this);
        FrameLayout.LayoutParams spinLp = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.CENTER);
        loadingSpinner.setLayoutParams(spinLp);
        root.addView(loadingSpinner);

        // Center Play overlay when paused
        centerPlayBtn = new Button(this);
        centerPlayBtn.setText("▶");
        centerPlayBtn.setTextColor(Color.WHITE);
        centerPlayBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        centerPlayBtn.setBackground(pillBg(Color.argb(200, 0, 0, 0), Color.argb(90, 255, 255, 255), 40));
        centerPlayBtn.setVisibility(View.GONE);
        FrameLayout.LayoutParams centerLp = new FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER);
        centerPlayBtn.setLayoutParams(centerLp);
        centerPlayBtn.setOnClickListener(v -> togglePlayPause());
        root.addView(centerPlayBtn);

        // Tap video stage to toggle controls or play/pause
        root.setOnClickListener(v -> toggleControlsVisibility());

        // Top Bar (Back + Title)
        topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(Color.argb(190, 0, 0, 0));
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

        root.addView(topBar);

        // Bottom Controls Overlay
        bottomControls = new LinearLayout(this);
        bottomControls.setOrientation(LinearLayout.VERTICAL);
        bottomControls.setBackgroundColor(Color.argb(215, 0, 0, 0));
        bottomControls.setPadding(dp(16), dp(12), dp(16), dp(18));
        FrameLayout.LayoutParams bottomLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM
        );
        bottomControls.setLayoutParams(bottomLp);
        bottomControls.setOnClickListener(v -> { /* keep clicks inside controls */ });

        // SeekBar
        seekBar = new SeekBar(this);
        LinearLayout.LayoutParams seekLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        seekBar.setLayoutParams(seekLp);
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
                if (videoView != null) {
                    videoView.seekTo(bar.getProgress());
                }
            }
        });
        bottomControls.addView(seekBar);

        // Playback Controls Row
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
        LinearLayout.LayoutParams ppLp = new LinearLayout.LayoutParams(dp(44), dp(38));
        playPauseBtn.setLayoutParams(ppLp);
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
        LinearLayout.LayoutParams muteLp = new LinearLayout.LayoutParams(dp(44), dp(38));
        muteBtn.setLayoutParams(muteLp);
        muteBtn.setOnClickListener(v -> toggleMute());
        playRow.addView(muteBtn);

        bottomControls.addView(playRow);

        // Action Row: Simpan + Bagikan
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
        root.addView(bottomControls);

        setContentView(root);
    }

    private void startVideo() {
        Uri uri;
        if (videoPath.startsWith("content://") || videoPath.startsWith("file://")) {
            uri = Uri.parse(videoPath);
        } else {
            uri = Uri.fromFile(new File(videoPath));
        }

        videoView.setOnPreparedListener(mp -> {
            activePlayer = mp;
            loadingSpinner.setVisibility(View.GONE);
            centerPlayBtn.setVisibility(View.GONE);
            totalDurationMs = mp.getDuration();
            if (totalDurationMs > 0) {
                seekBar.setMax(totalDurationMs);
                timeText.setText("00:00 / " + formatMs(totalDurationMs));
            }
            applyMuteState();
            videoView.start();
            playPauseBtn.setText("❚❚");
            handler.removeCallbacks(progressUpdater);
            handler.post(progressUpdater);
        });

        videoView.setOnCompletionListener(mp -> {
            playPauseBtn.setText("▶");
            centerPlayBtn.setVisibility(View.VISIBLE);
            if (totalDurationMs > 0) {
                seekBar.setProgress(totalDurationMs);
                timeText.setText(formatMs(totalDurationMs) + " / " + formatMs(totalDurationMs));
            }
        });

        videoView.setOnErrorListener((mp, what, extra) -> {
            loadingSpinner.setVisibility(View.GONE);
            Toast.makeText(
                SaverlyVideoPlayerActivity.this,
                "Gagal memutar video ini.",
                Toast.LENGTH_SHORT
            ).show();
            return true;
        });

        videoView.setVideoURI(uri);
        videoView.requestFocus();
    }

    private void togglePlayPause() {
        if (videoView == null) return;
        if (videoView.isPlaying()) {
            videoView.pause();
            playPauseBtn.setText("▶");
            centerPlayBtn.setVisibility(View.VISIBLE);
        } else {
            videoView.start();
            playPauseBtn.setText("❚❚");
            centerPlayBtn.setVisibility(View.GONE);
        }
    }

    private void toggleMute() {
        isMuted = !isMuted;
        applyMuteState();
    }

    private void applyMuteState() {
        if (activePlayer != null) {
            float vol = isMuted ? 0f : 1f;
            try {
                activePlayer.setVolume(vol, vol);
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

    private String formatMs(int ms) {
        int totalSecs = Math.max(0, ms / 1000);
        int mins = totalSecs / 60;
        int secs = totalSecs % 60;
        return String.format(Locale.US, "%02d:%02d", mins, secs);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (videoView != null && videoView.isPlaying()) {
            videoView.pause();
            playPauseBtn.setText("▶");
            centerPlayBtn.setVisibility(View.VISIBLE);
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        handler.removeCallbacks(progressUpdater);
        try {
            if (videoView != null) {
                videoView.stopPlayback();
            }
        } catch (Exception ignored) {
        }
        ioExecutor.shutdownNow();
    }
}
