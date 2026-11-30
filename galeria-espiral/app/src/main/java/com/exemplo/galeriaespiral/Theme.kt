package com.exemplo.galeriaespiral

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Accent = Color(0xFF8AB4F8)
val Muted = Color(0xFF9AA0A6)
val Panel = Color(0xFF141414)
val BarColor = Color(0xFF0A0A0A)

private val GaleriaColors = darkColorScheme(
    primary = Accent,
    onPrimary = Color(0xFF062E6F),
    secondaryContainer = Color(0xFF2B3F63),
    onSecondaryContainer = Color(0xFFD6E3FF),
    background = Color.Black,
    onBackground = Color.White,
    surface = Color(0xFF121212),
    onSurface = Color.White,
    surfaceVariant = Color(0xFF1E1F23),
    onSurfaceVariant = Color(0xFFC4C7CC),
    surfaceContainer = Color(0xFF1F2024),
    surfaceContainerHigh = Color(0xFF1F2024),
    outline = Color(0xFF3A3D42)
)

@Composable
fun GaleriaTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = GaleriaColors, content = content)
}
