package com.exemplo.galeriaespiral

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.statusBarsIgnoringVisibility
import androidx.compose.foundation.layout.systemBarsIgnoringVisibility
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

// O visualizador esconde as barras do sistema (tela cheia). A galeria, por trás, não pode se mexer com isso:
// senão a foto volta para um lugar que mudou de posição. Por isso ela reserva o espaço das barras mesmo
// quando elas estão escondidas.

/** Margens das barras do sistema, com elas visíveis ou não. */
@OptIn(ExperimentalLayoutApi::class)
val stableSystemBars: WindowInsets
    @Composable get() = WindowInsets.systemBarsIgnoringVisibility

/** Só os lados pedidos das margens estáveis. */
@Composable
fun stableSystemBars(sides: WindowInsetsSides): WindowInsets = stableSystemBars.only(sides)

/** O espaço da barra de status no topo, com ela visível ou não. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Modifier.stableStatusBarsPadding(): Modifier = windowInsetsPadding(WindowInsets.statusBarsIgnoringVisibility)
