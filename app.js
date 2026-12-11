'use strict';

const cfg = window.RISK_RADAR_CONFIG || {};
const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
const API_BASE = (cfg.apiBase || (isLocal ? '/api/coingecko' : 'https://api.coingecko.com/api/v3')).replace(/\/$/, '');
const $ = (s) => document.querySelector(s);
const statusEl = $('#status');
const resultsEl = $('#results');
const detailEl = $('#detail');
let currentResults = [];

const I18N = {
  en: {
    title:'Solana Risk Radar — Check Solana Token Risk',
    heroTitle:'Check token risk before you chase the hype.',
    lede:'Search by name, symbol, or Solana contract address. The radar reads price, market cap, volume, 24-hour and 7-day moves, pool liquidity, ATH age, and dilution — then explains the score instead of hiding it.',
    searchLabel:'Search Solana tokens', placeholder:'Try solana, jupiter, bonk, or a contract address…', scan:'Scan',
    hint:'No wallet, no transactions, no profit promises. Score 0–100: higher means riskier based on available market data.',
    loading:'Loading Solana data from CoinGecko…', results:'Search results', pickToken:'Pick a token to scan',
    detailEmpty:'Risk details will appear here once CoinGecko data arrives.', methodTitle:'How the score works',
    mLiquidity:'Pool reserve liquidity', mSize:'Market cap size', mVolatility:'24h/7d volatility',
    mDrawdown:'Distance from ATH', mDilution:'FDV dilution', mAthRank:'ATH age + rank',
    methodNote:'Missing data is never invented: that component is excluded, remaining weights are renormalised, and data confidence drops. This score does not check contract safety, holder distribution, team, or legality.',
    footerData:'Data by', footerNote:'Not financial advice. Always verify the official contract before transacting anywhere else.',
    apiProxy:'CoinGecko via local proxy', apiBrowserKey:'CoinGecko API key (browser)', apiKeyless:'CoinGecko public (keyless)',
    searching:(q)=>`Searching CoinGecko for “${q}”…`, noMatch:'No matching token on CoinGecko. Try another symbol or a Solana contract address.',
    found:(n)=>`${n} CoinGecko result${n===1?'':'s'}. Opening the top result…`,
    rateHint:'If you hit the public rate limit, run the local server with a demo/analyst API key in the environment.',
    tokens:(n)=>`${n} token${n===1?'':'s'}`,
    scanning:(name)=>`Scanning ${name}… fetching metadata, ATH, and pool liquidity.`,
    scanningTitle:'Scanning…', waiting:'Waiting for the CoinGecko response.',
    metadataFail:(m)=>`Detail metadata failed to load (${m}). The score uses available market data.`,
    noPools:'The CoinGecko pool endpoint returned no Solana pools for this contract.',
    liquidityFail:(m)=>`Pool liquidity unavailable (${m}). The onchain endpoint may require an API key or specific plan.`,
    nativeSol:(c)=>`Native Solana asset; liquidity is read from wrapped SOL pools (${c}).`,
    contract:(c)=>`Solana contract: ${c}`, contractUnverified:'Solana contract not verified in CoinGecko metadata.',
    updated:(d)=>`Last updated by CoinGecko: ${d}`, updatedMissing:'Update time unavailable.',
    riskScore:'RISK SCORE', confidence:(n)=>`data confidence ${n}%`,
    price:'Price', marketCap:'Market cap', volume24:'24h volume', poolLiquidity:'Detected pool liquidity',
    change24:'24h change', change7:'7d change', daysAgo:(n)=>`${n} days ago`,
    topPool:'Top pool', reserve:'reserve', created:'created', dataWarnings:'Data warnings',
    breakdown:'Score breakdown', weight:(n)=>`weight ${n}%`, notEnough:'Not enough data to calculate a score.',
    scoreHint:'This score summarises market data. It is not a security audit or a buy/sell recommendation.',
    done:(name,score,level,conf)=>`Finished scanning ${name}. Risk score ${score} (${level}), data confidence ${conf}%.`,
    unavailable:'unavailable',
  },
  id: {
    title:'Solana Risk Radar — Cek Risiko Token Solana',
    heroTitle:'Cek risiko token sebelum ikut hype.',
    lede:'Cari nama, simbol, atau alamat kontrak Solana. Radar membaca harga, market cap, volume, pergerakan 24 jam/7 hari, likuiditas pool, umur ATH, dan dilusi — lalu menjelaskan skornya, bukan menyembunyikannya.',
    searchLabel:'Cari token Solana', placeholder:'Contoh: solana, jupiter, bonk, atau alamat kontrak…', scan:'Pindai',
    hint:'Tanpa wallet, tanpa transaksi, tanpa janji cuan. Skor 0–100: makin tinggi, makin berisiko menurut data pasar yang tersedia.',
    loading:'Memuat data Solana dari CoinGecko…', results:'Hasil pencarian', pickToken:'Pilih token untuk dipindai',
    detailEmpty:'Detail risiko akan muncul di sini setelah data CoinGecko diterima.', methodTitle:'Cara skor dihitung',
    mLiquidity:'Likuiditas reserve pool', mSize:'Ukuran market cap', mVolatility:'Volatilitas 24j/7h',
    mDrawdown:'Jarak dari ATH', mDilution:'Dilusi FDV', mAthRank:'Umur ATH + peringkat',
    methodNote:'Data yang hilang tidak dikarang: komponennya dikeluarkan, bobot dinormalisasi ulang, dan tingkat keyakinan data diturunkan. Skor ini tidak memeriksa keamanan kontrak, distribusi holder, tim, atau legalitas.',
    footerData:'Data oleh', footerNote:'Bukan nasihat finansial. Selalu verifikasi kontrak resmi sebelum bertransaksi di tempat lain.',
    apiProxy:'CoinGecko via proxy lokal', apiBrowserKey:'CoinGecko API key browser', apiKeyless:'CoinGecko publik (keyless)',
    searching:(q)=>`Mencari “${q}” di CoinGecko…`, noMatch:'Tidak ada token yang cocok di CoinGecko. Coba simbol lain atau alamat kontrak Solana.',
    found:(n)=>`${n} hasil dari CoinGecko. Membuka hasil teratas…`,
    rateHint:'Jika kena rate limit publik, jalankan server lokal dengan API key demo/analyst di environment.',
    tokens:(n)=>`${n} token`,
    scanning:(name)=>`Memindai ${name}… mengambil metadata, ATH, dan likuiditas pool.`,
    scanningTitle:'Memindai…', waiting:'Menunggu respons CoinGecko.',
    metadataFail:(m)=>`Metadata detail gagal dimuat (${m}). Skor memakai data pasar yang tersedia.`,
    noPools:'Endpoint pool CoinGecko tidak mengembalikan pool Solana untuk kontrak ini.',
    liquidityFail:(m)=>`Likuiditas pool tidak tersedia (${m}). Endpoint onchain bisa membutuhkan API key/plan tertentu.`,
    nativeSol:(c)=>`Aset native Solana; likuiditas dibaca dari pool wrapped SOL (${c}).`,
    contract:(c)=>`Kontrak Solana: ${c}`, contractUnverified:'Kontrak Solana belum terverifikasi di metadata CoinGecko.',
    updated:(d)=>`Terakhir diperbarui CoinGecko: ${d}`, updatedMissing:'Waktu pembaruan tidak tersedia.',
    riskScore:'SKOR RISIKO', confidence:(n)=>`keyakinan data ${n}%`,
    price:'Harga', marketCap:'Market cap', volume24:'Volume 24 jam', poolLiquidity:'Likuiditas pool terdeteksi',
    change24:'Perubahan 24 jam', change7:'Perubahan 7 hari', daysAgo:(n)=>`${n} hari lalu`,
    topPool:'Pool teratas', reserve:'reserve', created:'dibuat', dataWarnings:'Peringatan data',
    breakdown:'Rincian skor', weight:(n)=>`bobot ${n}%`, notEnough:'Data tidak cukup untuk menghitung skor.',
    scoreHint:'Skor ini ringkasan data pasar, bukan audit keamanan dan bukan rekomendasi beli/jual.',
    done:(name,score,level,conf)=>`Selesai memindai ${name}. Skor risiko ${score} (${level}), keyakinan data ${conf}%.`,
    unavailable:'tidak tersedia',
  },
};
let lang = 'en';
try { lang = localStorage.getItem('risk-radar-lang') === 'id' ? 'id' : 'en'; } catch {}
const t = () => I18N[lang];
let lastMarket = null;
function applyLanguage(next, rerender = true) {
  lang = next === 'id' ? 'id' : 'en';
  try { localStorage.setItem('risk-radar-lang', lang); } catch {}
  document.documentElement.lang = lang;
  document.title = t().title;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t()[el.dataset.i18n] || el.textContent; });
  $('#query').placeholder = t().placeholder;
  document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
  $('#apiMode').textContent = API_BASE.startsWith('/api/') ? t().apiProxy : (cfg.apiKey ? t().apiBrowserKey : t().apiKeyless);
  if (rerender && currentResults.length) renderResults(lastMarket?.id);
  if (rerender && lastMarket) selectToken(lastMarket);
}



function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('error', isError);
}
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pctClass(v) { return Number(v) >= 0 ? 'up' : 'down'; }

async function cg(path, params = {}) {
  const url = new URL(API_BASE + path, location.href);
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v); });
  const headers = { accept: 'application/json' };
  // Browser keys are visible to visitors. Prefer server.mjs env proxy for any real key.
  if (cfg.apiKey && !API_BASE.startsWith('/api/')) {
    headers[cfg.plan === 'analyst' || cfg.plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = cfg.apiKey;
  }
  const res = await fetch(url, { headers });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!res.ok) {
    const msg = data?.status?.error_message || data?.error || text.slice(0, 180) || res.statusText;
    throw new Error(`CoinGecko HTTP ${res.status}: ${msg}`);
  }
  return data;
}

const isSolanaAddress = (q) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q.trim());

async function search(query) {
  const q = query.trim();
  if (!q) return;
  setStatus(t().searching(q));
  resultsEl.innerHTML = '';
  try {
    let coins;
    if (isSolanaAddress(q)) {
      const coin = await cg(`/coins/solana/contract/${encodeURIComponent(q)}`, {
        localization: 'false', tickers: 'false', market_data: 'true',
        community_data: 'false', developer_data: 'false', sparkline: 'false',
      });
      coins = [{ id: coin.id, name: coin.name, symbol: coin.symbol, thumb: coin.image?.thumb, market_cap_rank: coin.market_cap_rank }];
    } else {
      const found = await cg('/search', { query: q });
      coins = (found.coins || []).slice(0, 12);
    }
    if (!coins.length) throw new Error(t().noMatch);
    const markets = await cg('/coins/markets', {
      vs_currency: 'usd', ids: coins.map((c) => c.id).join(','),
      order: 'market_cap_desc', per_page: 12, page: 1, sparkline: 'false',
      price_change_percentage: '24h,7d', locale: 'en',
    });
    const byId = new Map(markets.map((m) => [m.id, m]));
    currentResults = coins.map((c) => ({ ...c, ...(byId.get(c.id) || {}) }));
    renderResults();
    setStatus(t().found(currentResults.length));
    await selectToken(currentResults[0]);
  } catch (err) {
    setStatus(`${err.message} ${t().rateHint}`, true);
  }
}

function renderResults(activeId) {
  $('#resultCount').textContent = currentResults.length ? t().tokens(currentResults.length) : '';
  resultsEl.innerHTML = currentResults.map((c) => `
    <button class="result ${c.id === activeId ? 'active' : ''}" type="button" data-id="${esc(c.id)}">
      <img src="${esc(c.image || c.thumb || 'assets/logo.svg')}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/logo.svg'">
      <span><strong>${esc(c.name)}</strong><small>${esc(String(c.symbol || '').toUpperCase())}${c.market_cap_rank ? ` · #${c.market_cap_rank}` : ''}</small></span>
      <span class="price"><strong>${RiskRadar.formatUsd(c.current_price)}</strong><br><small class="${pctClass(c.price_change_percentage_24h)}">${RiskRadar.formatPct(c.price_change_percentage_24h)}</small></span>
    </button>`).join('');
  resultsEl.querySelectorAll('.result').forEach((btn) => {
    btn.addEventListener('click', () => {
      const coin = currentResults.find((c) => c.id === btn.dataset.id);
      if (coin) selectToken(coin);
    });
  });
}

async function selectToken(market) {
  lastMarket = market;
  renderResults(market.id);
  setStatus(t().scanning(market.name));
  detailEl.innerHTML = `<div class="empty"><h2>${t().scanningTitle}</h2><p>${t().waiting}</p></div>`;
  const warnings = [];
  let detail = {};
  try {
    detail = await cg(`/coins/${encodeURIComponent(market.id)}`, {
      localization: 'false', tickers: 'false', market_data: 'true',
      community_data: 'false', developer_data: 'false', sparkline: 'false',
    });
  } catch (err) {
    warnings.push(t().metadataFail(err.message));
  }

  const md = detail.market_data || {};
  const isNativeSol = market.id === 'solana';
  const contract = detail.platforms?.solana || (isNativeSol ? 'So11111111111111111111111111111111111111112' : null);
  let liquidity = null;
  let topPool = null;
  if (contract) {
    try {
      const pools = await cg(`/onchain/networks/solana/tokens/${encodeURIComponent(contract)}/pools`, { page: 1 });
      const rows = Array.isArray(pools.data) ? pools.data : [];
      const reserves = rows.map((p) => Number(p.attributes?.reserve_in_usd)).filter(Number.isFinite);
      if (reserves.length) liquidity = reserves.reduce((a, b) => a + b, 0);
      topPool = rows[0]?.attributes || null;
      if (!rows.length) warnings.push(t().noPools);
    } catch (err) {
      warnings.push(t().liquidityFail(err.message));
    }
  }

  const merged = {
    ...market,
    current_price: market.current_price ?? md.current_price?.usd,
    market_cap: market.market_cap ?? md.market_cap?.usd,
    fully_diluted_valuation: market.fully_diluted_valuation ?? md.fully_diluted_valuation?.usd,
    total_volume: market.total_volume ?? md.total_volume?.usd,
    price_change_percentage_24h: market.price_change_percentage_24h ?? md.price_change_percentage_24h,
    price_change_percentage_24h_in_currency: market.price_change_percentage_24h_in_currency,
    price_change_percentage_7d_in_currency: market.price_change_percentage_7d_in_currency ?? md.price_change_percentage_7d,
    ath: market.ath ?? md.ath?.usd,
    ath_change_percentage: market.ath_change_percentage ?? md.ath_change_percentage?.usd,
    ath_date: market.ath_date ?? md.ath_date?.usd,
    market_cap_rank: market.market_cap_rank ?? detail.market_cap_rank,
    liquidity_usd: liquidity,
    solana_contract: contract,
  };
  const risk = RiskRadar.scoreRisk(merged, Date.now(), lang);
  const allWarnings = [...warnings, ...risk.warnings];
  const athAge = risk.athAgeDays === null ? '—' : t().daysAgo(Math.floor(risk.athAgeDays));
  const updated = market.last_updated || detail.last_updated;

  detailEl.innerHTML = `
    <div class="token-head">
      <img src="${esc(detail.image?.large || market.image || market.thumb || 'assets/logo.svg')}" alt="" onerror="this.onerror=null;this.src='assets/logo.svg'">
      <div>
        <h2>${esc(detail.name || market.name)} <small>${esc(String(detail.symbol || market.symbol || '').toUpperCase())}</small></h2>
        <p>${esc(isNativeSol ? t().nativeSol(contract) : contract ? t().contract(contract) : t().contractUnverified)}</p>
        <p>${esc(updated ? t().updated(new Date(updated).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')) : t().updatedMissing)}</p>
      </div>
      <div class="score"><small>${t().riskScore}</small><b>${risk.score ?? '—'}</b><span>${esc(risk.level)} · ${t().confidence(risk.confidence)}</span></div>
    </div>

    <div class="metrics">
      <div class="metric"><small>${t().price}</small><strong>${RiskRadar.formatUsd(merged.current_price)}</strong></div>
      <div class="metric"><small>${t().marketCap}</small><strong>${RiskRadar.formatUsd(merged.market_cap, 0)}</strong></div>
      <div class="metric"><small>${t().volume24}</small><strong>${RiskRadar.formatUsd(merged.total_volume, 0)}</strong></div>
      <div class="metric"><small>${t().poolLiquidity}</small><strong>${liquidity === null ? '—' : RiskRadar.formatUsd(liquidity, 0)}</strong></div>
      <div class="metric"><small>${t().change24}</small><strong class="${pctClass(merged.price_change_percentage_24h)}">${RiskRadar.formatPct(merged.price_change_percentage_24h)}</strong></div>
      <div class="metric"><small>${t().change7}</small><strong class="${pctClass(merged.price_change_percentage_7d_in_currency)}">${RiskRadar.formatPct(merged.price_change_percentage_7d_in_currency)}</strong></div>
      <div class="metric"><small>All-time high</small><strong>${RiskRadar.formatUsd(merged.ath)}</strong><small>${esc(athAge)} · ${RiskRadar.formatPct(merged.ath_change_percentage)}</small></div>
      <div class="metric"><small>FDV</small><strong>${RiskRadar.formatUsd(merged.fully_diluted_valuation, 0)}</strong></div>
    </div>

    ${topPool ? `<p><strong>${t().topPool}:</strong> ${esc(topPool.name || '—')} · ${t().reserve} ${RiskRadar.formatUsd(topPool.reserve_in_usd, 0)}${topPool.pool_created_at ? ` · ${t().created} ${esc(new Date(topPool.pool_created_at).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US'))}` : ''}</p>` : ''}
    ${allWarnings.length ? `<div class="warn"><strong>${t().dataWarnings}</strong><ul>${allWarnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}

    <h3>${t().breakdown}</h3>
    <div class="parts">
      ${risk.parts.map((p) => `
        <div class="part">
          <div class="part-row"><strong>${esc(p.label)}</strong><span>${p.score}/100 · ${t().weight(p.weight)}</span></div>
          <div class="bar"><i style="width:${p.score}%"></i></div>
          <small>${esc(p.detail)}</small>
        </div>`).join('') || `<p>${t().notEnough}</p>`}
    </div>
    <p class="hint">${t().scoreHint}</p>`;
  setStatus(t().done(detail.name || market.name, risk.score ?? t().unavailable, risk.level, risk.confidence));
}

$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  search($('#query').value);
});
document.querySelectorAll('[data-q]').forEach((btn) => btn.addEventListener('click', () => {
  $('#query').value = btn.dataset.q;
  search(btn.dataset.q);
}));

document.querySelectorAll('[data-lang]').forEach((btn) => btn.addEventListener('click', () => applyLanguage(btn.dataset.lang)));
applyLanguage(lang, false);
search('solana');
