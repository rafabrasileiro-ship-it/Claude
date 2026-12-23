// As falas gravadas são Ogg/Opus (Android e web): o Metro precisa conhecer a extensão. No iPhone são .m4a (npm run audio:ios).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
if (!config.resolver.assetExts.includes('ogg')) config.resolver.assetExts.push('ogg');

module.exports = config;
