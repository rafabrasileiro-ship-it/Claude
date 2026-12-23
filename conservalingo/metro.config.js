// As falas gravadas são Ogg/Opus (Android e web) e CAF/Opus (iPhone): o Metro precisa conhecer as duas extensões.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
for (const ext of ['ogg', 'caf']) if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);

module.exports = config;
