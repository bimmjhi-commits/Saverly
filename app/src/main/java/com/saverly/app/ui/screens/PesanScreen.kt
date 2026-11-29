package com.saverly.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.saverly.app.data.SavedMessageEntity
import com.saverly.app.ui.theme.AccentOrange
import com.saverly.app.ui.theme.BgBlack
import com.saverly.app.ui.theme.CardDark
import com.saverly.app.ui.theme.DangerRed
import com.saverly.app.ui.theme.TextMuted
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

private enum class MessageFilter(val label: String) {
    ALL("Semua"),
    DELETED("Dihapus")
}

private data class ConversationCardModel(
    val key: String,
    val title: String,
    val latestMessage: SavedMessageEntity,
    val messageCount: Int,
    val messages: List<SavedMessageEntity>
)

private val CardSurfaceDark = Color(0xFF1E1E1E)
private val CardOutlineThin = Color(0xFF2E2E2E)
private val PillInactiveDark = Color(0xFF2A2A2A)
private val PreviewGray = Color(0xFFAAAAAA)
private val CountGray = Color(0xFF888888)

private val AvatarPalette = listOf(
    Color(0xFF7C3AED), // Purple
    Color(0xFFEAB308), // Yellow/Amber
    Color(0xFF2563EB), // Blue
    Color(0xFF10B981), // Emerald
    Color(0xFFE11D48), // Rose
    Color(0xFFEA580C), // Orange
    Color(0xFF0891B2)  // Cyan
)

@Composable
fun PesanScreen(
    messages: List<SavedMessageEntity>,
    highlightedWords: List<String>,
    onTogglePin: (Long, Boolean) -> Unit,
    onDeleteMessage: (Long) -> Unit,
    onShowToast: (String) -> Unit
) {
    val context = LocalContext.current
    var filter by remember { mutableStateOf(MessageFilter.ALL) }
    var selectedConversationKey by remember { mutableStateOf<String?>(null) }

    val filteredMessages = remember(messages, filter) {
        when (filter) {
            MessageFilter.ALL -> messages
            MessageFilter.DELETED -> messages.filter { it.isDeleted }
        }
    }

    val conversations = remember(filteredMessages) {
        filteredMessages
            .groupBy { msg ->
                val conv = msg.conversationTitle.ifBlank { msg.sender }
                "${msg.packageName}::$conv"
            }
            .map { (key, group) ->
                val sorted = group.sortedByDescending { it.timestamp }
                val latest = sorted.first()
                val title = if (latest.isGroup && latest.conversationTitle.isNotBlank()) {
                    latest.conversationTitle
                } else {
                    latest.sender
                }
                ConversationCardModel(
                    key = key,
                    title = title,
                    latestMessage = latest,
                    messageCount = sorted.size,
                    messages = sorted
                )
            }
            .sortedByDescending { it.latestMessage.timestamp }
    }

    val selectedConversation = remember(conversations, selectedConversationKey) {
        conversations.firstOrNull { it.key == selectedConversationKey }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(BgBlack)
    ) {
        // Subtle dot-grid background pattern on #0A0A0A
        Canvas(modifier = Modifier.fillMaxSize()) {
            val spacing = 18.dp.toPx()
            val dotRadius = 1.dp.toPx()
            val dotColor = Color.White.copy(alpha = 0.08f)
            var y = spacing / 2f
            while (y < size.height) {
                var x = spacing / 2f
                while (x < size.width) {
                    drawCircle(
                        color = dotColor,
                        radius = dotRadius,
                        center = Offset(x, y)
                    )
                    x += spacing
                }
                y += spacing
            }
        }

        Column(modifier = Modifier.fillMaxSize()) {
            // Top horizontal pill tabs: Semua & Dihapus
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                MessageFilter.entries.forEach { tab ->
                    val active = filter == tab
                    Box(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(if (active) Color.White else PillInactiveDark)
                            .clickable { filter = tab }
                            .padding(horizontal = 20.dp, vertical = 9.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = tab.label,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (active) Color.Black else Color.White
                        )
                    }
                }
            }

            if (conversations.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Belum ada pesan",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        color = PreviewGray
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 12.dp)
                ) {
                    items(conversations, key = { it.key }) { conv ->
                        WhatsAppConversationCard(
                            conversation = conv,
                            onClick = { selectedConversationKey = conv.key }
                        )
                    }
                }
            }
        }
    }

    selectedConversation?.let { conv ->
        ConversationDetailDialog(
            conversation = conv,
            highlightedWords = highlightedWords,
            onDismiss = { selectedConversationKey = null },
            onCopy = { text ->
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("SAVERLY", text))
                onShowToast("Pesan disalin ke clipboard")
            },
            onTogglePin = onTogglePin,
            onDeleteMessage = onDeleteMessage
        )
    }
}

@Composable
private fun WhatsAppConversationCard(
    conversation: ConversationCardModel,
    onClick: () -> Unit
) {
    val latest = conversation.latestMessage
    val isMedia = remember(latest.text) { isMediaPreviewText(latest.text) }
    val previewText = if (isMedia) "Mengirim foto" else latest.text
    val formattedDate = remember(latest.timestamp) {
        SimpleDateFormat("dd MMM, HH:mm", Locale.forLanguageTag("id-ID"))
            .format(Date(latest.timestamp))
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(CardSurfaceDark)
            .border(1.dp, CardOutlineThin, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(12.dp),
        verticalAlignment = Alignment.Top
    ) {
        // KOLOM KIRI: Foto profil bulat 52dp x 52dp
        AvatarCircle(name = conversation.title)

        // KOLOM TENGAH: flex 1 (Nama, Preview, Jumlah pesan)
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 12.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Text(
                text = conversation.title,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                if (isMedia) {
                    Icon(
                        imageVector = Icons.Default.PhotoCamera,
                        contentDescription = null,
                        tint = PreviewGray,
                        modifier = Modifier.size(14.dp)
                    )
                }
                Text(
                    text = previewText,
                    fontSize = 14.sp,
                    color = PreviewGray,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Text(
                text = "${conversation.messageCount} pesan",
                fontSize = 12.sp,
                color = CountGray,
                maxLines = 1
            )
        }

        // KOLOM KANAN: width 85dp, align top, tanggal + jam "18 Nov, 22:29"
        Box(
            modifier = Modifier.width(85.dp),
            contentAlignment = Alignment.TopEnd
        ) {
            Text(
                text = formattedDate,
                fontSize = 12.sp,
                color = PreviewGray,
                textAlign = TextAlign.End,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun AvatarCircle(name: String) {
    val context = LocalContext.current
    val cleanName = name.trim()
    val initial = cleanName.firstOrNull()?.uppercaseChar()?.toString() ?: "?"
    val bgColor = remember(cleanName) {
        val index = abs(cleanName.hashCode()) % AvatarPalette.size
        AvatarPalette[index]
    }
    val avatarFile = remember(cleanName) {
        val safeName = cleanName.lowercase(Locale.ROOT).hashCode().toString()
        java.io.File(context.filesDir, "avatars/$safeName.png").takeIf { it.exists() }
    }

    Box(
        modifier = Modifier
            .size(52.dp)
            .clip(CircleShape)
            .background(bgColor),
        contentAlignment = Alignment.Center
    ) {
        if (avatarFile != null) {
            coil.compose.AsyncImage(
                model = avatarFile,
                contentDescription = cleanName,
                contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Text(
                text = initial,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
        }
    }
}

private fun isMediaPreviewText(text: String): Boolean {
    val lower = text.trim().lowercase(Locale.ROOT)
    return lower.contains("📷") ||
        lower == "foto" ||
        lower == "photo" ||
        lower == "image" ||
        lower == "gambar" ||
        lower.startsWith("mengirim foto") ||
        lower.startsWith("sent a photo")
}

@Composable
private fun ConversationDetailDialog(
    conversation: ConversationCardModel,
    highlightedWords: List<String>,
    onDismiss: () -> Unit,
    onCopy: (String) -> Unit,
    onTogglePin: (Long, Boolean) -> Unit,
    onDeleteMessage: (Long) -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(BgBlack)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    AvatarCircle(name = conversation.title)
                    Column {
                        Text(
                            text = conversation.title,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${conversation.messageCount} pesan",
                            fontSize = 12.sp,
                            color = CountGray
                        )
                    }
                }

                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(CardDark)
                        .border(1.dp, CardOutlineThin, CircleShape)
                ) {
                    Icon(
                        imageVector = Icons.Default.Close,
                        contentDescription = "Tutup",
                        tint = Color.White
                    )
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(conversation.messages, key = { it.id }) { msg ->
                    val timeStr = remember(msg.timestamp) {
                        SimpleDateFormat("dd MMM, HH:mm", Locale.forLanguageTag("id-ID"))
                            .format(Date(msg.timestamp))
                    }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(CardSurfaceDark)
                            .border(
                                1.dp,
                                if (msg.isDeleted) DangerRed.copy(alpha = 0.55f) else CardOutlineThin,
                                RoundedCornerShape(14.dp)
                            )
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (msg.isGroup) msg.sender else timeStr,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = PreviewGray
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (msg.isGroup) {
                                    Text(text = timeStr, fontSize = 11.sp, color = CountGray)
                                }
                                if (msg.isDeleted) {
                                    Text(
                                        text = "DIHAPUS",
                                        fontSize = 10.sp,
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
                            IconButton(
                                onClick = { onCopy(msg.text) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.ContentCopy,
                                    contentDescription = "Salin",
                                    tint = TextMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            IconButton(
                                onClick = { onTogglePin(msg.id, !msg.isPinned) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.PushPin,
                                    contentDescription = "Sematkan",
                                    tint = if (msg.isPinned) AccentOrange else TextMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            IconButton(
                                onClick = { onDeleteMessage(msg.id) },
                                modifier = Modifier.size(32.dp)
                            ) {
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
                item {
                    Spacer(modifier = Modifier.height(8.dp))
                }
            }
        }
    }
}

@Composable
private fun HighlightedMessageText(text: String, keywords: List<String>) {
    val activeKeywords = keywords.filter { it.isNotBlank() }
    if (activeKeywords.isEmpty()) {
        Text(text = text, fontSize = 14.sp, color = Color.White, lineHeight = 20.sp)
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
    Text(text = annotated, fontSize = 14.sp, color = Color.White, lineHeight = 20.sp)
}
