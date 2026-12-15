// Configuração padrão do Expo (babel-preset-expo já cuida do expo-router,
// do Reanimated 4 e do React Native 0.88+).
module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'],
  }
}
