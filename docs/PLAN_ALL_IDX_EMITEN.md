# Perencanaan Fitur: Direktori Semua Emiten Indonesia (IDX / BEI)

## 1. Tujuan
Menampilkan seluruh daftar emiten saham Indonesia (~900+ saham BEI / IDX) di halaman **Stocks** sehingga pengguna bisa:
- Mencari saham berdasarkan **kode emiten** (`BBCA`, `BBRI`, `TLKM`, `BREN`, dll.) maupun **nama perusahaan** secara instan.
- Menyaring berdasarkan **sektor** (Keuangan, Energi, Teknologi, Infrastruktur, Barang Baku, Kesehatan, dll.).
- Melihat harga terakhir, perubahan harian (`%`), dan **grafik candlestick/line** untuk emiten mana pun.
- Menambahkan emiten ke **Watchlist / Portofolio** dengan 1 klik tanpa harus mengetik manual akhiran `.JK`.

---

## 2. Strategi Anti Rate-Limit (Kunci Arsitektur)
Menembak Yahoo Finance (`yfinance`) untuk 900+ saham sekaligus setiap 15 menit berisiko terkena **rate-limit / IP block** dan membuat server berat. Solusinya adalah memisahkan **Master Direktori** dan **Data Harga**:

1. **Master Direktori Disimpan Permanen di PostgreSQL (`idx_emiten`)**:
   - Daftar seluruh emiten IDX (kode, simbol `.JK`, nama perusahaan, sektor, papan pencatatan) disimpan **sekali** ke database.
   - Pencarian & filter berjalan **100% lokal di PostgreSQL** (instan < 20ms, **0 API call**).
   - Update daftar emiten baru (IPO) cukup dilakukan manual lewat tombol **"Perbarui Daftar Emiten IDX"** (atau cron 1 bulan sekali).
2. **Harga & Grafik Diambil *On-Demand* + Cache 15 Menit (`stock_price_cache`)**:
   - **Saat membuka halaman katalog (mis. 25 emiten per halaman)**: Backend hanya mengambil harga untuk simbol yang belum ada di `stock_price_cache` atau cache-nya lebih tua dari 15 menit (menggunakan batch `yf.download` agar 1 request HTTP saja untuk 25 simbol).
   - **Saat mengetuk emiten**: Membuka modal/panel **Detail & Grafik** (`1D / 1W / 1M / 3M / 1Y`) dengan fallback cache jika Yahoo sedang lambat.
   - **Watchlist Cron (15 menit)**: Tetap hanya me-refresh saham yang ada di `stock_watchlist` pengguna agar hemat kuota & cepat.

---

## 3. Perubahan Database (Alembic Migration `0004_idx_emiten`)

Tabel global baru `idx_emiten` (dibagi untuk semua user):

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `symbol` | `VARCHAR(20)` PK | Simbol Yahoo Finance, mis. `BBCA.JK` |
| `code` | `VARCHAR(10)` UNIQUE | Kode 4 huruf BEI, mis. `BBCA` |
| `company_name` | `VARCHAR(255)` | Nama resmi emiten, mis. `Bank Central Asia Tbk.` |
| `sector` | `VARCHAR(100)` | Sektor IDX-IC (Keuangan, Energi, Teknologi, dll.) |
| `board` | `VARCHAR(50)` | Papan pencatatan (`Utama`, `Pengembangan`, `Akselerasi`, `Ekonomi Baru`) |
| `is_active` | `BOOLEAN` | Default `true` |
| `updated_at` | `TIMESTAMPTZ` | Waktu terakhir disinkronkan |

Index: `idx_idx_emiten_code`, `idx_idx_emiten_sector`, serta index pencarian nama perusahaan.

---

## 4. Sumber Data Daftar Emiten IDX
- **Sumber Utama (Online 1x Sync)**: Fetch daftar emiten resmi IDX / mirror JSON publik (mis. endpoint daftar saham BEI / dataset terbuka IDX lengkap 900+ emiten) -> upsert ke `idx_emiten`.
- **Fallback Bawaan (Offline Seed)**: Bundel file JSON `backend/app/data/idx_emiten_seed.json` berisi daftar emiten Indonesia populer & lengkap (LQ45, IDX80, Kompas100, dan seluruh emiten aktif BEI) sehingga **tanpa internet pun katalog langsung terisi** saat migrasi/seed pertama.

---

## 5. Perubahan Backend (FastAPI)

| Method & Endpoint | Fungsi |
| --- | --- |
| `GET /api/v1/stocks/idx` | Daftar semua emiten IDX dengan parameter `q` (cari kode/nama), `sector`, `page` (default 1), `limit` (default 30), `with_prices` (opsional, melampirkan harga dari `stock_price_cache`), serta `in_watchlist` (boolean per user). |
| `GET /api/v1/stocks/idx/sectors` | Mengembalikan daftar unik sektor beserta jumlah emiten per sektor. |
| `POST /api/v1/stocks/idx/sync` | Memuat/memperbarui tabel `idx_emiten` dari sumber online atau seed lokal (disimpan permanen ke DB). |
| `POST /api/v1/stocks/idx/quote-batch` | Mengambil harga live untuk daftar simbol yang sedang tampil di layar (maks 30 simbol per request) dan menyimpannya ke `stock_price_cache` (skip simbol yang cache-nya < 15 menit). |

---

## 6. Perubahan Frontend (React / `StocksPage.tsx`)
Menambahkan 2 tab rapi di halaman **Stocks**:
1. **Tab 1 — Portofolio & Watchlist** (tampilan saat ini: ringkasan portofolio IDR/USD, daftar watchlist pribadi, target beli/jual, grafik).
2. **Tab 2 — Semua Emiten IDX (~900+ Saham)**:
   - **Search Bar Instan** (`Cari kode BBCA, BBRI, atau nama perusahaan...`) dengan *debounce* 250ms.
   - **Chip Filter Sektor** (`Semua`, `Keuangan`, `Energi`, `Teknologi`, `Barang Konsumen`, dll.).
   - **Daftar Emiten Berhalaman (Pagination 30/halaman)**:
     - Menampilkan Kode (`BBCA`), Nama Perusahaan, Badge Sektor, Harga Terakhir (`Rp ...`) & `% Perubahan` (auto-fetch batch untuk halaman yang sedang dibuka).
     - Tombol **Grafik** (langsung buka chart interaktif emiten tersebut).
     - Tombol **+ Watchlist** (atau badge **"Di Watchlist"** jika sudah ditambahkan).
   - Tombol **"Sinkronkan Daftar IDX"** di pojok jika user ingin memperbarui daftar emiten IPO terbaru.

---

## 7. Urutan Implementasi & Verifikasi
1. Siapkan dataset seed `backend/app/data/idx_emiten_seed.json` + service `backend/app/services/idx_emiten.py`.
2. Buat model `IdxEmiten` & migrasi Alembic `0004_idx_emiten`.
3. Tambahkan endpoint `/stocks/idx`, `/stocks/idx/sectors`, `/stocks/idx/sync`, dan `/stocks/idx/quote-batch`.
4. Tambahkan unit & integration test di `backend/tests/test_idx_emiten.py` (search, filter sektor, pagination, batch cache).
5. Perbarui `frontend/src/features/stocks/StocksPage.tsx` dengan tab **Semua Emiten IDX**.
6. Verifikasi `alembic upgrade head`, `pytest -v`, dan `npx tsc --noEmit && npm run build`.
