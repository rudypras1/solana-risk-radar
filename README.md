# Solana Risk Radar

![Solana Risk Radar](assets/demo-screenshot.png)

A **read-only** consumer web app that checks Solana token risk using the **CoinGecko API** as its core data source. Built for the Superteam CoinGecko Long Tail Consumer Apps hackathon and Build Station.

**English is the default UI language**, with a working **EN / ID toggle** in the header for Indonesian users. The toggle translates the main interface, dynamic status messages, token detail labels, warnings, and risk-score breakdown.

Search by name, symbol, or Solana contract address, then see:

- price, market cap, FDV, and 24-hour volume;
- 24-hour and 7-day price changes;
- Solana pool reserve liquidity from CoinGecko's onchain endpoint (when the API plan allows it);
- all-time high, distance from ATH, and ATH age;
- a transparent 0–100 risk score with a component-by-component breakdown;
- explicit warnings when data is missing — data is never invented.

> This score summarises market data. It is **not financial advice**, not a contract security audit, and not a buy/sell recommendation.

## Run it

Requires Node.js 18+ (no npm dependencies).

```bash
npm start
# open http://localhost:4173
```

The default mode is CoinGecko public **keyless** access. Market endpoints (`/search`, `/coins/markets`, `/coins/{id}`) work without a key under strict rate limits, but the onchain pool endpoint rejects keyless requests (verified: HTTP 401). For liquidity data and higher limits, provide a demo/analyst API key through the environment — the local server injects it and never sends it to the browser:

```bash
# Demo (free)
COINGECKO_API_KEY=your_demo_key COINGECKO_PLAN=demo npm start

# Analyst / other paid plans
COINGECKO_API_KEY=your_analyst_key COINGECKO_PLAN=analyst npm start
```

- Demo: base `https://api.coingecko.com/api/v3`, header `x-cg-demo-api-key`.
- Analyst/paid: base `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.
- `.env.example` shows the variables; never commit a real key.
- `config.example.js` can be copied to `config.js` (git-ignored) to override `apiBase`. A key in a browser file is visible to visitors — the server proxy above is the safe route.

Pure static deployment (GitHub Pages / Vercel static / Netlify) also works: outside localhost, the app calls `https://api.coingecko.com/api/v3` keyless. For a public deployment with a key, run `server.mjs` (or an equivalent serverless function) and store the key in hosting secrets.

## CoinGecko endpoints used

| Need | Endpoint |
|---|---|
| Token search | `GET /search?query=…` |
| Price, market cap, volume, 24h/7d, ATH | `GET /coins/markets?vs_currency=usd&ids=…&price_change_percentage=24h,7d` |
| Metadata, Solana contract, ATH date | `GET /coins/{id}` |
| Token by contract address | `GET /coins/solana/contract/{contract_address}` |
| Pool liquidity | `GET /onchain/networks/solana/tokens/{token_address}/pools` |

The local proxy (`server.mjs`) only forwards the five read-only endpoint patterns above.

## Risk score

Higher means riskier. Weights: pool liquidity 25%, volume/market cap 15%, market cap size 15%, 24h/7d volatility 15%, distance from ATH 10%, FDV/market cap dilution 10%, ATH age 5%, market cap rank 5%.

Components with missing data are excluded, remaining weights are renormalised, and **data confidence** is shown (the percentage of total weight actually filled). SOL is treated as the native asset; its liquidity is read from wrapped SOL pools.

## Tests

```bash
npm test            # risk-score unit tests + local server smoke test (no network)
npm run smoke:live  # calls real CoinGecko (search, markets, detail, pools)
```

In proxied environments: `NODE_USE_ENV_PROXY=1 npm run smoke:live`.

Verification at build time (11 Dec 2026): 4/4 unit tests passed, local smoke passed, live smoke returned HTTP 200 for `/search`, `/coins/markets`, and `/coins/{id}`; the pool endpoint returned 401 in keyless mode as expected for that plan, and the UI surfaces that warning.

## Demo videos

- `assets/demo-video-en.mp4` — English narration (60–90s) with burned-in Indonesian subtitles, for global judges.
- `assets/demo-video.mp4` — Indonesian narration version.

## Structure

```
index.html          UI (English default, EN/ID toggle)
styles.css          styles
app.js              search, token detail, score rendering, EN/ID i18n
risk.js             pure scoring engine (browser + tests, EN/ID labels)
server.mjs          static server + allowlisted CoinGecko proxy
config.example.js   browser override example (no key)
assets/logo.svg     logo
assets/demo-screenshot.png  live-data demo screenshot
assets/demo-video-en.mp4    English demo video, Indonesian subtitles
assets/demo-video.mp4       Indonesian demo video
test/               unit tests, local smoke, live smoke
```

## Limitations

- Keyless rate limits are strict; repeated searches can hit HTTP 429.
- Pool liquidity requires an API key; total reserves are summed from the first page of top pools, not every pool.
- CoinGecko search can return non-Solana assets; the app flags when no Solana contract is verified in metadata.
- The score does not assess contract safety, holders, team, or legality.

Data by [CoinGecko](https://www.coingecko.com/). MIT license.
