import test from 'node:test';
import assert from 'node:assert/strict';
import RiskRadar from '../risk.js';

const now = Date.parse('2026-12-11T00:00:00Z');

test('token besar likuid skornya lebih rendah dari token mikro volatil', () => {
  const big = RiskRadar.scoreRisk({
    current_price: 100, market_cap: 5e10, fully_diluted_valuation: 5.5e10,
    total_volume: 2e9, liquidity_usd: 5e8,
    price_change_percentage_24h: 2, price_change_percentage_7d_in_currency: -5,
    ath_change_percentage: -35, ath_date: '2025-01-01T00:00:00Z',
    market_cap_rank: 5, solana_contract: 'So11111111111111111111111111111111111111112',
  }, now);
  const micro = RiskRadar.scoreRisk({
    current_price: 0.0001, market_cap: 80000, fully_diluted_valuation: 4e6,
    total_volume: 900, liquidity_usd: 6000,
    price_change_percentage_24h: 65, price_change_percentage_7d_in_currency: -80,
    ath_change_percentage: -97, ath_date: '2026-12-09T00:00:00Z',
    market_cap_rank: 4500, solana_contract: '11111111111111111111111111111111',
  }, now);
  assert.ok(big.score < micro.score, `${big.score} !< ${micro.score}`);
  assert.equal(big.confidence, 100);
  assert.equal(micro.level, 'Sangat tinggi');
});

test('data hilang tidak dikarang dan menurunkan keyakinan', () => {
  const r = RiskRadar.scoreRisk({ current_price: 1, market_cap: 1e7, solana_contract: null }, now);
  assert.ok(r.confidence < 100);
  assert.ok(r.warnings.some((w) => w.includes('Likuiditas')));
  assert.ok(r.warnings.some((w) => w.includes('Kontrak Solana')));
});

test('tanpa data pasar skor null', () => {
  const r = RiskRadar.scoreRisk({}, now);
  assert.equal(r.score, null);
  assert.equal(r.level, 'Data kurang');
});

test('format harga kecil dan persen', () => {
  assert.equal(RiskRadar.formatUsd(null), '—');
  assert.match(RiskRadar.formatUsd(0.00001234), /^\$0\.00001234$/);
  assert.equal(RiskRadar.formatPct(-3.456), '-3.46%');
});
