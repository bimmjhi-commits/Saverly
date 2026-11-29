package com.saverly.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.saverly.app.data.SaverlyDatabase
import com.saverly.app.data.SettingsRepository
import com.saverly.app.service.SaverlyForegroundService
import com.saverly.app.ui.screens.BerandaScreen
import com.saverly.app.ui.screens.LockScreen
import com.saverly.app.ui.screens.MediaGalleryScreen
import com.saverly.app.ui.screens.PengaturanScreen
import com.saverly.app.ui.screens.PesanScreen
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardBorder
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.SaverlyTheme
import com.saverly.app.ui.theme.TextMuted
import com.saverly.app.util.LocalMediaItem
import com.saverly.app.util.MediaScanner
import com.saverly.app.util.PermissionHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

private enum class MainTab(val label: String, val icon: ImageVector) {
    BERANDA("Beranda", Icons.Default.Home),
    STATUS("Status", Icons.Default.Visibility),
    PESAN("Pesan", Icons.Default.ChatBubbleOutline),
    MEDIA("Media", Icons.Default.Folder),
    DEVELOPER("Developer", Icons.Default.Code)
}

private val ActiveNavPill = Color(0xFF2A2A2A)

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            SaverlyTheme {
                SaverlyAppRoot(activity = this)
            }
        }
    }
}

@Composable
private fun SaverlyAppRoot(activity: FragmentActivity) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val settingsRepo = remember { SettingsRepository.getInstance(context) }
    val db = remember { SaverlyDatabase.getInstance(context) }

    val settings by settingsRepo.state.collectAsState()
    val messages by db.savedMessageDao().observeAllMessages().collectAsState(initial = emptyList())
    val savedCount by db.savedMessageDao().observeSavedCount().collectAsState(initial = 0)
    val deletedCount by db.savedMessageDao().observeDeletedCount().collectAsState(initial = 0)
    val activityLogs by db.activityLogDao().observeAllLogs().collectAsState(initial = emptyList())

    var isLocked by remember { mutableStateOf(settingsRepo.hasLockConfigured()) }
    var activeTab by remember { mutableStateOf(MainTab.BERANDA) }
    var showSettings by remember { mutableStateOf(false) }

    var notifListenerEnabled by remember {
        mutableStateOf(PermissionHelper.isNotificationListenerEnabled(context))
    }
    var postNotifGranted by remember {
        mutableStateOf(PermissionHelper.isPostNotificationsGranted(context))
    }
    var mediaPermGranted by remember {
        mutableStateOf(PermissionHelper.isMediaPermissionGranted(context))
    }
    var safFolderGranted by remember {
        mutableStateOf(PermissionHelper.hasPersistedWhatsAppTree(context, settings.whatsappTreeUri))
    }
    var batteryOptIgnored by remember {
        mutableStateOf(PermissionHelper.isIgnoringBatteryOptimizations(context))
    }
    var mediaItems by remember { mutableStateOf<List<LocalMediaItem>>(emptyList()) }

    val refreshMedia = remember(context) {
        {
            scope.launch {
                mediaItems = if (settings.mediaFolderAccess) {
                    MediaScanner.scanWhatsAppMedia(context)
                } else {
                    emptyList()
                }
            }
        }
    }

    val runAutoSvScan: (Boolean) -> Unit = remember(context) {
        { showFeedback ->
            scope.launch {
                val count = MediaScanner.runAutoSvScan(context)
                refreshMedia()
                if (showFeedback) {
                    val msg = if (count > 0) {
                        "Auto SV menyimpan $count status baru."
                    } else {
                        "Tidak ada status baru untuk disimpan."
                    }
                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    val refreshPermissions: () -> Unit = {
        notifListenerEnabled = PermissionHelper.isNotificationListenerEnabled(context)
        postNotifGranted = PermissionHelper.isPostNotificationsGranted(context)
        mediaPermGranted = PermissionHelper.isMediaPermissionGranted(context)
        safFolderGranted = PermissionHelper.hasPersistedWhatsAppTree(context, settings.whatsappTreeUri)
        batteryOptIgnored = PermissionHelper.isIgnoringBatteryOptimizations(context)
        refreshMedia()
        if (settings.autoSvEnabled && (mediaPermGranted || safFolderGranted)) {
            runAutoSvScan(false)
        }
    }

    val postNotifLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        postNotifGranted = granted
        Toast.makeText(
            context,
            if (granted) "Izin notifikasi diaktifkan." else "Izin notifikasi ditolak.",
            Toast.LENGTH_SHORT
        ).show()
    }

    val mediaPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        mediaPermGranted = PermissionHelper.isMediaPermissionGranted(context)
        refreshMedia()
        if (settings.autoSvEnabled && (mediaPermGranted || safFolderGranted)) {
            runAutoSvScan(false)
        }
        Toast.makeText(
            context,
            if (mediaPermGranted) "Izin media diaktifkan." else "Izin media belum diberikan.",
            Toast.LENGTH_SHORT
        ).show()
    }

    val safFolderLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
            settingsRepo.updateSettings { it.copy(whatsappTreeUri = uri.toString()) }
            safFolderGranted = PermissionHelper.hasPersistedWhatsAppTree(context, uri.toString())
            refreshMedia()
            if (settings.autoSvEnabled) {
                runAutoSvScan(true)
            }
            Toast.makeText(context, "Folder WhatsApp berhasil dihubungkan.", Toast.LENGTH_SHORT).show()
        }
    }

    val pickWhatsAppFolder: () -> Unit = {
        safFolderLauncher.launch(PermissionHelper.whatsappInitialTreeUri())
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                refreshPermissions()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(mediaPermGranted, safFolderGranted, settings.mediaFolderAccess) {
        refreshMedia()
    }

    LaunchedEffect(settings.autoSvEnabled, mediaPermGranted, safFolderGranted) {
        if (settings.autoSvEnabled && (mediaPermGranted || safFolderGranted)) {
            runAutoSvScan(false)
        }
    }

    LaunchedEffect(settings.foregroundServiceEnabled) {
        if (settings.foregroundServiceEnabled) {
            SaverlyForegroundService.start(context)
        } else {
            SaverlyForegroundService.stop(context)
        }
    }

    if (isLocked && settingsRepo.hasLockConfigured()) {
        LockScreen(
            activity = activity,
            settings = settings,
            onVerifySecret = { input -> settingsRepo.verifyAppLockSecret(input) },
            onUnlocked = { isLocked = false }
        )
        return
    }

    if (showSettings) {
        PengaturanScreen(
            activity = activity,
            settings = settings,
            activityLogs = activityLogs,
            hasLockConfigured = settingsRepo.hasLockConfigured(),
            safFolderGranted = safFolderGranted,
            batteryOptIgnored = batteryOptIgnored,
            onClose = { showSettings = false },
            onUpdateSettings = { settingsRepo.updateSettings(it) },
            onScanAutoSvNow = { runAutoSvScan(true) },
            onPickWhatsAppFolder = pickWhatsAppFolder,
            onRequestIgnoreBatteryOpt = { PermissionHelper.openBatteryOptimizationSettings(context) },
            onToggleForegroundService = { enabled ->
                settingsRepo.updateSettings { it.copy(foregroundServiceEnabled = enabled) }
                Toast.makeText(
                    context,
                    if (enabled) "Layanan latar belakang aktif." else "Layanan latar belakang dihentikan.",
                    Toast.LENGTH_SHORT
                ).show()
            },
            onSetLockSecret = { method, raw -> settingsRepo.setAppLockSecret(method, raw) },
            onClearLock = { settingsRepo.clearAppLock() },
            onDeleteAllMessages = {
                scope.launch(Dispatchers.IO) { db.savedMessageDao().deleteAll() }
            },
            onDeleteAllLogs = {
                scope.launch(Dispatchers.IO) { db.activityLogDao().deleteAll() }
            },
            onShowToast = { msg -> Toast.makeText(context, msg, Toast.LENGTH_SHORT).show() }
        )
        return
    }

    val filteredMessages = remember(messages, settings.sourcePackage) {
        if (settings.sourcePackage == "all") {
            messages
        } else {
            messages.filter { it.packageName == settings.sourcePackage }
        }
    }
    val statusItems = remember(mediaItems) { mediaItems.filter { it.isStatus } }
    val autoSvLogs = remember(activityLogs) { activityLogs.filter { it.actionType == "auto_sv" } }

    Scaffold(
        containerColor = BgBlack,
        bottomBar = {
            NavigationBar(containerColor = CardDark, contentColor = Color.White) {
                MainTab.entries.forEach { tab ->
                    val selected = activeTab == tab
                    NavigationBarItem(
                        selected = selected,
                        onClick = { activeTab = tab },
                        icon = {
                            Icon(
                                imageVector = tab.icon,
                                contentDescription = tab.label
                            )
                        },
                        label = {
                            Text(
                                text = tab.label,
                                fontSize = 10.sp,
                                maxLines = 1
                            )
                        },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Color.White,
                            selectedTextColor = Color.White,
                            unselectedIconColor = TextMuted,
                            unselectedTextColor = TextMuted,
                            indicatorColor = ActiveNavPill
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(BgBlack)
                .padding(innerPadding)
        ) {
            when (activeTab) {
                MainTab.BERANDA -> {
                    BerandaScreen(
                        settings = settings,
                        savedCount = savedCount,
                        deletedCount = deletedCount,
                        activityLogs = activityLogs,
                        notifListenerEnabled = notifListenerEnabled,
                        postNotifGranted = postNotifGranted,
                        mediaPermGranted = mediaPermGranted,
                        safFolderGranted = safFolderGranted,
                        batteryOptIgnored = batteryOptIgnored,
                        onChangeSource = { pkg ->
                            settingsRepo.updateSettings { it.copy(sourcePackage = pkg) }
                        },
                        onUpdateSettings = { settingsRepo.updateSettings(it) },
                        onScanAutoSvNow = { runAutoSvScan(true) },
                        onOpenSettings = { showSettings = true },
                        onOpenNotifListenerSettings = {
                            PermissionHelper.openNotificationListenerSettings(context)
                        },
                        onRequestPostNotif = {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                postNotifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                Toast.makeText(context, "Izin notifikasi sudah aktif.", Toast.LENGTH_SHORT).show()
                            }
                        },
                        onRequestMediaPerm = {
                            mediaPermLauncher.launch(PermissionHelper.requiredMediaPermissions())
                        },
                        onPickWhatsAppFolder = pickWhatsAppFolder,
                        onRequestIgnoreBatteryOpt = {
                            PermissionHelper.openBatteryOptimizationSettings(context)
                        },
                        onToggleForegroundService = {
                            val next = !settings.foregroundServiceEnabled
                            settingsRepo.updateSettings { it.copy(foregroundServiceEnabled = next) }
                        }
                    )
                }

                MainTab.STATUS -> {
                    MediaGalleryScreen(
                        title = "Status",
                        emptyTitle = "Belum ada status ditemukan",
                        emptySubtitle = "Tonton status WhatsApp teman Anda lalu ketuk muat ulang untuk menampilkannya di sini.",
                        items = statusItems,
                        isStatusTab = true,
                        autoSvEnabled = settings.autoSvEnabled,
                        autoSvLogs = autoSvLogs,
                        onToggleAutoSv = { enabled ->
                            settingsRepo.updateSettings { it.copy(autoSvEnabled = enabled) }
                            if (enabled && (mediaPermGranted || safFolderGranted)) {
                                runAutoSvScan(true)
                            }
                        },
                        onScanAutoSvNow = { runAutoSvScan(true) },
                        mediaPermGranted = mediaPermGranted,
                        safFolderGranted = safFolderGranted,
                        mediaFolderEnabled = settings.mediaFolderAccess,
                        onRequestMediaPerm = {
                            mediaPermLauncher.launch(PermissionHelper.requiredMediaPermissions())
                        },
                        onPickWhatsAppFolder = pickWhatsAppFolder,
                        onRefresh = { refreshMedia() },
                        onShowToast = { msg -> Toast.makeText(context, msg, Toast.LENGTH_SHORT).show() }
                    )
                }

                MainTab.PESAN -> {
                    PesanScreen(
                        messages = filteredMessages,
                        highlightedWords = if (settings.highlightWordsEnabled) settings.highlightedWords else emptyList(),
                        onTogglePin = { id, pinned ->
                            scope.launch(Dispatchers.IO) {
                                db.savedMessageDao().updatePinned(id, pinned)
                            }
                        },
                        onDeleteMessage = { id ->
                            scope.launch(Dispatchers.IO) {
                                db.savedMessageDao().deleteById(id)
                            }
                        },
                        onShowToast = { msg -> Toast.makeText(context, msg, Toast.LENGTH_SHORT).show() }
                    )
                }

                MainTab.MEDIA -> {
                    MediaGalleryScreen(
                        title = "Media",
                        emptyTitle = "Belum ada media tersimpan",
                        emptySubtitle = "Media ini tidak disertakan dalam notifikasi WhatsApp atau belum tersimpan di folder WhatsApp pada perangkat.",
                        items = mediaItems,
                        isStatusTab = false,
                        mediaPermGranted = mediaPermGranted,
                        safFolderGranted = safFolderGranted,
                        mediaFolderEnabled = settings.mediaFolderAccess,
                        onRequestMediaPerm = {
                            mediaPermLauncher.launch(PermissionHelper.requiredMediaPermissions())
                        },
                        onPickWhatsAppFolder = pickWhatsAppFolder,
                        onRefresh = { refreshMedia() },
                        onShowToast = { msg -> Toast.makeText(context, msg, Toast.LENGTH_SHORT).show() }
                    )
                }

                MainTab.DEVELOPER -> {
                    DeveloperInfoScreen(
                        notifListenerEnabled = notifListenerEnabled,
                        savedCount = savedCount,
                        deletedCount = deletedCount,
                        onOpenSettings = { showSettings = true }
                    )
                }
            }
        }
    }
}

@Composable
private fun DeveloperInfoScreen(
    notifListenerEnabled: Boolean,
    savedCount: Int,
    deletedCount: Int,
    onOpenSettings: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Developer",
            fontSize = 22.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White
        )

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(CardDark)
                .border(1.dp, CardBorder, RoundedCornerShape(16.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "SAVERLY v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
            Text(
                text = "Package: ${BuildConfig.APPLICATION_ID}",
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace,
                color = TextMuted
            )
            Text(
                text = "NotificationListenerService: ${if (notifListenerEnabled) "Aktif" else "Nonaktif"}",
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace,
                color = TextMuted
            )
            Text(
                text = "Room DB: $savedCount tersimpan, $deletedCount terhapus",
                fontSize = 12.sp,
                fontFamily = FontFamily.Monospace,
                color = TextMuted
            )
        }

        Spacer(modifier = Modifier.height(4.dp))

        Button(
            onClick = onOpenSettings,
            colors = ButtonDefaults.buttonColors(
                containerColor = Color.White,
                contentColor = Color.Black
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(46.dp)
        ) {
            Text("BUKA PENGATURAN", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        }
    }
}
