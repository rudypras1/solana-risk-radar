# Solana Risk Radar

![Solana Risk Radar](assets/demo-screenshot.png)

Aplikasi web konsumen **read-only** untuk mengecek risiko token Solana memakai **CoinGecko API** sebagai sumber data inti. Dibangun untuk Superteam CoinGecko Long Tail Consumer Apps + Build Station.

Cari nama, simbol, atau alamat kontrak Solana, lalu lihat:

- harga, market cap, FDV, dan volume 24 jam;
- perubahan harga 24 jam dan 7 hari;
- likuiditas reserve pool Solana dari endpoint onchain CoinGecko (bila plan API mengizinkan);
- all-time high, jarak dari ATH, dan umur ATH;
- skor risiko transparan 0–100 beserta rincian tiap komponen;
- peringatan eksplisit bila data hilang — data tidak pernah dikarang.

> Skor ini ringkasan data pasar, **bukan nasihat finansial**, bukan audit keamanan kontrak, dan bukan rekomendasi beli/jual.

## Cara menjalankan

Butuh Node.js 18+ (tanpa dependensi npm).

```bash
npm start
# buka http://localhost:4173
```

Mode bawaan adalah CoinGecko publik **keyless**. Endpoint pasar (`/search`, `/coins/markets`, `/coins/{id}`) bisa jalan tanpa key dengan rate limit ketat, tetapi endpoint pool onchain menolak request tanpa API key (terverifikasi: HTTP 401). Untuk data likuiditas dan rate limit lebih longgar, pakai API key demo/analyst lewat environment — key disisipkan server lokal, tidak pernah dikirim ke browser:

```bash
# Demo (gratis)
COINGECKO_API_KEY=isi_key_demo COINGECKO_PLAN=demo npm start

# Analyst / plan berbayar lain
COINGECKO_API_KEY=isi_key_analyst COINGECKO_PLAN=analyst npm start
```

- Demo: base `https://api.coingecko.com/api/v3`, header `x-cg-demo-api-key`.
- Analyst/berbayar: base `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.
- `.env.example` berisi contoh variabel; jangan commit key asli.
- `config.example.js` bisa disalin ke `config.js` (diabaikan git) untuk override `apiBase`. Key di file browser akan terlihat pengunjung — cara aman adalah proxy server di atas.

Deploy statis murni (GitHub Pages/Vercel static/Netlify) juga bisa: di luar localhost, app otomatis memanggil `https://api.coingecko.com/api/v3` secara keyless. Untuk deploy publik dengan key, jalankan `server.mjs` (atau fungsi serverless setara) dan simpan key di secret hosting.

## Endpoint CoinGecko yang dipakai

| Kebutuhan | Endpoint |
|---|---|
| Pencarian token | `GET /search?query=…` |
| Harga, mcap, volume, 24j/7h, ATH | `GET /coins/markets?vs_currency=usd&ids=…&price_change_percentage=24h,7d` |
| Metadata, kontrak Solana, ATH date | `GET /coins/{id}` |
| Token dari alamat kontrak | `GET /coins/solana/contract/{contract_address}` |
| Likuiditas pool | `GET /onchain/networks/solana/tokens/{token_address}/pools` |

Proxy lokal (`server.mjs`) hanya meneruskan lima pola endpoint read-only di atas.

## Skor risiko

Makin tinggi makin berisiko. Bobot: likuiditas pool 25%, volume/market cap 15%, ukuran market cap 15%, volatilitas 24j/7h 15%, jarak dari ATH 10%, dilusi FDV/market cap 10%, umur ATH 5%, peringkat market cap 5%.

Komponen yang datanya hilang dikeluarkan dari perhitungan, bobot sisanya dinormalisasi ulang, dan **keyakinan data** ditampilkan (persentase bobot yang benar-benar terisi). SOL diperlakukan sebagai aset native; likuiditasnya dibaca dari pool wrapped SOL.

## Test

```bash
npm test          # unit test skor + smoke server lokal (tanpa jaringan)
npm run smoke:live  # memanggil CoinGecko sungguhan (search, markets, detail, pool)
```

Di lingkungan berproxy: `NODE_USE_ENV_PROXY=1 npm run smoke:live`.

Hasil verifikasi saat build (11 Des 2026): 4/4 unit test lolos, smoke lokal lolos, live smoke mendapat HTTP 200 untuk `/search`, `/coins/markets`, dan `/coins/{id}`; endpoint pool membalas 401 dalam mode keyless sesuai batas plan, dan UI menampilkan peringatan tersebut.

## Struktur

```
index.html          UI
styles.css          gaya
app.js              pencarian, detail token, render skor
risk.js             mesin skor murni (dipakai browser + test)
server.mjs          server statis + proxy CoinGecko ber-allowlist
config.example.js   contoh override browser (tanpa key)
assets/logo.svg     logo
assets/demo-screenshot.png  screenshot demo data live
test/               unit test, smoke lokal, live smoke
```

## Keterbatasan

- Rate limit keyless ketat; pencarian beruntun bisa kena HTTP 429.
- Likuiditas pool butuh API key; total reserve dihitung dari halaman pertama pool teratas, bukan seluruh pool.
- Hasil pencarian CoinGecko bisa memuat aset non-Solana; app menandai bila kontrak Solana tidak terverifikasi di metadata.
- Skor tidak menilai keamanan kontrak, holder, tim, atau legalitas.

Data oleh [CoinGecko](https://www.coingecko.com/). Lisensi MIT.
