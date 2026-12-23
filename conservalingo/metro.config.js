// As falas de cada nível são um arquivo .bin (vários clipes juntos, ver scripts/generate-audio.py): o Metro precisa conhecer a extensão.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
if (!config.resolver.assetExts.includes('bin')) config.resolver.assetExts.push('bin');

module.exports = config;
