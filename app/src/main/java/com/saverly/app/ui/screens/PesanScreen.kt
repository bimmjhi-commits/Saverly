package com.saverly.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saverly.app.data.SavedMessageEntity
import com.saverly.app.ui.theme.AccentOrange
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardBorder
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.DangerRed
import com.saverly.app.ui.theme.TextMuted
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private enum class MessageFilter(val label: String) {
    ALL("Semua"),
    DELETED("Dihapus"),
    PINNED("Disematkan")
}

@Composable
fun PesanScreen(
    messages: List<SavedMessageEntity>,
    highlightedWords: List<String>,
    onTogglePin: (Long, Boolean) -> Unit,
    onDeleteMessage: (Long) -> Unit,
    onShowToast: (String) -> Unit
) {
    val context = LocalContext.current
    var query by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(MessageFilter.ALL) }

    val filtered = remember(messages, query, filter) {
        messages.filter { msg ->
            val matchesFilter = when (filter) {
                MessageFilter.ALL -> true
                MessageFilter.DELETED -> msg.isDeleted
                MessageFilter.PINNED -> msg.isPinned
            }
            val q = query.trim()
            val matchesQuery = q.isEmpty() ||
                msg.sender.contains(q, ignoreCase = true) ||
                msg.conversationTitle.contains(q, ignoreCase = true) ||
                msg.text.contains(q, ignoreCase = true)
            matchesFilter && matchesQuery
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Pesan",
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
            if (messages.isNotEmpty()) {
                IconButton(
                    onClick = { exportMessagesAsTxt(context, filtered) },
                    modifier = Modifier
                        .size(38.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(CardDark)
                        .border(1.dp, CardBorder, RoundedCornerShape(10.dp))
                ) {
                    Icon(
                        imageVector = Icons.Default.Share,
                        contentDescription = "Ekspor pesan",
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            singleLine = true,
            leadingIcon = {
                Icon(
                    imageVector = Icons.Default.Search,
                    contentDescription = null,
                    tint = TextMuted
                )
            },
            placeholder = { Text("Cari pengirim atau isi pesan...", color = TextMuted, fontSize = 13.sp) },
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = Color.White,
                unfocusedBorderColor = CardBorder,
                focusedTextColor = Color.White,
                unfocusedTextColor = Color.White,
                focusedContainerColor = CardDark,
                unfocusedContainerColor = CardDark
            ),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            MessageFilter.entries.forEach { tab ->
                val active = filter == tab
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) Color.White else CardDark)
                        .border(1.dp, if (active) Color.White else CardBorder, RoundedCornerShape(10.dp))
                        .clickable { filter = tab }
                        .padding(vertical = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = tab.label,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) Color.Black else TextMuted
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clip(RoundedCornerShape(16.dp))
                    .background(CardDark)
                    .border(1.dp, CardBorder, RoundedCornerShape(16.dp))
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "Belum ada pesan tersimpan",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Pesan WhatsApp yang masuk setelah Akses Notifikasi diaktifkan akan otomatis tersimpan di Room Database secara offline.",
                        fontSize = 12.sp,
                        color = TextMuted
                    )
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(filtered, key = { it.id }) { msg ->
                    MessageRowCard(
                        msg = msg,
                        highlightedWords = highlightedWords,
                        onCopy = {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("SAVERLY", msg.text))
                            onShowToast("Pesan disalin ke clipboard")
                        },
                        onTogglePin = { onTogglePin(msg.id, !msg.isPinned) },
                        onDelete = { onDeleteMessage(msg.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun MessageRowCard(
    msg: SavedMessageEntity,
    highlightedWords: List<String>,
    onCopy: () -> Unit,
    onTogglePin: () -> Unit,
    onDelete: () -> Unit
) {
    val timeStr = remember(msg.timestamp) {
        SimpleDateFormat("dd MMM HH:mm", Locale.getDefault()).format(Date(msg.timestamp))
    }
    val sourceLabel = if (msg.packageName == "com.whatsapp.w4b") "WA Business" else "WhatsApp"

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(CardDark)
            .border(
                1.dp,
                if (msg.isDeleted) DangerRed.copy(alpha = 0.5f) else CardBorder,
                RoundedCornerShape(14.dp)
            )
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = msg.sender,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                Text(
                    text = "$sourceLabel • $timeStr",
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    color = TextMuted
                )
            }

            if (msg.isDeleted) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(DangerRed.copy(alpha = 0.16f))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = "DIHAPUS",
                        fontSize = 9.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        color = DangerRed
                    )
                }
            }
        }

        HighlightedMessageText(text = msg.text, keywords = highlightedWords)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End
        ) {
            IconButton(onClick = onCopy, modifier = Modifier.size(32.dp)) {
                Icon(
                    imageVector = Icons.Default.ContentCopy,
                    contentDescription = "Salin",
                    tint = TextMuted,
                    modifier = Modifier.size(16.dp)
                )
            }
            IconButton(onClick = onTogglePin, modifier = Modifier.size(32.dp)) {
                Icon(
                    imageVector = Icons.Default.PushPin,
                    contentDescription = "Sematkan",
                    tint = if (msg.isPinned) AccentOrange else TextMuted,
                    modifier = Modifier.size(16.dp)
                )
            }
            IconButton(onClick = onDelete, modifier = Modifier.size(32.dp)) {
                Icon(
                    imageVector = Icons.Default.DeleteOutline,
                    contentDescription = "Hapus",
                    tint = DangerRed,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}

@Composable
private fun HighlightedMessageText(text: String, keywords: List<String>) {
    val activeKeywords = keywords.filter { it.isNotBlank() }
    if (activeKeywords.isEmpty()) {
        Text(text = text, fontSize = 13.sp, color = Color.White, lineHeight = 19.sp)
        return
    }

    val annotated = buildAnnotatedString {
        var idx = 0
        val lowerText = text.lowercase(Locale.ROOT)
        while (idx < text.length) {
            var bestStart = -1
            var bestLen = 0
            for (kw in activeKeywords) {
                val found = lowerText.indexOf(kw.lowercase(Locale.ROOT), startIndex = idx)
                if (found != -1 && (bestStart == -1 || found < bestStart)) {
                    bestStart = found
                    bestLen = kw.length
                }
            }
            if (bestStart == -1) {
                append(text.substring(idx))
                break
            }
            if (bestStart > idx) {
                append(text.substring(idx, bestStart))
            }
            withStyle(
                SpanStyle(
                    color = AccentOrange,
                    fontWeight = FontWeight.Bold,
                    background = AccentOrange.copy(alpha = 0.18f)
                )
            ) {
                append(text.substring(bestStart, bestStart + bestLen))
            }
            idx = bestStart + bestLen
        }
    }
    Text(text = annotated, fontSize = 13.sp, color = Color.White, lineHeight = 19.sp)
}

private fun exportMessagesAsTxt(context: Context, list: List<SavedMessageEntity>) {
    val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
    val content = buildString {
        appendLine("SAVERLY - Ekspor Pesan Tersimpan")
        appendLine("Total: ${list.size} pesan")
        appendLine("====================================")
        for (m in list) {
            val flag = if (m.isDeleted) " [DIHAPUS]" else ""
            appendLine("[${fmt.format(Date(m.timestamp))}] ${m.sender}$flag: ${m.text}")
        }
    }
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, "Ekspor Pesan SAVERLY")
        putExtra(Intent.EXTRA_TEXT, content)
    }
    context.startActivity(Intent.createChooser(intent, "Ekspor Pesan SAVERLY"))
}
