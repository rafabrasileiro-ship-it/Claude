package com.exemplo.galeriaespiral

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.decode.VideoFrameDecoder
import coil.memory.MemoryCache

/** Configura o Coil para mostrar também o quadro de miniatura dos vídeos. */
class GaleriaApp : Application(), ImageLoaderFactory {
    override fun newImageLoader(): ImageLoader =
        ImageLoader.Builder(this)
            .components {
                add(SystemThumbnailFetcher.Factory())   // miniaturas prontas do Android: muito mais rápido
                add(VideoFrameDecoder.Factory())        // quadro de vídeo, se o sistema não tiver miniatura
            }
            .memoryCache { MemoryCache.Builder(this).maxSizePercent(0.25).build() }
            .crossfade(true)
            .build()
}
