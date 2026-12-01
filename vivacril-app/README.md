# Vivacril Tintas — app Android (Capacitor)

Catálogo de produtos, calculadora de rendimento, tira-dúvidas técnico e orçamento via WhatsApp,
com Modo Gestor para cadastrar novas tintas (dados salvos no aparelho via `localStorage`).

- **APK pronto:** `dist/vivacril-tintas-v1.0.apk` (assinado com a chave de *debug*; instala com "fontes desconhecidas" ativado).
- **Versão 1.2** · **Pacote:** `com.vivacril.app` · minSdk 22 (Android 5.1) · targetSdk 34
- **Código do app:** `www/index.html` (tudo em um arquivo, sem dependências de rede).

## Compilar
Requer Node 18+, **JDK 17** e Android SDK (platform 34 + build-tools 34.0.0, `ANDROID_HOME` definido).

```bash
npm install
npx cap sync android          # copia www/ para o projeto Android
cd android && ./gradlew assembleDebug
# saída: android/app/build/outputs/apk/debug/app-debug.apk
```

Depois de editar `www/index.html`, rode `npx cap sync android` antes de recompilar.

## Ícone e splash
Usa a marca das três faixas e o logotipo oficial. Para trocar a arte, veja `assets/LEIAME.txt` (`assets/regenerar-icones.sh`).

## Publicação / versão de produção
O APK acima é de *debug*. Para distribuir (ou publicar na Play Store) gere um build `release`
assinado com uma chave própria e guarde essa chave: sem ela não é possível lançar atualizações.

## Origem dos números do catálogo (consulta em 01/12/2026)
Rendimentos, consumos, embalagens e cores de `www/produtos.js` vêm do site da Vivacril, não do handoff inicial:
- **Páginas de produto:** `tintasvivacril.com/<produto>/` (ex.: `cimento-queimado`, `latex-acrilico-fosco`, `fundo-primer-acrilico-1`).
- **Catálogo de cores (PDF):** `tintasvivacril.com/wp-content/uploads/2024/02/CATALAGO-novo_compressed.pdf`. Os hexadecimais são a média de uma
  área de cada amostra do PDF (Látex, Piso, Cimento Queimado, revestimentos acrílicos, Arenatto Dubai e Perolizado).
- **Cálculo:** `perPackCoat` (m² por embalagem **por demão**), `kgPerM2` (consumo em kg/m², sem demãos) e `perPack` (m² por embalagem, "até" → mínimo).
- **Sem dado publicado:** Tinta Térmica Refletiva, Tinta Emborrachada e Resina Acrílica Hidrofugante têm `calc: null`; o app não estima e
  encaminha para a equipe técnica. Quando a Vivacril publicar o rendimento, basta preencher `calc` em `produtos.js`.
- Tintas cadastradas no Modo Gestor ficam em `vivacril_custom_products` (separadas do catálogo oficial); catálogos salvos pelas versões 1.0/1.1 são migrados automaticamente.
