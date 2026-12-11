// Smoke test jaringan opsional: memanggil CoinGecko publik sungguhan.
// Jalankan: npm run smoke:live   (di VM berproxy: NODE_USE_ENV_PROXY=1 npm run smoke:live)
const plan = (process.env.COINGECKO_PLAN || 'demo').toLowerCase();
const paid = ['analyst', 'lite', 'pro', 'enterprise', 'paid'].includes(plan);
const base = paid ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const headers = { accept: 'application/json' };
if (process.env.COINGECKO_API_KEY) {
  headers[paid ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
}

async function get(path) {
  const r = await fetch(base + path, { headers });
  const body = await r.json().catch(() => null);
  console.log(path, '->', r.status);
  if (!r.ok) throw new Error(`${path} HTTP ${r.status}: ${JSON.stringify(body).slice(0, 220)}`);
  return body;
}

const search = await get('/search?query=solana');
const sol = (search.coins || []).find((c) => c.id === 'solana') || search.coins?.[0];
if (!sol) throw new Error('Search CoinGecko tidak mengembalikan Solana');
console.log('search teratas:', sol.id, sol.name, sol.symbol);

const markets = await get(`/coins/markets?vs_currency=usd&ids=${encodeURIComponent(sol.id)}&price_change_percentage=24h,7d`);
if (!markets[0] || typeof markets[0].current_price !== 'number') throw new Error('Data markets tidak lengkap');
console.log('harga live dari CoinGecko:', markets[0].current_price, 'USD; mcap:', markets[0].market_cap);
const detail = await get(`/coins/${encodeURIComponent(sol.id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`);
const contract = detail.platforms?.solana;
console.log('kontrak Solana dari metadata:', contract || '(tidak ada)');
if (contract) {
  try {
    const pools = await get(`/onchain/networks/solana/tokens/${encodeURIComponent(contract)}/pools?page=1`);
    const rows = Array.isArray(pools.data) ? pools.data : [];
    const reserve = rows.reduce((s, p) => s + (Number(p.attributes?.reserve_in_usd) || 0), 0);
    console.log(`pool terdeteksi: ${rows.length}; total reserve halaman pertama: $${Math.round(reserve).toLocaleString('en-US')}`);
  } catch (err) {
    console.log('endpoint pool belum bisa diakses pada plan/mode ini:', err.message);
  }
}
// SOL adalah aset native (tanpa kontrak SPL), jadi verifikasi pool memakai BONK.
const bonkSearch = await get('/search?query=bonk');
const bonk = (bonkSearch.coins || []).find((c) => c.id === 'bonk') || bonkSearch.coins?.[0];
if (bonk) {
  const bonkDetail = await get(`/coins/${encodeURIComponent(bonk.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`);
  const bonkContract = bonkDetail.platforms?.solana;
  console.log('kontrak Solana BONK dari metadata:', bonkContract || '(tidak ada)');
  if (bonkContract) {
    try {
      const pools = await get(`/onchain/networks/solana/tokens/${encodeURIComponent(bonkContract)}/pools?page=1`);
      const rows = Array.isArray(pools.data) ? pools.data : [];
      const reserve = rows.reduce((s, p) => s + (Number(p.attributes?.reserve_in_usd) || 0), 0);
      console.log(`pool BONK terdeteksi: ${rows.length}; total reserve halaman pertama: $${Math.round(reserve).toLocaleString('en-US')}`);
    } catch (err) {
      console.log('endpoint pool BONK belum bisa diakses pada plan/mode ini:', err.message);
    }
  }
}
console.log('live smoke CoinGecko OK');
