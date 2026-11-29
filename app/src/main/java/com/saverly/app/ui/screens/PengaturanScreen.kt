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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Highlight
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.saverly.app.BuildConfig
import com.saverly.app.data.LockMethod
import com.saverly.app.data.SaverlySettingsState
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardBorder
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.DangerRed
import com.saverly.app.ui.theme.TextMuted
import com.saverly.app.util.BiometricHelper

private enum class SettingsDialog {
    NONE,
    APP_LOCK,
    HIGHLIGHT_WORDS,
    KEYWORD_NOTIFS,
    DELETE_MESSAGES,
    DELETE_LOGS
}

@Composable
fun PengaturanScreen(
    activity: FragmentActivity,
    settings: SaverlySettingsState,
    hasLockConfigured: Boolean,
    onClose: () -> Unit,
    onUpdateSettings: ((SaverlySettingsState) -> SaverlySettingsState) -> Unit,
    onToggleForegroundService: (Boolean) -> Unit,
    onSetLockSecret: (LockMethod, String) -> Unit,
    onClearLock: () -> Unit,
    onDeleteAllMessages: () -> Unit,
    onDeleteAllLogs: () -> Unit,
    onShowToast: (String) -> Unit
) {
    var activeDialog by remember { mutableStateOf(SettingsDialog.NONE) }
    var deleteConfirmStep by remember { mutableIntStateOf(1) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            IconButton(
                onClick = onClose,
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(CardDark)
                    .border(1.dp, CardBorder, CircleShape)
            ) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Tutup",
                    tint = Color.White,
                    modifier = Modifier.size(18.dp)
                )
            }
            Text(
                text = "Pengaturan",
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            SectionTitle("PENANGKAPAN")

            ToggleCard(
                title = "Simpan pesan masuk",
                checked = settings.saveMessages,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(saveMessages = checked) }
                }
            )
            ToggleCard(
                title = "Simpan pesan grup",
                checked = settings.saveGroupMessages,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(saveGroupMessages = checked) }
                }
            )
            ToggleCard(
                title = "Layanan latar belakang",
                checked = settings.foregroundServiceEnabled,
                onCheckedChange = { checked ->
                    onToggleForegroundService(checked)
                }
            )

            Spacer(modifier = Modifier.height(6.dp))
            SectionTitle("KEAMANAN & FITUR")

            ActionCard(
                icon = Icons.Default.Lock,
                title = "KUNCI APLIKASI (PIN / SIDIK JARI)",
                subtitle = if (hasLockConfigured) {
                    "Aktif (${settings.lockMethod.name}${if (settings.biometricEnabled) " + Sidik Jari" else ""})"
                } else {
                    "Nonaktif"
                },
                onClick = { activeDialog = SettingsDialog.APP_LOCK }
            )

            ActionCard(
                icon = Icons.Default.Highlight,
                title = "SOROT KATA",
                subtitle = "${settings.highlightedWords.size} kata disorot",
                onClick = { activeDialog = SettingsDialog.HIGHLIGHT_WORDS }
            )

            ActionCard(
                icon = Icons.Default.NotificationsActive,
                title = "NOTIFIKASI KATA KUNCI",
                subtitle = "${settings.keywordNotifications.size} kata kunci aktif",
                onClick = { activeDialog = SettingsDialog.KEYWORD_NOTIFS }
            )

            Spacer(modifier = Modifier.height(6.dp))
            SectionTitle("APLIKASI")

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(CardDark)
                    .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Hapus pesan lama otomatis",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color.White
                    )
                    Switch(
                        checked = settings.autoDeleteOld,
                        onCheckedChange = { checked ->
                            onUpdateSettings { it.copy(autoDeleteOld = checked) }
                        },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Color.Black,
                            checkedTrackColor = Color.White,
                            uncheckedThumbColor = TextMuted,
                            uncheckedTrackColor = BgBlack
                        )
                    )
                }

                if (settings.autoDeleteOld) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(30, 90).forEach { days ->
                            val active = settings.autoDeleteDays == days
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) Color.White else BgBlack)
                                    .border(1.dp, if (active) Color.White else CardBorder, RoundedCornerShape(10.dp))
                                    .clickable {
                                        onUpdateSettings { it.copy(autoDeleteDays = days) }
                                    }
                                    .padding(vertical = 8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "$days hari",
                                    fontSize = 12.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = if (active) Color.Black else TextMuted
                                )
                            }
                        }
                    }
                }
            }

            ToggleCard(
                title = "Akses folder media",
                checked = settings.mediaFolderAccess,
                onCheckedChange = { checked ->
                    onUpdateSettings { it.copy(mediaFolderAccess = checked) }
                }
            )

            Spacer(modifier = Modifier.height(6.dp))
            SectionTitle("HAPUS DATA")

            DangerCard(
                label = "HAPUS SEMUA PESAN",
                onClick = {
                    deleteConfirmStep = 1
                    activeDialog = SettingsDialog.DELETE_MESSAGES
                }
            )
            DangerCard(
                label = "HAPUS RIWAYAT AKTIVITAS",
                onClick = {
                    deleteConfirmStep = 1
                    activeDialog = SettingsDialog.DELETE_LOGS
                }
            )

            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "SAVERLY v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) • Offline Local Storage",
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
                color = TextMuted
            )
            Spacer(modifier = Modifier.height(24.dp))
        }
    }

    when (activeDialog) {
        SettingsDialog.APP_LOCK -> {
            AppLockDialog(
                activity = activity,
                settings = settings,
                hasLockConfigured = hasLockConfigured,
                onDismiss = { activeDialog = SettingsDialog.NONE },
                onSaveLock = { method, secret, bio ->
                    onSetLockSecret(method, secret)
                    onUpdateSettings { it.copy(biometricEnabled = bio) }
                    onShowToast("Kunci aplikasi berhasil disimpan.")
                    activeDialog = SettingsDialog.NONE
                },
                onDisableLock = {
                    onClearLock()
                    onShowToast("Kunci aplikasi dimatikan.")
                    activeDialog = SettingsDialog.NONE
                }
            )
        }

        SettingsDialog.HIGHLIGHT_WORDS -> {
            WordListDialog(
                title = "Sorot Kata",
                hint = "Masukkan kata untuk disorot...",
                words = settings.highlightedWords,
                onAdd = { w ->
                    onUpdateSettings { it.copy(highlightedWords = (it.highlightedWords + w).distinct()) }
                },
                onRemove = { w ->
                    onUpdateSettings { it.copy(highlightedWords = it.highlightedWords.filterNot { item -> item == w }) }
                },
                onDismiss = { activeDialog = SettingsDialog.NONE }
            )
        }

        SettingsDialog.KEYWORD_NOTIFS -> {
            WordListDialog(
                title = "Notifikasi Kata Kunci",
                hint = "Masukkan kata pemicu notifikasi...",
                words = settings.keywordNotifications,
                onAdd = { w ->
                    onUpdateSettings { it.copy(keywordNotifications = (it.keywordNotifications + w).distinct()) }
                },
                onRemove = { w ->
                    onUpdateSettings { it.copy(keywordNotifications = it.keywordNotifications.filterNot { item -> item == w }) }
                },
                onDismiss = { activeDialog = SettingsDialog.NONE }
            )
        }

        SettingsDialog.DELETE_MESSAGES, SettingsDialog.DELETE_LOGS -> {
            val isMessages = activeDialog == SettingsDialog.DELETE_MESSAGES
            AlertDialog(
                onDismissRequest = { activeDialog = SettingsDialog.NONE },
                containerColor = CardDark,
                title = {
                    Text(
                        text = if (deleteConfirmStep == 1) {
                            if (isMessages) "Hapus Semua Pesan?" else "Hapus Riwayat Aktivitas?"
                        } else {
                            "Konfirmasi Terakhir"
                        },
                        color = Color.White,
                        fontWeight = FontWeight.Bold
                    )
                },
                text = {
                    Text(
                        text = if (deleteConfirmStep == 1) {
                            "Data yang dihapus dari Room Database tidak dapat dikembalikan."
                        } else {
                            "Tekan YA, HAPUS untuk mengosongkan database sekarang."
                        },
                        color = TextMuted,
                        fontSize = 13.sp
                    )
                },
                confirmButton = {
                    Button(
                        onClick = {
                            if (deleteConfirmStep == 1) {
                                deleteConfirmStep = 2
                            } else {
                                if (isMessages) onDeleteAllMessages() else onDeleteAllLogs()
                                onShowToast("Data berhasil dihapus.")
                                activeDialog = SettingsDialog.NONE
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = DangerRed, contentColor = Color.White)
                    ) {
                        Text(if (deleteConfirmStep == 1) "Lanjutkan" else "YA, HAPUS")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { activeDialog = SettingsDialog.NONE }) {
                        Text("Batal", color = Color.White)
                    }
                }
            )
        }

        SettingsDialog.NONE -> Unit
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(
        text = text,
        fontSize = 11.sp,
        fontFamily = FontFamily.Monospace,
        color = TextMuted,
        letterSpacing = 1.8.sp
    )
}

@Composable
private fun ToggleCard(
    title: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
            .padding(14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            color = Color.White
        )
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.Black,
                checkedTrackColor = Color.White,
                uncheckedThumbColor = TextMuted,
                uncheckedTrackColor = BgBlack
            )
        )
    }
}

@Composable
private fun ActionCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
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
        Icon(imageVector = icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(19.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(text = subtitle, fontSize = 11.sp, color = TextMuted)
        }
    }
}

@Composable
private fun DangerCard(label: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(1.dp, DangerRed.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            color = DangerRed
        )
    }
}

@Composable
private fun AppLockDialog(
    activity: FragmentActivity,
    settings: SaverlySettingsState,
    hasLockConfigured: Boolean,
    onDismiss: () -> Unit,
    onSaveLock: (LockMethod, String, Boolean) -> Unit,
    onDisableLock: () -> Unit
) {
    var selectedMethod by remember {
        mutableStateOf(if (settings.lockMethod == LockMethod.NONE) LockMethod.PIN4 else settings.lockMethod)
    }
    var secret by remember { mutableStateOf("") }
    var bioEnabled by remember { mutableStateOf(settings.biometricEnabled) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    val bioSupported = remember { BiometricHelper.isBiometricAvailable(activity) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CardDark,
        title = { Text("Kunci Aplikasi", color = Color.White, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(
                        LockMethod.PIN4 to "PIN 4",
                        LockMethod.PIN6 to "PIN 6",
                        LockMethod.PASSWORD to "Pass"
                    ).forEach { (m, label) ->
                        val active = selectedMethod == m
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) Color.White else BgBlack)
                                .border(1.dp, if (active) Color.White else CardBorder, RoundedCornerShape(10.dp))
                                .clickable {
                                    selectedMethod = m
                                    secret = ""
                                    errorMsg = null
                                }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (active) Color.Black else TextMuted
                            )
                        }
                    }
                }

                val isNumeric = selectedMethod != LockMethod.PASSWORD
                val reqLen = when (selectedMethod) {
                    LockMethod.PIN4 -> 4
                    LockMethod.PIN6 -> 6
                    else -> 4
                }

                OutlinedTextField(
                    value = secret,
                    onValueChange = { next ->
                        secret = if (isNumeric) next.filter { it.isDigit() }.take(reqLen) else next
                        errorMsg = null
                    },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(
                        keyboardType = if (isNumeric) KeyboardType.NumberPassword else KeyboardType.Password
                    ),
                    placeholder = {
                        Text(
                            text = if (isNumeric) "Masukkan $reqLen digit PIN" else "Minimal 4 karakter",
                            color = TextMuted,
                            fontSize = 12.sp
                        )
                    },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = Color.White,
                        unfocusedBorderColor = CardBorder,
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                if (bioSupported) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Aktifkan Sidik Jari", color = Color.White, fontSize = 13.sp)
                        Switch(
                            checked = bioEnabled,
                            onCheckedChange = { bioEnabled = it },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.Black,
                                checkedTrackColor = Color.White
                            )
                        )
                    }
                }

                if (errorMsg != null) {
                    Text(text = errorMsg!!, color = DangerRed, fontSize = 11.sp)
                }

                if (hasLockConfigured) {
                    OutlinedButton(
                        onClick = onDisableLock,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Matikan Kunci Aplikasi", color = DangerRed, fontSize = 12.sp)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val valid = when (selectedMethod) {
                        LockMethod.PIN4 -> secret.length == 4
                        LockMethod.PIN6 -> secret.length == 6
                        LockMethod.PASSWORD -> secret.length >= 4
                        LockMethod.NONE -> false
                    }
                    if (!valid) {
                        errorMsg = "Panjang kode belum memenuhi syarat."
                    } else {
                        onSaveLock(selectedMethod, secret, bioEnabled)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)
            ) {
                Text("Simpan", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Batal", color = Color.White)
            }
        }
    )
}

@Composable
private fun WordListDialog(
    title: String,
    hint: String,
    words: List<String>,
    onAdd: (String) -> Unit,
    onRemove: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var input by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CardDark,
        title = { Text(title, color = Color.White, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = input,
                        onValueChange = { input = it },
                        singleLine = true,
                        placeholder = { Text(hint, color = TextMuted, fontSize = 12.sp) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color.White,
                            unfocusedBorderColor = CardBorder,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            val trimmed = input.trim()
                            if (trimmed.isNotEmpty()) {
                                onAdd(trimmed)
                                input = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)
                    ) {
                        Text("+")
                    }
                }

                if (words.isEmpty()) {
                    Text("Belum ada kata ditambahkan.", color = TextMuted, fontSize = 12.sp)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        words.forEach { word ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(BgBlack)
                                    .border(1.dp, CardBorder, RoundedCornerShape(10.dp))
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(word, color = Color.White, fontSize = 13.sp)
                                Text(
                                    text = "Hapus",
                                    color = DangerRed,
                                    fontSize = 11.sp,
                                    modifier = Modifier.clickable { onRemove(word) }
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black)
            ) {
                Text("Selesai")
            }
        }
    )
}
