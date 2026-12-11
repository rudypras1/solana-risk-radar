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
  function scoreRisk(input = {}, now = Date.now(), lang = 'en') {
    const id = lang === 'id';
    const L = id ? {
      liquidity:'Likuiditas pool', turnover:'Volume / market cap', size:'Ukuran market cap',
      volatility:'Volatilitas 24j/7h', drawdown:'Jarak dari ATH', athAge:'Umur ATH',
      dilution:'Dilusi FDV / market cap', rank:'Peringkat market cap',
      missing:(label)=>`${label}: data tidak tersedia dari CoinGecko`,
      reserve:(v)=>`Reserve pool teratas terdeteksi $${Math.round(v).toLocaleString('en-US')}`,
      ratio:(v)=>`Rasio 24 jam ${(v*100).toFixed(2)}% dari market cap`,
      mcap:(v)=>`Market cap $${Math.round(v).toLocaleString('en-US')}`,
      move:(v)=>`Pergerakan absolut terbesar ${v.toFixed(2)}%`,
      ath:(v)=>`${v.toFixed(2)}% dari all-time high`,
      athAgeDetail:(v)=>`ATH sekitar ${Math.floor(v)} hari lalu`,
      fdv:(v)=>`FDV ${v.toFixed(2)}× market cap`,
      rankDetail:(v)=>`Peringkat #${v}`,
      priceMissing:'Harga saat ini: data tidak tersedia dari CoinGecko',
      contractMissing:'Kontrak Solana tidak terverifikasi di metadata CoinGecko untuk aset ini',
      levels:['Data kurang','Relatif rendah','Sedang','Tinggi','Sangat tinggi'],
    } : {
      liquidity:'Pool liquidity', turnover:'Volume / market cap', size:'Market cap size',
      volatility:'24h/7d volatility', drawdown:'Distance from ATH', athAge:'ATH age',
      dilution:'FDV / market cap dilution', rank:'Market cap rank',
      missing:(label)=>`${label}: data unavailable from CoinGecko`,
      reserve:(v)=>`Detected top-pool reserves $${Math.round(v).toLocaleString('en-US')}`,
      ratio:(v)=>`24h ratio ${(v*100).toFixed(2)}% of market cap`,
      mcap:(v)=>`Market cap $${Math.round(v).toLocaleString('en-US')}`,
      move:(v)=>`Largest absolute move ${v.toFixed(2)}%`,
      ath:(v)=>`${v.toFixed(2)}% from all-time high`,
      athAgeDetail:(v)=>`ATH about ${Math.floor(v)} days ago`,
      fdv:(v)=>`FDV ${v.toFixed(2)}× market cap`,
      rankDetail:(v)=>`Rank #${v}`,
      priceMissing:'Current price: data unavailable from CoinGecko',
      contractMissing:'Solana contract not verified in CoinGecko metadata for this asset',
      levels:['Not enough data','Relatively low','Moderate','High','Very high'],
    };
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
        warnings.push(L.missing(label));
        return;
      }
      parts.push({ key, label, weight, score: Math.round(clamp(score)), detail });
    };

    add('liquidity', L.liquidity, 25,
      liquidity === null ? null : band(liquidity, [[10000, 100], [50000, 86], [250000, 66], [1000000, 46], [10000000, 26], [Infinity, 10]]),
      liquidity === null ? '' : L.reserve(liquidity));

    const volRatio = volume !== null && mcap ? volume / mcap : null;
    add('turnover', L.turnover, 15,
      volRatio === null ? null : (volRatio < 0.01 ? 82 : volRatio < 0.03 ? 62 : volRatio < 0.1 ? 42 : volRatio < 0.35 ? 28 : volRatio < 1 ? 48 : 72),
      volRatio === null ? '' : L.ratio(volRatio));

    add('size', L.size, 15,
      mcap === null ? null : band(mcap, [[100000, 96], [1000000, 84], [10000000, 68], [100000000, 50], [1000000000, 32], [Infinity, 14]]),
      mcap === null ? '' : L.mcap(mcap));

    const moves = [change24, change7].filter((v) => v !== null).map(Math.abs);
    const maxMove = moves.length ? Math.max(...moves) : null;
    add('volatility', L.volatility, 15,
      maxMove === null ? null : band(maxMove, [[3, 18], [8, 34], [15, 52], [30, 72], [60, 88], [Infinity, 100]]),
      maxMove === null ? '' : L.move(maxMove));

    add('drawdown', L.drawdown, 10,
      athChange === null ? null : band(Math.abs(Math.min(0, athChange)), [[10, 24], [30, 40], [55, 58], [80, 76], [95, 90], [Infinity, 98]]),
      athChange === null ? '' : L.ath(athChange));

    add('athAge', L.athAge, 5,
      athAgeDays === null ? null : (athAgeDays < 7 ? 72 : athAgeDays < 30 ? 58 : athAgeDays < 180 ? 44 : athAgeDays < 730 ? 34 : 28),
      athAgeDays === null ? '' : L.athAgeDetail(athAgeDays));

    const dilution = fdv !== null && mcap ? fdv / mcap : null;
    add('dilution', L.dilution, 10,
      dilution === null ? null : band(dilution, [[1.2, 16], [2, 34], [4, 56], [10, 78], [Infinity, 94]]),
      dilution === null ? '' : L.fdv(dilution));

    add('rank', L.rank, 5,
      rank === null ? null : band(rank, [[50, 14], [200, 30], [500, 48], [1000, 66], [Infinity, 84]]),
      rank === null ? '' : L.rankDetail(rank));

    if (price === null) warnings.push(L.priceMissing);
    if (input.solana_contract === null || input.solana_contract === '') {
      warnings.push(L.contractMissing);
    }

    const usedWeight = parts.reduce((s, p) => s + p.weight, 0);
    const totalWeight = 100;
    const score = usedWeight
      ? Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0) / usedWeight)
      : null;
    const confidence = Math.round((usedWeight / totalWeight) * 100);
    const level = score === null ? L.levels[0] : score < 30 ? L.levels[1] : score < 50 ? L.levels[2] : score < 70 ? L.levels[3] : L.levels[4];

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
