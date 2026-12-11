(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RiskRadar = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const num = (v) => {
    const n = typeof v === 'string' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? n : null;
  };
  const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

  function band(value, bands) {
    for (const [limit, score] of bands) if (value < limit) return score;
    return bands[bands.length - 1][1];
  }

  /**
   * Transparent, data-only risk score. Higher = riskier. This is NOT
   * financial advice and does not audit contract safety, holders, or team.
   * Missing inputs are excluded, weights renormalised, and confidence drops.
   */
  function scoreRisk(input = {}, now = Date.now()) {
    const price = num(input.current_price);
    const mcap = num(input.market_cap);
    const fdv = num(input.fully_diluted_valuation);
    const volume = num(input.total_volume);
    const liquidity = num(input.liquidity_usd);
    const change24 = num(input.price_change_percentage_24h_in_currency ?? input.price_change_percentage_24h);
    const change7 = num(input.price_change_percentage_7d_in_currency);
    const athChange = num(input.ath_change_percentage);
    const rank = num(input.market_cap_rank);
    const athDate = input.ath_date ? Date.parse(input.ath_date) : NaN;
    const athAgeDays = Number.isFinite(athDate) ? Math.max(0, (now - athDate) / 86400000) : null;

    const parts = [];
    const warnings = [];
    const add = (key, label, weight, score, detail) => {
      if (score === null || score === undefined || !Number.isFinite(score)) {
        warnings.push(`${label}: data tidak tersedia dari CoinGecko`);
        return;
      }
      parts.push({ key, label, weight, score: Math.round(clamp(score)), detail });
    };

    add('liquidity', 'Likuiditas pool', 25,
      liquidity === null ? null : band(liquidity, [[10000, 100], [50000, 86], [250000, 66], [1000000, 46], [10000000, 26], [Infinity, 10]]),
      liquidity === null ? '' : `Reserve pool teratas terdeteksi $${Math.round(liquidity).toLocaleString('en-US')}`);

    const volRatio = volume !== null && mcap ? volume / mcap : null;
    add('turnover', 'Volume / market cap', 15,
      volRatio === null ? null : (volRatio < 0.01 ? 82 : volRatio < 0.03 ? 62 : volRatio < 0.1 ? 42 : volRatio < 0.35 ? 28 : volRatio < 1 ? 48 : 72),
      volRatio === null ? '' : `Rasio 24 jam ${(volRatio * 100).toFixed(2)}% dari market cap`);

    add('size', 'Ukuran market cap', 15,
      mcap === null ? null : band(mcap, [[100000, 96], [1000000, 84], [10000000, 68], [100000000, 50], [1000000000, 32], [Infinity, 14]]),
      mcap === null ? '' : `Market cap $${Math.round(mcap).toLocaleString('en-US')}`);

    const moves = [change24, change7].filter((v) => v !== null).map(Math.abs);
    const maxMove = moves.length ? Math.max(...moves) : null;
    add('volatility', 'Volatilitas 24j/7h', 15,
      maxMove === null ? null : band(maxMove, [[3, 18], [8, 34], [15, 52], [30, 72], [60, 88], [Infinity, 100]]),
      maxMove === null ? '' : `Pergerakan absolut terbesar ${maxMove.toFixed(2)}%`);

    add('drawdown', 'Jarak dari ATH', 10,
      athChange === null ? null : band(Math.abs(Math.min(0, athChange)), [[10, 24], [30, 40], [55, 58], [80, 76], [95, 90], [Infinity, 98]]),
      athChange === null ? '' : `${athChange.toFixed(2)}% dari all-time high`);

    add('athAge', 'Umur ATH', 5,
      athAgeDays === null ? null : (athAgeDays < 7 ? 72 : athAgeDays < 30 ? 58 : athAgeDays < 180 ? 44 : athAgeDays < 730 ? 34 : 28),
      athAgeDays === null ? '' : `ATH sekitar ${Math.floor(athAgeDays)} hari lalu`);

    const dilution = fdv !== null && mcap ? fdv / mcap : null;
    add('dilution', 'Dilusi FDV / market cap', 10,
      dilution === null ? null : band(dilution, [[1.2, 16], [2, 34], [4, 56], [10, 78], [Infinity, 94]]),
      dilution === null ? '' : `FDV ${dilution.toFixed(2)}× market cap`);

    add('rank', 'Peringkat market cap', 5,
      rank === null ? null : band(rank, [[50, 14], [200, 30], [500, 48], [1000, 66], [Infinity, 84]]),
      rank === null ? '' : `Peringkat #${rank}`);

    if (price === null) warnings.push('Harga saat ini: data tidak tersedia dari CoinGecko');
    if (input.solana_contract === null || input.solana_contract === '') {
      warnings.push('Kontrak Solana tidak terverifikasi di metadata CoinGecko untuk aset ini');
    }

    const usedWeight = parts.reduce((s, p) => s + p.weight, 0);
    const totalWeight = 100;
    const score = usedWeight
      ? Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0) / usedWeight)
      : null;
    const confidence = Math.round((usedWeight / totalWeight) * 100);
    const level = score === null ? 'Data kurang' : score < 30 ? 'Relatif rendah' : score < 50 ? 'Sedang' : score < 70 ? 'Tinggi' : 'Sangat tinggi';

    return { score, level, confidence, usedWeight, parts, warnings, athAgeDays };
  }

  function formatUsd(v, digits) {
    const n = num(v);
    if (n === null) return '—';
    if (n !== 0 && Math.abs(n) < 0.01) {
      return '$' + n.toPrecision(4).replace(/\.?0+$/, '');
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: 'USD',
      maximumFractionDigits: digits ?? (Math.abs(n) >= 1000 ? 0 : 2),
    }).format(n);
  }

  function formatPct(v) {
    const n = num(v);
    return n === null ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
  }

  return { scoreRisk, formatUsd, formatPct, _num: num };
});
