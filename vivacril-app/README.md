# Vivacril Tintas — app Android (Capacitor)

Catálogo de produtos, calculadora de rendimento, tira-dúvidas técnico e orçamento via WhatsApp,
com Modo Gestor para cadastrar novas tintas (dados salvos no aparelho via `localStorage`).

- **APK pronto:** `dist/vivacril-tintas-v1.0.apk` (assinado com a chave de *debug*; instala com "fontes desconhecidas" ativado).
- **Pacote:** `com.vivacril.app` · minSdk 22 (Android 5.1) · targetSdk 34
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
