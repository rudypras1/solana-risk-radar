'use strict';

const cfg = window.RISK_RADAR_CONFIG || {};
const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
const API_BASE = (cfg.apiBase || (isLocal ? '/api/coingecko' : 'https://api.coingecko.com/api/v3')).replace(/\/$/, '');
const $ = (s) => document.querySelector(s);
const statusEl = $('#status');
const resultsEl = $('#results');
const detailEl = $('#detail');
let currentResults = [];

$('#apiMode').textContent = API_BASE.startsWith('/api/')
  ? 'CoinGecko via proxy lokal'
  : (cfg.apiKey ? 'CoinGecko API key browser' : 'CoinGecko publik (keyless)');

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
  setStatus(`Mencari “${q}” di CoinGecko…`);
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
    if (!coins.length) throw new Error('Tidak ada token yang cocok di CoinGecko. Coba simbol lain atau alamat kontrak Solana.');
    const markets = await cg('/coins/markets', {
      vs_currency: 'usd', ids: coins.map((c) => c.id).join(','),
      order: 'market_cap_desc', per_page: 12, page: 1, sparkline: 'false',
      price_change_percentage: '24h,7d', locale: 'en',
    });
    const byId = new Map(markets.map((m) => [m.id, m]));
    currentResults = coins.map((c) => ({ ...c, ...(byId.get(c.id) || {}) }));
    renderResults();
    setStatus(`${currentResults.length} hasil dari CoinGecko. Membuka hasil teratas…`);
    await selectToken(currentResults[0]);
  } catch (err) {
    setStatus(`${err.message} Jika kena rate limit publik, jalankan server lokal dengan API key demo/analyst di environment.`, true);
  }
}

function renderResults(activeId) {
  $('#resultCount').textContent = currentResults.length ? `${currentResults.length} token` : '';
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
  renderResults(market.id);
  setStatus(`Memindai ${market.name}… mengambil metadata, ATH, dan likuiditas pool.`);
  detailEl.innerHTML = '<div class="empty"><h2>Memindai…</h2><p>Menunggu respons CoinGecko.</p></div>';
  const warnings = [];
  let detail = {};
  try {
    detail = await cg(`/coins/${encodeURIComponent(market.id)}`, {
      localization: 'false', tickers: 'false', market_data: 'true',
      community_data: 'false', developer_data: 'false', sparkline: 'false',
    });
  } catch (err) {
    warnings.push(`Metadata detail gagal dimuat (${err.message}). Skor memakai data pasar yang tersedia.`);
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
      if (!rows.length) warnings.push('Endpoint pool CoinGecko tidak mengembalikan pool Solana untuk kontrak ini.');
    } catch (err) {
      warnings.push(`Likuiditas pool tidak tersedia (${err.message}). Endpoint onchain bisa membutuhkan API key/plan tertentu.`);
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
  const risk = RiskRadar.scoreRisk(merged);
  const allWarnings = [...warnings, ...risk.warnings];
  const athAge = risk.athAgeDays === null ? '—' : `${Math.floor(risk.athAgeDays)} hari lalu`;
  const updated = market.last_updated || detail.last_updated;

  detailEl.innerHTML = `
    <div class="token-head">
      <img src="${esc(detail.image?.large || market.image || market.thumb || 'assets/logo.svg')}" alt="" onerror="this.onerror=null;this.src='assets/logo.svg'">
      <div>
        <h2>${esc(detail.name || market.name)} <small>${esc(String(detail.symbol || market.symbol || '').toUpperCase())}</small></h2>
        <p>${isNativeSol ? `Aset native Solana; likuiditas dibaca dari pool wrapped SOL (${esc(contract)}).` : contract ? `Kontrak Solana: ${esc(contract)}` : 'Kontrak Solana belum terverifikasi di metadata CoinGecko.'}</p>
        <p>${updated ? `Terakhir diperbarui CoinGecko: ${esc(new Date(updated).toLocaleString('id-ID'))}` : 'Waktu pembaruan tidak tersedia.'}</p>
      </div>
      <div class="score"><small>SKOR RISIKO</small><b>${risk.score ?? '—'}</b><span>${esc(risk.level)} · keyakinan data ${risk.confidence}%</span></div>
    </div>

    <div class="metrics">
      <div class="metric"><small>Harga</small><strong>${RiskRadar.formatUsd(merged.current_price)}</strong></div>
      <div class="metric"><small>Market cap</small><strong>${RiskRadar.formatUsd(merged.market_cap, 0)}</strong></div>
      <div class="metric"><small>Volume 24 jam</small><strong>${RiskRadar.formatUsd(merged.total_volume, 0)}</strong></div>
      <div class="metric"><small>Likuiditas pool terdeteksi</small><strong>${liquidity === null ? '—' : RiskRadar.formatUsd(liquidity, 0)}</strong></div>
      <div class="metric"><small>Perubahan 24 jam</small><strong class="${pctClass(merged.price_change_percentage_24h)}">${RiskRadar.formatPct(merged.price_change_percentage_24h)}</strong></div>
      <div class="metric"><small>Perubahan 7 hari</small><strong class="${pctClass(merged.price_change_percentage_7d_in_currency)}">${RiskRadar.formatPct(merged.price_change_percentage_7d_in_currency)}</strong></div>
      <div class="metric"><small>All-time high</small><strong>${RiskRadar.formatUsd(merged.ath)}</strong><small>${esc(athAge)} · ${RiskRadar.formatPct(merged.ath_change_percentage)}</small></div>
      <div class="metric"><small>FDV</small><strong>${RiskRadar.formatUsd(merged.fully_diluted_valuation, 0)}</strong></div>
    </div>

    ${topPool ? `<p><strong>Pool teratas:</strong> ${esc(topPool.name || '—')} · reserve ${RiskRadar.formatUsd(topPool.reserve_in_usd, 0)}${topPool.pool_created_at ? ` · dibuat ${esc(new Date(topPool.pool_created_at).toLocaleDateString('id-ID'))}` : ''}</p>` : ''}
    ${allWarnings.length ? `<div class="warn"><strong>Peringatan data</strong><ul>${allWarnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}

    <h3>Rincian skor</h3>
    <div class="parts">
      ${risk.parts.map((p) => `
        <div class="part">
          <div class="part-row"><strong>${esc(p.label)}</strong><span>${p.score}/100 · bobot ${p.weight}%</span></div>
          <div class="bar"><i style="width:${p.score}%"></i></div>
          <small>${esc(p.detail)}</small>
        </div>`).join('') || '<p>Data tidak cukup untuk menghitung skor.</p>'}
    </div>
    <p class="hint">Skor ini ringkasan data pasar, bukan audit keamanan dan bukan rekomendasi beli/jual.</p>`;
  setStatus(`Selesai memindai ${detail.name || market.name}. Skor risiko ${risk.score ?? 'tidak tersedia'} (${risk.level}), keyakinan data ${risk.confidence}%.`);
}

$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  search($('#query').value);
});
document.querySelectorAll('[data-q]').forEach((btn) => btn.addEventListener('click', () => {
  $('#query').value = btn.dataset.q;
  search(btn.dataset.q);
}));

search('solana');
