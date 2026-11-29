package com.saverly.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BatterySaver
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Highlight
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Reply
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saverly.app.data.ActivityLogEntity
import com.saverly.app.data.SaverlySettingsState
import com.saverly.app.ui.theme.AccentOrange
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardBorder
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.SuccessGreen
import com.saverly.app.ui.theme.TextMuted
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

private enum class BerandaFeatureDialog {
    NONE,
    HIGHLIGHT_WORDS,
    KEYWORD_ALARM,
    AUTO_SV,
    AUTO_RESPONSE
}

@Composable
fun BerandaScreen(
    settings: SaverlySettingsState,
    savedCount: Int,
    deletedCount: Int,
    activityLogs: List<ActivityLogEntity>,
    notifListenerEnabled: Boolean,
    postNotifGranted: Boolean,
    mediaPermGranted: Boolean,
    safFolderGranted: Boolean = false,
    batteryOptIgnored: Boolean = true,
    onChangeSource: (String) -> Unit,
    onUpdateSettings: ((SaverlySettingsState) -> SaverlySettingsState) -> Unit,
    onScanAutoSvNow: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenNotifListenerSettings: () -> Unit,
    onRequestPostNotif: () -> Unit,
    onRequestMediaPerm: () -> Unit,
    onPickWhatsAppFolder: () -> Unit = {},
    onRequestIgnoreBatteryOpt: () -> Unit = {},
    onToggleForegroundService: () -> Unit
) {
    val scroll = rememberScrollState()
    var activeDialog by remember { mutableStateOf(BerandaFeatureDialog.NONE) }
    val autoSvLogs = remember(activityLogs) {
        activityLogs.filter { it.actionType == "auto_sv" }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
            .verticalScroll(scroll)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "SAVERLY",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                    letterSpacing = 0.5.sp
                )
                Text(
                    text = "ANDROID NATIVE EDITION",
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    color = TextMuted,
                    letterSpacing = 1.5.sp
                )
            }

            IconButton(
                onClick = onOpenSettings,
                modifier = Modifier
                    .size(42.dp)
                    .clip(CircleShape)
                    .background(CardDark)
                    .border(1.dp, CardBorder, CircleShape)
            ) {
                Icon(
                    imageVector = Icons.Default.Settings,
                    contentDescription = "Pengaturan",
                    tint = Color.White,
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        // Source Selector
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(
                "all" to "Semua WA",
                "com.whatsapp" to "WhatsApp",
                "com.whatsapp.w4b" to "WA Business"
            ).forEach { (pkg, label) ->
                val active = settings.sourcePackage == pkg
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (active) Color.White else CardDark)
                        .border(1.dp, if (active) Color.White else CardBorder, RoundedCornerShape(12.dp))
                        .clickable { onChangeSource(pkg) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (active) Color.Black else TextMuted
                    )
                }
            }
        }

        // Hero Ghost Mode Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(CardDark)
                .border(
                    1.dp,
                    if (notifListenerEnabled) SuccessGreen.copy(alpha = 0.45f) else AccentOrange.copy(alpha = 0.55f),
                    RoundedCornerShape(16.dp)
                )
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "GHOST MODE SERVICE",
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        color = if (notifListenerEnabled) SuccessGreen else AccentOrange,
                        letterSpacing = 1.6.sp
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = if (notifListenerEnabled) {
                            "Aktif menangkap notifikasi"
                        } else {
                            "Akses notifikasi belum aktif"
                        },
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                }
                Icon(
                    imageVector = if (notifListenerEnabled) Icons.Default.CheckCircle else Icons.Default.Warning,
                    contentDescription = null,
                    tint = if (notifListenerEnabled) SuccessGreen else AccentOrange,
                    modifier = Modifier.size(26.dp)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                StatTile(
                    label = "TERSIMPAN",
                    value = savedCount.toString(),
                    modifier = Modifier.weight(1f)
                )
                StatTile(
                    label = "TERHAPUS",
                    value = deletedCount.toString(),
                    accentColor = AccentOrange,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Feature Cards surfaced directly on Beranda
        Text(
            text = "FITUR PINTAR & OTOMATIS",
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            color = TextMuted,
            letterSpacing = 1.8.sp
        )

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FeatureToggleCard(
                icon = Icons.Default.Highlight,
                title = "Sorot Kata",
                subtitle = "${settings.highlightedWords.size} kata disorot warna oren • Ketuk untuk atur",
                checked = settings.highlightWordsEnabled,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(highlightWordsEnabled = checked) }
                },
                onClick = { activeDialog = BerandaFeatureDialog.HIGHLIGHT_WORDS }
            )

            FeatureToggleCard(
                icon = Icons.Default.NotificationsActive,
                title = "Alarm Kata Kunci",
                subtitle = "${settings.keywordNotifications.size} kata • Getar ${if (settings.keywordVibrationEnabled) "Aktif" else "Mati"} • Ketuk atur",
                checked = settings.keywordAlertEnabled,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(keywordAlertEnabled = checked) }
                },
                onClick = { activeDialog = BerandaFeatureDialog.KEYWORD_ALARM }
            )

            FeatureToggleCard(
                icon = Icons.Default.Visibility,
                title = "Auto SV (Status Saver)",
                subtitle = "Simpan status WA otomatis tanpa ketahuan • ${autoSvLogs.size} tersimpan",
                checked = settings.autoSvEnabled,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(autoSvEnabled = checked) }
                    if (checked) onScanAutoSvNow()
                },
                onClick = { activeDialog = BerandaFeatureDialog.AUTO_SV }
            )

            FeatureToggleCard(
                icon = Icons.Default.Reply,
                title = "Auto Response",
                subtitle = "${settings.autoResponseRules.size} aturan • Jam ${
                    formatHourMinute(settings.autoResponseStartHour, settings.autoResponseStartMinute)
                }-${
                    formatHourMinute(settings.autoResponseEndHour, settings.autoResponseEndMinute)
                }",
                checked = settings.autoResponseEnabled,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(autoResponseEnabled = checked) }
                },
                onClick = { activeDialog = BerandaFeatureDialog.AUTO_RESPONSE }
            )
        }

        // Native Android Permissions Section
        Text(
            text = "PERSIAPAN IZIN ANDROID",
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            color = TextMuted,
            letterSpacing = 1.8.sp
        )

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PermissionCard(
                icon = Icons.Default.Security,
                title = "Akses Notifikasi WhatsApp",
                subtitle = if (notifListenerEnabled) {
                    "Aktif — menangkap pesan masuk, media & auto balas"
                } else {
                    "Wajib aktifkan di Pengaturan Akses Notifikasi"
                },
                active = notifListenerEnabled,
                actionLabel = if (notifListenerEnabled) "ATUR" else "AKTIFKAN",
                onClick = onOpenNotifListenerSettings
            )

            PermissionCard(
                icon = Icons.Default.AutoAwesome,
                title = "Izin Notifikasi Android",
                subtitle = if (postNotifGranted) {
                    "Diizinkan untuk alarm kata kunci & layanan"
                } else {
                    "Ketuk untuk meminta izin POST_NOTIFICATIONS"
                },
                active = postNotifGranted,
                actionLabel = if (postNotifGranted) "AKTIF" else "IZINKAN",
                onClick = onRequestPostNotif
            )

            PermissionCard(
                icon = Icons.Default.FolderOpen,
                title = "Akses Media & Audio",
                subtitle = if (mediaPermGranted) {
                    "Diizinkan membaca foto, video, audio & stiker"
                } else {
                    "Ketuk untuk meminta izin foto, video & audio"
                },
                active = mediaPermGranted,
                actionLabel = if (mediaPermGranted) "AKTIF" else "IZINKAN",
                onClick = onRequestMediaPerm
            )

            PermissionCard(
                icon = Icons.Default.CreateNewFolder,
                title = "Folder WhatsApp (Android 11+)",
                subtitle = if (safFolderGranted) {
                    "Terhubung — Auto SV, Stiker & Voice Note aktif penuh"
                } else {
                    "Pilih folder Android/media/.../WhatsApp/Media"
                },
                active = safFolderGranted,
                actionLabel = if (safFolderGranted) "AKTIF" else "PILIH",
                onClick = onPickWhatsAppFolder
            )

            PermissionCard(
                icon = Icons.Default.BatterySaver,
                title = "Bebas Optimasi Baterai",
                subtitle = if (batteryOptIgnored) {
                    "Aktif — alarm & auto response tidak dimatikan sistem"
                } else {
                    "Disarankan agar layanan tidak berhenti di latar"
                },
                active = batteryOptIgnored,
                actionLabel = if (batteryOptIgnored) "AKTIF" else "ATUR",
                onClick = onRequestIgnoreBatteryOpt
            )

            PermissionCard(
                icon = Icons.Default.Sync,
                title = "Layanan Latar Belakang",
                subtitle = if (settings.foregroundServiceEnabled) {
                    "Foreground service berjalan menjaga pemantauan"
                } else {
                    "Nonaktif — ketuk untuk menjaga proses tetap hidup"
                },
                active = settings.foregroundServiceEnabled,
                actionLabel = if (settings.foregroundServiceEnabled) "MATIKAN" else "MULAI",
                onClick = onToggleForegroundService
            )
        }

        // 7-Day Activity Bar Chart (Real Room data only)
        Text(
            text = "AKTIVITAS 7 HARI TERAKHIR",
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            color = TextMuted,
            letterSpacing = 1.8.sp
        )

        ActivityChartCard(activityLogs = activityLogs)

        Spacer(modifier = Modifier.height(12.dp))
    }

    when (activeDialog) {
        BerandaFeatureDialog.HIGHLIGHT_WORDS -> {
            WordListManageDialog(
                title = "Sorot Kata",
                hint = "Masukkan kata untuk disorot...",
                words = settings.highlightedWords,
                onAdd = { w ->
                    onUpdateSettings { it.copy(highlightedWords = (it.highlightedWords + w).distinct()) }
                },
                onRemove = { w ->
                    onUpdateSettings { it.copy(highlightedWords = it.highlightedWords.filterNot { item -> item == w }) }
                },
                onDismiss = { activeDialog = BerandaFeatureDialog.NONE }
            )
        }

        BerandaFeatureDialog.KEYWORD_ALARM -> {
            KeywordAlarmManageDialog(
                settings = settings,
                onUpdateSettings = onUpdateSettings,
                onDismiss = { activeDialog = BerandaFeatureDialog.NONE }
            )
        }

        BerandaFeatureDialog.AUTO_SV -> {
            AutoSvLogsDialog(
                autoSvEnabled = settings.autoSvEnabled,
                logs = autoSvLogs,
                onScanNow = onScanAutoSvNow,
                onDismiss = { activeDialog = BerandaFeatureDialog.NONE }
            )
        }

        BerandaFeatureDialog.AUTO_RESPONSE -> {
            AutoResponseManageDialog(
                settings = settings,
                onUpdateSettings = onUpdateSettings,
                onDismiss = { activeDialog = BerandaFeatureDialog.NONE }
            )
        }

        BerandaFeatureDialog.NONE -> Unit
    }
}

@Composable
private fun FeatureToggleCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(
                1.dp,
                if (checked) AccentOrange.copy(alpha = 0.45f) else CardBorder,
                RoundedCornerShape(14.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(BgBlack)
                .border(1.dp, CardBorder, RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (checked) AccentOrange else Color.White,
                modifier = Modifier.size(19.dp)
            )
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color.White
            )
            Text(
                text = subtitle,
                fontSize = 11.sp,
                color = TextMuted,
                lineHeight = 15.sp
            )
        }

        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.Black,
                checkedTrackColor = AccentOrange,
                uncheckedThumbColor = TextMuted,
                uncheckedTrackColor = BgBlack
            )
        )
    }
}

@Composable
private fun StatTile(
    label: String,
    value: String,
    accentColor: Color = Color.White,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(BgBlack)
            .border(1.dp, CardBorder, RoundedCornerShape(12.dp))
            .padding(12.dp)
    ) {
        Text(
            text = label,
            fontSize = 10.sp,
            fontFamily = FontFamily.Monospace,
            color = TextMuted,
            letterSpacing = 1.2.sp
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = value,
            fontSize = 22.sp,
            fontWeight = FontWeight.ExtraBold,
            color = accentColor
        )
    }
}

@Composable
private fun PermissionCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    active: Boolean,
    actionLabel: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(BgBlack)
                .border(1.dp, CardBorder, RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (active) SuccessGreen else Color.White,
                modifier = Modifier.size(19.dp)
            )
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color.White
            )
            Text(
                text = subtitle,
                fontSize = 11.sp,
                color = TextMuted,
                lineHeight = 15.sp
            )
        }

        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(8.dp))
                .background(if (active) BgBlack else Color.White)
                .border(1.dp, if (active) CardBorder else Color.White, RoundedCornerShape(8.dp))
                .padding(horizontal = 10.dp, vertical = 6.dp)
        ) {
            Text(
                text = actionLabel,
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = if (active) SuccessGreen else Color.Black
            )
        }
    }
}

@Composable
private fun ActivityChartCard(activityLogs: List<ActivityLogEntity>) {
    val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    val dayFmt = SimpleDateFormat("dd/MM", Locale.US)
    val days = (6 downTo 0).map { offset ->
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_YEAR, -offset)
        val key = dateFmt.format(cal.time)
        val label = dayFmt.format(cal.time)
        val count = activityLogs.count { it.dateKey == key }
        Triple(key, label, count)
    }
    val maxCount = (days.maxOfOrNull { it.third } ?: 0).coerceAtLeast(1)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (activityLogs.isEmpty()) {
            Text(
                text = "Belum ada aktivitas tercatat di database lokal.",
                fontSize = 12.sp,
                color = TextMuted
            )
        } else {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(100.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom
            ) {
                days.forEach { (_, label, count) ->
                    val fraction = count.toFloat() / maxCount.toFloat()
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(
                            text = if (count > 0) count.toString() else "",
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = TextMuted
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Box(
                            modifier = Modifier
                                .width(18.dp)
                                .height((6 + (fraction * 62)).dp)
                                .clip(RoundedCornerShape(topStart = 5.dp, topEnd = 5.dp))
                                .background(if (count > 0) AccentOrange else CardBorder)
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = label,
                            fontSize = 9.sp,
                            fontFamily = FontFamily.Monospace,
                            color = TextMuted
                        )
                    }
                }
            }
        }
    }
}
