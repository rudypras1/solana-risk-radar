// Salin menjadi config.js hanya bila perlu. config.js diabaikan git.
// Cara aman untuk API key: jalankan `npm start` dengan COINGECKO_API_KEY di
// environment; server.mjs menyisipkan header di sisi server.
// Key yang ditaruh di file browser ini AKAN terlihat pengunjung situs.
window.RISK_RADAR_CONFIG = {
  // apiBase: '/api/coingecko', // proxy lokal (default di localhost)
  // apiBase: 'https://api.coingecko.com/api/v3', // publik keyless/demo
  // plan: 'demo', // 'demo' atau 'analyst'/'pro'
  // apiKey: '',
};
