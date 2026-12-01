# Vivacril Teste de Cor — resumo para sessões do Claude

App Android nativo (Kotlin, `com.vivacril.testedecor`): aponta a câmera para uma parede e mostra, ao vivo, como
ficará uma tinta/textura da Vivacril, com comparação Antes/Depois e captura dupla do MESMO frame.
Handoff original: seções 1–8 do documento "Handoff Teste de cor". Contato: WhatsApp (16) 99301-8137, vendas@amx.ind.br.

## Arquitetura (1 passada de GPU, 1 frame = tela + máscara + captura)
```
CameraX ImageAnalysis (RGBA 4:3, ~1440x1080)
  └ LiveAnalyzer ── copia p/ FrameExchange (3 buffers diretos) ──► WallGLRenderer (GLES 3.0, sob demanda)
       └ a cada ~60 ms: miniatura 512x512 em pé ► WallSegmenter (LiteRT, CPU) ► MaskPipeline ► renderer.setMask
WallGLRenderer: wall_paint_frag.glsl = linear/Oklab + LRV + sombra/textura da parede + acabamento + comparação
DualFrameCapturer: UM evento GL renderiza Original e Pintada em FBOs, da mesma textura e máscara (zero drift)
ReviewScreen: foto congelada; troca de cor, cortina, pincel, salvar (MediaStore+EXIF), WhatsApp/e-mail
```
Luz natural: `astro/` (SolarPosition NOAA, NaturalLight, CameraPose: puros e testados contra pysolar) + `sensors/`
(OrientationSensor = rotation vector + giroscópio, LocationProvider sem Play Services, NaturalLightController).
O shader recebe `Daylight` (tint + exposureScale) via `renderer.daylight`; calibração por folha branca tem prioridade.
Pacotes: `camera/` `segmentation/` `renderer/` `color/` `data/` `storage/` `ui/`. Lógica pura (testável na JVM):
`ColorScience`, `WhiteCardCalibrator`, `MaskPipeline`, `WallRegionSelector`, `FrameGeometry`, `FrameExchange`, `CatalogRepository`.

## Regras
- UI cromaticamente neutra (HUD `#18181B` 78%, texto branco); cor de marca só em botões primários. Alvos de toque ≥ 48dp.
- Rotação: `uRotation` (0..3 × 90° horário = `rotationDegrees`); máscara e padrões vivem no espaço "em pé". `FrameGeometry` espelha o shader.
- Classe de parede do modelo = 1 (ADE20K 32 classes). Saída é mapa de classes (duro): suavizado por caixa 5x5 + EMA 70/30 + filtro bilateral no shader.
- Catálogo: `assets/catalog/vivacril_catalog.json` (gerado por `tools/gen_catalog.js`). LRV = luminância do hex ×100.
- Arquivos < 300 linhas; mexer em um módulo por vez; validar com `./gradlew testDebugUnitTest assembleDebug`.

## Build
`JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ANDROID_HOME=/root/android-sdk ./gradlew assembleDebug` (JDK 17 obrigatório; Gradle 8.2.1).
