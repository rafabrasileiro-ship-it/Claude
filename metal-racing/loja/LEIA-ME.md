# Publicar na Play Store

| Arquivo | Uso |
|---|---|
| `icone-512.png` | Ícone da ficha (512×512) |
| `destaque-1024x500.png` | Imagem de destaque |
| `telas/` | Oito capturas de tela (1920×1080), na ordem sugerida |
| `video.mp4` | Cenas da corrida (1280×720, sem som). A ficha da loja pede o vídeo publicado no YouTube |
| `descricao-pt.md`, `descricao-en.md` | Título, descrições e novidades |
| `privacidade.md` | Minuta da política. Precisa estar numa página pública |

## Antes de enviar

1. **Direitos autorais.** Trocar músicas e narração. Rever nomes e formas de veículos reais (Opala, Maverick, F-14, Guarani, Tatra e outros).
2. **Nome do pacote.** `com.rafa.metalracing` não pode mudar depois da primeira publicação.
3. **Chave de envio.** A Play Store recusa pacote assinado com a chave de testes. Crie a sua, guarde fora do repositório e faça cópia:
   ```
   keytool -genkeypair -keystore metal-envio.jks -alias metal -keyalg RSA -keysize 2048 -validity 10000
   ```
4. **Pacote AAB.** Com a mesma senha para a chave e para o arquivo:
   ```
   export METAL_KEYSTORE=/caminho/metal-envio.jks METAL_STORE_PASS=sua-senha
   ./gradlew bundleRelease
   ```
   O arquivo sai em `app/build/outputs/bundle/release/app-release.aab`.
5. **Número da versão.** Cada envio precisa de um número maior em `version.properties`.

## Respostas do formulário

- **Anúncios:** não.
- **Compras no app:** não.
- **Segurança dos dados:** nada é coletado pelo desenvolvedor. O nome digitado e os comandos vão aos outros jogadores só durante a partida em rede.
- **Classificação de conteúdo:** jogo de corrida, violência fantasiosa contra veículos, sem sangue. Há interação entre usuários (multiplayer), sem conversa por texto ou voz.
- **Público-alvo:** 13 anos ou mais.
- **Permissões:** internet e rede (multiplayer) e vibração.

Contas pessoais novas precisam de um teste fechado com testadores por alguns dias antes da produção. A Play Console mostra o número exigido.
