package com.saverly.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saverly.app.data.ActivityLogEntity
import com.saverly.app.data.AutoResponseRule
import com.saverly.app.data.SaverlySettingsState
import com.saverly.app.ui.theme.AccentOrange
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardBorder
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.DangerRed
import com.saverly.app.ui.theme.SuccessGreen
import com.saverly.app.ui.theme.TextMuted
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun WordListManageDialog(
    title: String,
    hint: String,
    words: List<String>,
    extraContent: (@Composable () -> Unit)? = null,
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
                extraContent?.invoke()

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
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color.White,
                            contentColor = Color.Black
                        )
                    ) {
                        Text("+")
                    }
                }

                if (words.isEmpty()) {
                    Text("Belum ada kata ditambahkan.", color = TextMuted, fontSize = 12.sp)
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 220.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(words, key = { it }) { word ->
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
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color.White,
                    contentColor = Color.Black
                )
            ) {
                Text("Selesai")
            }
        }
    )
}

@Composable
fun KeywordAlarmManageDialog(
    settings: SaverlySettingsState,
    onUpdateSettings: ((SaverlySettingsState) -> SaverlySettingsState) -> Unit,
    onDismiss: () -> Unit
) {
    WordListManageDialog(
        title = "Alarm Kata Kunci",
        hint = "Masukkan kata pemicu alarm...",
        words = settings.keywordNotifications,
        extraContent = {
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
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Getar Panjang saat Terdeteksi",
                        color = Color.White,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        text = "Bunyikan suara khusus, LED oren & getar panjang",
                        color = TextMuted,
                        fontSize = 11.sp
                    )
                }
                Switch(
                    checked = settings.keywordVibrationEnabled,
                    onCheckedChange = { checked ->
                        onUpdateSettings { it.copy(keywordVibrationEnabled = checked) }
                    },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.Black,
                        checkedTrackColor = AccentOrange,
                        uncheckedThumbColor = TextMuted,
                        uncheckedTrackColor = CardDark
                    )
                )
            }
        },
        onAdd = { w ->
            onUpdateSettings {
                it.copy(keywordNotifications = (it.keywordNotifications + w).distinct())
            }
        },
        onRemove = { w ->
            onUpdateSettings {
                it.copy(keywordNotifications = it.keywordNotifications.filterNot { item -> item == w })
            }
        },
        onDismiss = onDismiss
    )
}

@Composable
fun AutoResponseManageDialog(
    settings: SaverlySettingsState,
    onUpdateSettings: ((SaverlySettingsState) -> SaverlySettingsState) -> Unit,
    onDismiss: () -> Unit
) {
    var triggerInput by remember { mutableStateOf("") }
    var replyInput by remember { mutableStateOf("") }
    var startTimeInput by remember {
        mutableStateOf(formatHourMinute(settings.autoResponseStartHour, settings.autoResponseStartMinute))
    }
    var endTimeInput by remember {
        mutableStateOf(formatHourMinute(settings.autoResponseEndHour, settings.autoResponseEndMinute))
    }
    var timeError by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CardDark,
        title = { Text("Auto Response", color = Color.White, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Jam Aktif (HH:mm)",
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    color = TextMuted
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = startTimeInput,
                        onValueChange = {
                            startTimeInput = it.take(5)
                            timeError = null
                        },
                        singleLine = true,
                        label = { Text("Mulai", fontSize = 11.sp) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color.White,
                            unfocusedBorderColor = CardBorder,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = endTimeInput,
                        onValueChange = {
                            endTimeInput = it.take(5)
                            timeError = null
                        },
                        singleLine = true,
                        label = { Text("Selesai", fontSize = 11.sp) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color.White,
                            unfocusedBorderColor = CardBorder,
                            focusedTextColor = Color.White,
                            unfocusedTextColor = Color.White
                        ),
                        modifier = Modifier.weight(1f)
                    )
                }

                if (timeError != null) {
                    Text(text = timeError!!, color = DangerRed, fontSize = 11.sp)
                }

                OutlinedTextField(
                    value = triggerInput,
                    onValueChange = { triggerInput = it },
                    singleLine = true,
                    placeholder = { Text("Kata pemicu (mis. P)", color = TextMuted, fontSize = 12.sp) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = Color.White,
                        unfocusedBorderColor = CardBorder,
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = replyInput,
                    onValueChange = { replyInput = it },
                    placeholder = {
                        Text(
                            "Balasan (mis. Maaf lagi sibuk, nanti dibalas ya)",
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

                Button(
                    onClick = {
                        val t = triggerInput.trim()
                        val r = replyInput.trim()
                        if (t.isNotEmpty() && r.isNotEmpty()) {
                            val newRule = AutoResponseRule(
                                id = "${System.currentTimeMillis()}_${t.hashCode()}",
                                trigger = t,
                                replyText = r
                            )
                            onUpdateSettings {
                                it.copy(autoResponseRules = it.autoResponseRules + newRule)
                            }
                            triggerInput = ""
                            replyInput = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color.White,
                        contentColor = Color.Black
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Tambah Aturan Balasan", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }

                if (settings.autoResponseRules.isEmpty()) {
                    Text(
                        text = "Belum ada aturan balasan otomatis.",
                        color = TextMuted,
                        fontSize = 12.sp
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 170.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(settings.autoResponseRules, key = { it.id }) { rule ->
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
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Pemicu: ${rule.trigger}",
                                        color = AccentOrange,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Text(
                                        text = rule.replyText,
                                        color = Color.White,
                                        fontSize = 12.sp
                                    )
                                }
                                Text(
                                    text = "Hapus",
                                    color = DangerRed,
                                    fontSize = 11.sp,
                                    modifier = Modifier.clickable {
                                        onUpdateSettings {
                                            it.copy(
                                                autoResponseRules = it.autoResponseRules.filterNot { item -> item.id == rule.id }
                                            )
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val startParsed = parseHourMinute(startTimeInput)
                    val endParsed = parseHourMinute(endTimeInput)
                    if (startParsed == null || endParsed == null) {
                        timeError = "Format jam harus HH:mm (contoh 08:00)."
                        return@Button
                    }
                    onUpdateSettings {
                        it.copy(
                            autoResponseStartHour = startParsed.first,
                            autoResponseStartMinute = startParsed.second,
                            autoResponseEndHour = endParsed.first,
                            autoResponseEndMinute = endParsed.second
                        )
                    }
                    onDismiss()
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color.White,
                    contentColor = Color.Black
                )
            ) {
                Text("Simpan")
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
fun AutoSvLogsDialog(
    autoSvEnabled: Boolean,
    logs: List<ActivityLogEntity>,
    onScanNow: () -> Unit,
    onDismiss: () -> Unit
) {
    val timeFmt = remember { SimpleDateFormat("dd MMM, HH:mm", Locale.forLanguageTag("id-ID")) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CardDark,
        title = { Text("Auto SV (Status Saver)", color = Color.White, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (autoSvEnabled) {
                        "Aktif — status foto & video WhatsApp yang dilihat otomatis disimpan secara lokal tanpa ketahuan."
                    } else {
                        "Nonaktif — nyalakan tombol Auto SV untuk menyimpan status yang terlihat secara otomatis."
                    },
                    color = if (autoSvEnabled) SuccessGreen else TextMuted,
                    fontSize = 12.sp
                )

                Button(
                    onClick = onScanNow,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color.White,
                        contentColor = Color.Black
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Pindai & Simpan Status Sekarang", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }

                Text(
                    text = "LOG STATUS TERSIMPAN (${logs.size})",
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    color = TextMuted
                )

                if (logs.isEmpty()) {
                    Text(
                        text = "Belum ada status yang tersimpan oleh Auto SV.",
                        color = TextMuted,
                        fontSize = 12.sp
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 200.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        items(logs, key = { it.id }) { log ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(BgBlack)
                                    .border(1.dp, CardBorder, RoundedCornerShape(10.dp))
                                    .padding(horizontal = 12.dp, vertical = 8.dp)
                            ) {
                                Text(log.detail, color = Color.White, fontSize = 12.sp)
                                Text(
                                    text = timeFmt.format(Date(log.timestamp)),
                                    color = TextMuted,
                                    fontSize = 10.sp,
                                    fontFamily = FontFamily.Monospace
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
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color.White,
                    contentColor = Color.Black
                )
            ) {
                Text("Tutup")
            }
        }
    )
}

fun formatHourMinute(hour: Int, minute: Int): String {
    return String.format(Locale.US, "%02d:%02d", hour.coerceIn(0, 23), minute.coerceIn(0, 59))
}

private fun parseHourMinute(raw: String): Pair<Int, Int>? {
    val parts = raw.trim().split(":")
    if (parts.size != 2) return null
    val h = parts[0].toIntOrNull() ?: return null
    val m = parts[1].toIntOrNull() ?: return null
    if (h !in 0..23 || m !in 0..59) return null
    return h to m
}
