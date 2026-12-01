> **Nota (layout novo):** esta é a versão Android **nativa** (Kotlin). O app multiplataforma (Android + iPhone + PWA) está na
> raiz do projeto (`../README.md`). O modelo, o catálogo, as texturas e os shaders agora ficam em `../shared/` e são lidos
> daqui via `sourceSets` do Gradle. Compile com `cd nativo-android && ./gradlew assembleDebug`.

# Vivacril Teste de Cor

App Android nativo para **testar a cor de tintas e texturas da Vivacril na própria parede**, com a câmera ao vivo.
Construído a partir do *Handoff Teste de cor*. Pacote `com.vivacril.testedecor`, minSdk 29 (Android 10+).

## O que ele faz
- **Câmera ao vivo** pintando só a parede (modelo de segmentação on-device), preservando sombras e microtextura.
- **Comparação instantânea**: Cortina deslizante (padrão), Tela cheia (segure para ver o original) e Lado a lado.
- **Toque na parede** para pintar apenas aquela parede; "Todas as paredes" desfaz.
- **Foto com captura dupla sincronizada**: *Original* e *Pintada* saem do mesmo frame (um único evento da GPU) e são
  salvas em `Pictures/Vivacril Teste de Cor` com EXIF (linha/cor). Abre a revisão na hora.
- **Revisão**: troca de cor/linha na foto parada, cortina Antes/Depois, **pincel Apagar/Restaurar**, salvar nova cor,
  salvar montagem Antes/Depois, **orçamento no WhatsApp (16) 99301-8137** (já na conversa, com imagem e texto) ou e-mail.
- **Luz natural** (botão no topo): usa **data/hora**, **localização** e **giroscópio/bússola** para calcular a posição do
  sol (azimute e elevação, algoritmo NOAA, erro < 0,5° contra a biblioteca pysolar), para onde a câmera aponta (norte
  verdadeiro, com declinação magnética), para onde a parede à frente está voltada e o **ângulo com que o sol incide**
  nela. A linha ☀ no topo mostra isso ao vivo. Ligando "Aplicar luz natural", a cor simulada ganha a temperatura de cor
  típica daquela elevação do sol (~2000 K no horizonte, ~6500 K alto) e um ajuste de intensidade conforme o sol bate ou
  não na parede. O controle deslizante **simula outro horário do dia** (veja a parede de manhã vs. fim de tarde).
  O giroscópio também aumenta o peso do quadro atual na máscara quando o celular gira rápido.
- **Calibrar luz** com folha A4 branca (ajusta cor da luz e intensidade) e aviso de brilho baixo / Luz Noturna.
- **Catálogo**: 10 linhas do handoff, 142 cores distintas reais do catálogo do site, LRV por cor, acabamentos (liso, cimento,
  pedra, perolizado, grafiato, rústica) com texturas.

## Como compilar
```bash
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ANDROID_HOME=/root/android-sdk
./gradlew testDebugUnitTest assembleDebug     # APK em app/build/outputs/apk/debug/
```
Regenerar ícone: `python3 tools/gen_icon.py`. Regenerar catálogo / texturas: `node tools/gen_catalog.cjs` (lê `../vivacril-app/www/produtos.js`) e `python3 tools/gen_textures.py`.

## Desvios deliberados em relação ao handoff (e por quê)
| Handoff | Aqui | Motivo |
|---|---|---|
| Jetpack Compose | Views programáticas | Menos dependências/risco de build sem poder rodar em aparelho; UI simples. |
| `SurfaceTexture` OES + Preview | CameraX `ImageAnalysis` RGBA como textura 2D | O **mesmo** frame alimenta tela, máscara e captura: zero drift garantido por construção. Custo: captura em ~1440×1080 (1,5 MP), não 4K. |
| ARCore `LightEstimate` | Não usado | Exigiria sessão ARCore separada da CameraX e Google Play Services for AR. A câmera já entrega imagem com balanço de branco; a luz vem da luminância da parede ou da **calibração com folha branca**. |
| GPU Delegate (LiteRT) | CPU + XNNPACK (4 threads) | O modelo tem `argmax` fundido, que o delegate de GPU não executa; CPU é previsível. Medido ~70 ms/inferência numa CPU de servidor. |
| Probabilidade contínua `P(wall)` | Mapa de classes + suavização | O único modelo ADE20K em TFLite achado (32 classes, `argmax` no grafo) só devolve a classe. Suavizado por caixa 5×5, EMA 70/30 e filtro bilateral guiado pela imagem no shader. |
| Cores iniciais do handoff | Cores reais do site | Mesmo critério do app Vivacril Tintas. Térmica e Emborrachada não têm cores no site: ficam as do handoff. LRV = luminância Y×100 do hex. |
| `WRITE_EXTERNAL_STORAGE` ≤ Android 9 | minSdk 29 | Scoped Storage em todos os aparelhos suportados. |

## Modelo de segmentação
`assets/models/wall_segmenter_ade20k_int8.tflite` — DeepLabV3+ MobileNetEdgeTPUv2-XS (Google, Apache 2.0), cópia
quantizada distribuída pela NXP (`nxp/deeplabv3-ade20k-imx`). 512×512 int8 → mapa de classes; **classe 1 = parede**
(conferido rodando o modelo numa foto de quarto). Detalhes em `NOTICE.txt` na mesma pasta.

## Luz natural: o que é exato e o que é estimativa
- **Exato (calculado)**: posição do sol para a data, hora e local do aparelho.
- **Medido com erro**: para onde a câmera aponta. A bússola de celular costuma errar 5–15° e piora perto de metal/ímãs;
  o app avisa quando o sensor reporta baixa precisão. Localização aproximada basta (100 km ≈ 1° no sol).
- **Estimado (heurística)**: quanto dessa luz chega à parede e com que cor. Assume parede vertical à frente da câmera
  (câmera quase na horizontal) e **não conhece janelas, cortinas, nuvens nem sombras de prédios**. Por isso o efeito é
  moderado (cor da luz aplicada pela metade, porque a câmera já faz balanço de branco) e é opcional. A calibração com
  folha branca, se feita, tem prioridade sobre a luz natural estimada.
- Privacidade: localização e sensores são usados só no aparelho; nada é enviado.
- Permissões novas: localização aproximada/precisa (opcional; sem ela o resto do app funciona).

## Limites conhecidos (leia antes de prometer fidelidade)
- **Não foi testado em aparelho nem emulador** (o ambiente de build não tem KVM). Validado: compilação, 25 testes
  unitários (cor, máscara, seleção de parede, rotação/crop, troca de frames, catálogo) e o **shader real** rodado em
  WebGL2 (mesmo GLSL ES 3.00) sobre uma foto com a máscara real do modelo, nas 4 rotações. Câmera, desempenho (FPS),
  MediaStore e o envio por WhatsApp **precisam ser conferidos num celular**.
- O modelo é pequeno: pode vazar tinta em objetos claros junto à parede (ex.: lençol branco) ou perder trechos. É para
  isso que existem o toque-na-parede e o pincel.
- A cor na tela depende do brilho/calibração do display; o resultado é uma **simulação**, não substitui a amostra física.
- Exposição/sombra do cômodo é uma estimativa (parede média ≈ luz neutra). A calibração com folha branca melhora.
- APK debug, assinatura de debug. Para publicar é preciso keystore de release (`assembleRelease`).
