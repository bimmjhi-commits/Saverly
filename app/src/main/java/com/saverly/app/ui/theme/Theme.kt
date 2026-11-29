package com.saverly.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val BgBlack = Color(0xFF0A0A0A)
val CardDark = Color(0xFF121212)
val CardSurface = Color(0xFF181818)
val CardBorder = Color(0xFF262626)
val TextPrimary = Color(0xFFFFFFFF)
val TextMuted = Color(0xFF888888)
val AccentOrange = Color(0xFFFF6B00)
val DangerRed = Color(0xFFEF4444)
val SuccessGreen = Color(0xFF22C55E)

private val SaverlyColorScheme = darkColorScheme(
    primary = Color.White,
    onPrimary = Color.Black,
    secondary = AccentOrange,
    onSecondary = Color.Black,
    background = BgBlack,
    onBackground = TextPrimary,
    surface = CardDark,
    onSurface = TextPrimary,
    surfaceVariant = CardSurface,
    onSurfaceVariant = TextMuted,
    outline = CardBorder,
    error = DangerRed
)

@Composable
fun SaverlyTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SaverlyColorScheme,
        content = content
    )
}
