import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const port = 43173;
const child = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(port), COINGECKO_API_KEY: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

async function waitHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/health`);
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server tidak siap. Log: ${log}`);
}

try {
  const health = await waitHealth();
  assert.equal(health.ok, true);
  assert.equal(health.keyConfigured, false);

  const home = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Solana Risk Radar/);

  const app = await fetch(`http://127.0.0.1:${port}/app.js`);
  const appText = await app.text();
  assert.match(appText, /\/search/);
  assert.match(appText, /\/coins\/markets/);
  assert.match(appText, /onchain\/networks\/solana/);
  assert.doesNotMatch(appText, /CG-[A-Za-z0-9_-]{10,}/, 'API key tidak boleh hardcode');

  const blocked = await fetch(`http://127.0.0.1:${port}/api/coingecko/simple/price`);
  assert.equal(blocked.status, 403, 'proxy harus menolak endpoint di luar allowlist');

  console.log('smoke lokal OK: health, halaman, integrasi endpoint, allowlist proxy, tanpa hardcode key');
} finally {
  child.kill('SIGTERM');
}
