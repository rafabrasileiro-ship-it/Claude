# Bibliotecas embutidas
`public/vendor/` contém three.js 0.170 (MIT), reduzido ao que o jogo usa, e qrcode-generator (MIT). Para gerar de novo, numa pasta qualquer:

```
npm i three@0.170 esbuild qrcode-generator
cp <repo>/combate/tools/three-entry.js .
npx esbuild three-entry.js --bundle --minify --format=iife --global-name=THREE --target=chrome80 --legal-comments=inline --outfile=three.js
```
