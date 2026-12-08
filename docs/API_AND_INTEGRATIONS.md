# API_AND_INTEGRATIONS — Kontrak API, Algoritma & Background Jobs

> Dokumen ini menjawab: **BAGAIMANA KONTRAK DATA & LOGIKA BACKEND** bekerja (endpoint REST `/api/v1/*`, rumus bisnis, integrasi pihak ketiga, dan jadwal cron APScheduler).

---

## 1. Konvensi API Global

- **Base URL:** `/api/v1`
- **Autentikasi:** `Authorization: Bearer <jwt_token>` pada semua endpoint kecuali `GET /api/v1/health` dan `POST /api/v1/auth/login`.
- **Format Error Standar:**
  ```json
  { "detail": "Pesan error singkat yang mudah dipahami", "code": "VALIDATION_ERROR" }
  ```
- **Format Waktu & Angka:**
  - Timestamp dikirim dalam ISO-8601 UTC (`2026-05-01T07:30:00Z`), date dalam `YYYY-MM-DD`, bulan dalam `YYYY-MM`.
  - Nominal uang di backend dihitung dengan `Decimal` dan dikembalikan sebagai angka desimal akurat (frontend selalu memformat dengan `formatIDR`).
- **Pagination (untuk daftar panjang seperti `/transactions`):** Query `?limit=50&offset=0`, response `{ "items": [...], "total": 120, "limit": 50, "offset": 0 }`.

---

## 2. Kontrak Endpoint REST (`/api/v1`)

### 2.1 System & Auth
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/health` | Healthcheck server & koneksi DB (`{"status": "ok", "db": "ok"}`) |
| `POST` | `/auth/login` | Body `{username, password}` -> `{access_token, token_type, has_pin}` |
| `GET` | `/auth/me` | Profil user saat ini (`{id, username, has_pin}`) |
| `POST` | `/auth/pin` | Set / ubah / hapus PIN (`{pin: "123456" \| null, current_password}`) |
| `POST` | `/auth/verify-pin` | Verifikasi PIN (`{pin}`) -> `{valid: true}` atau `401` |

### 2.2 Dashboard
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/dashboard/summary` | Agregat 1x fetch untuk Bento Grid: `net_worth`, `liquid_balance`, `fixed_investment_total`, `stock_portfolio_idr`, `monthly_income`, `monthly_expense`, `savings_rate_percent`, `period_status`, `upcoming_events` (top 3), `mini_watchlist` (top 5) |

### 2.3 Money Management & Wealth
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET/POST` | `/wallets` | List semua wallet + total saldo likuid / buat wallet baru (`initial_balance` opsional -> dibuat sebagai transaksi `income` kategori `"Saldo Awal"` jika `> 0`) |
| `PATCH/DELETE` | `/wallets/{id}` | Edit nama/tipe/warna/ikon (bukan `balance`!) / hapus wallet (gagal `409` jika masih punya transaksi) |
| `GET/POST` | `/categories` | List kategori (`?type=income\|expense`) / tambah kategori custom |
| `DELETE` | `/categories/{id}` | Hapus kategori custom |
| `GET/POST` | `/transactions` | Filter `?month=YYYY-MM&type=&wallet_id=&category_id=&search=&limit=&offset=` / buat transaksi (`income`, `expense`, `transfer`) |
| `PATCH/DELETE` | `/transactions/{id}` | Update atau hapus transaksi (Trigger DB otomatis sinkronisasi saldo wallet) |
| `GET/PUT` | `/budgets` | `?month=YYYY-MM`: list anggaran per kategori + realisasi `spent`, `remaining`, `percent`, `status` (`safe`\|`warning`\|`overbudget`) / upsert limit anggaran |
| `DELETE` | `/budgets/{id}` | Hapus target anggaran |
| `GET/POST` | `/subscriptions` | List langganan + `monthly_equivalent_total` & `yearly_equivalent_total` / tambah langganan |
| `PATCH/DELETE` | `/subscriptions/{id}` | Edit / nonaktifkan / hapus langganan |
| `GET/POST` | `/saving-goals` | List target tabungan + progress % / buat target baru |
| `PATCH/DELETE` | `/saving-goals/{id}` | Edit target / status |
| `POST` | `/saving-goals/{id}/contribute` | Body `{amount, wallet_id?}`: tambah `current_amount` (otomatis ubah status ke `achieved` jika `>= target_amount`) |
| `POST` | `/saving-goals/smart-plan` | Body `{target_amount, current_amount, deadline}` -> hasil analisis *Smart Saving Planner* (lihat Bagian 3.3) |
| `GET/POST` | `/split-bills` | List riwayat split bill / buat split bill baru (atomik: buat `transactions` opsional + `split_bills` + `split_bill_items` + `debts`) |
| `PATCH/DELETE` | `/split-bills/{id}` | Edit / hapus split bill (atomik memperbarui/menghapus `debts` terkait) |
| `GET/POST` | `/debts` | Filter `?type=receivable\|payable&status=` / catat utang atau piutang manual |
| `POST` | `/debts/{id}/pay` | Body `{amount, wallet_id, note?}`: bayar parsial/penuh -> atomik update `paid_amount`, `status`, dan insert `transactions` (`income` jika `receivable`, `expense` jika `payable`) |
| `DELETE` | `/debts/{id}` | Hapus catatan utang/piutang manual |
| `GET/POST` | `/fixed-investments` | List obligasi/deposito/emas/reksadana + estimasi return bulanan & tahunan / tambah aset |
| `PATCH/DELETE` | `/fixed-investments/{id}` | Edit / hapus aset pendapatan tetap |
| `POST` | `/receipts/scan` | Multipart `file` (`image/*`, maks 10 MB) -> simpan file & ekstrak OCR `{merchant, date, total, tax_and_fee, items: [{name, price}], receipt_image_url, ocr_status}` |
| `GET` | `/reports/overview` | `?months=6`: breakdown pengeluaran per kategori bulan ini, tren cashflow bulanan (income vs expense & savings rate), tren net worth |

### 2.4 Stocks (Yahoo Finance)
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET/POST` | `/stocks/watchlist` | List watchlist bergabung dengan `stock_price_cache` + kalkulasi P/L / tambah simbol baru (langsung fetch harga awal) |
| `PATCH/DELETE` | `/stocks/watchlist/{id}` | Update `owned_shares`, `avg_buy_price`, `target_buy_price`, `target_sell_price`, `alert_enabled`, `notes` / hapus emiten |
| `GET` | `/stocks/{symbol}/history` | `?range=1D\|1W\|1M\|3M\|1Y` -> array OHLC untuk `lightweight-charts` |
| `POST` | `/stocks/refresh` | Paksa refresh cache harga seluruh watchlist + kurs `USDIDR=X` |

### 2.5 Calendar & Period Tracker
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET/POST` | `/calendar/events` | `?start=YYYY-MM-DD&end=YYYY-MM-DD` / buat acara manual |
| `PATCH/DELETE` | `/calendar/events/{id}` | Edit / hapus acara manual |
| `POST` | `/calendar/sync-yahoo` | Paksa sinkronisasi manual dari Yahoo Calendar (`.ics` / CalDAV) |
| `GET/POST` | `/period/cycles` | List riwayat siklus (terbaru di atas) + objek `prediction` / catat siklus baru |
| `PATCH/DELETE` | `/period/cycles/{id}` | Edit `end_date`, `flow_intensity`, `symptoms`, `mood`, `notes` / hapus siklus |

### 2.6 Notes, Idea Vault, Push & Settings
| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET/POST` | `/notes` | Filter `?q=&tag=&archived=false` (diurutkan `is_pinned DESC, updated_at DESC`) / buat note |
| `PATCH/DELETE` | `/notes/{id}` | Auto-save judul/konten/tags/pin/arsip / hapus note |
| `GET/POST` | `/ideas` | Filter `?status=&priority=&tag=` / buat ide baru |
| `PATCH/DELETE` | `/ideas/{id}` | Update status Kanban, prioritas, deskripsi, tags / hapus ide |
| `GET/POST` | `/career/applications` | Filter `?q=&stage=&has_reached_out=&needs_followup=` + summary KPI / tambah lamaran |
| `PATCH/DELETE` | `/career/applications/{id}` | Update tahap, status RO, catatan (reset timer follow-up) / hapus lamaran |
| `POST` | `/career/applications/{id}/touch` | Catat follow-up cepat & reset timer 7/14 hari |
| `POST` | `/career/scan-screenshot` | Multipart `file` -> ekstrak OCR lowongan kerja + fallback manual |
| `GET` | `/push/vapid-key` | Mengembalikan `{public_key}` untuk registrasi `PushManager` frontend |
| `POST` | `/push/subscribe` | Simpan/upsert `{endpoint, keys: {p256dh, auth}, device_label}` |
| `POST` | `/push/test` | Kirim 1 notifikasi uji ke semua perangkat terdaftar |
| `GET/PUT` | `/settings` | Baca/simpan konfigurasi `app_settings` (`yahoo_calendar`, `usd_idr_rate`, `period_prefs`) |

---

## 3. Rumus & Algoritma Bisnis

### 3.1 Net Worth & Savings Rate
- `liquid_balance` = `SUM(wallets.balance)`
- `fixed_investment_total` = `SUM(fixed_investments.principal_amount)`
- `stock_portfolio_idr` = untuk setiap saham dengan `owned_shares > 0`:
  - Jika `currency == 'IDR'`: `owned_shares * current_price`
  - Jika `currency == 'USD'`: `owned_shares * current_price * usd_idr_rate`
- `net_worth` = `liquid_balance + fixed_investment_total + stock_portfolio_idr`
- `savings_rate_percent` (bulan berjalan) = jika `monthly_income > 0` maka `((monthly_income - monthly_expense) / monthly_income) * 100`, selain itu `0`.

### 3.2 Split Bill Proporsional & Debts
1. Hitung `subtotal_items = SUM(item.price)` dan per orang `person_items_sum[p]`.
2. Untuk setiap orang `p`:
   - `share_ratio = person_items_sum[p] / subtotal_items` (jika `subtotal_items > 0`, selain itu bagi rata).
   - `person_total[p] = round_decimal(person_items_sum[p] + (tax_and_fee * share_ratio), 2)`.
3. Untuk setiap `p != 'Me'` dengan `person_total[p] > 0`, buat baris `debts(type='receivable', person_name=p, amount=person_total[p], split_bill_id=sb.id)`.
4. Jika `paid_by_wallet_id` diisi, catat 1 transaksi `expense` sebesar `total_amount` di wallet tersebut dan simpan `transaction_id` di `split_bills`.

### 3.3 Smart Saving Planner
Input: `target_amount`, `current_amount`, `deadline`.
1. Hitung `remaining = max(0, target_amount - current_amount)` dan `months_left = max(1, ceil((deadline - today).days / 30))`.
2. Hitung `required_monthly = remaining / months_left`.
3. Ambil rata-rata 3 bulan terakhir (atau bulan tersedia jika `< 3`):
   - `avg_monthly_income`: rata-rata transaksi `income` per bulan.
   - `avg_monthly_expense`: rata-rata transaksi `expense` per bulan.
   - `monthly_subscriptions`: total langganan aktif yang dinormalisasi ke bulanan (`weekly * 4.33`, `monthly * 1`, `yearly / 12`).
4. Hitung `estimated_monthly_surplus = max(0, avg_monthly_income - avg_monthly_expense)`.
5. Evaluasi status:
   - `feasible` jika `required_monthly <= estimated_monthly_surplus * 0.7`
   - `tight` jika `required_monthly <= estimated_monthly_surplus`
   - `unrealistic` jika `required_monthly > estimated_monthly_surplus`
6. Rekomendasi:
   - `recommended_monthly_saving = round(estimated_monthly_surplus * 0.6)` (jika `> 0`)
   - `suggested_months = ceil(remaining / recommended_monthly_saving)` dan `suggested_deadline = today + suggested_months * 30 hari`.

### 3.4 Estimasi Return Fixed Investments
- `estimated_annual_return = principal_amount * (annual_yield_percent / 100)`
- `estimated_monthly_return = estimated_annual_return / 12`

### 3.5 Prediksi Siklus Period Calendar
1. Ambil maksimal 6 siklus terakhir (`period_cycles` urut `start_date DESC`).
2. Jika jumlah siklus `>= 2`: hitung selisih hari antar `start_date` berurutan, buang outlier ekstrem (`< 20` atau `> 45` hari), lalu ambil rata-rata dibulatkan -> `avg_cycle_length` (fallback `28`).
3. Hitung `avg_period_length` dari siklus yang memiliki `end_date` (fallback `5`).
4. Dari siklus terakhir (`last_start`):
   - `next_period_start = last_start + avg_cycle_length`
   - `next_period_end = next_period_start + avg_period_length - 1`
   - `ovulation_date = next_period_start - 14 hari`
   - `fertile_window = [ovulation_date - 5 hari, ovulation_date + 1 hari]`
   - `pms_window = [next_period_start - 5 hari, next_period_start - 1 hari]`
   - `current_cycle_day = (today - last_start).days + 1`
   - Status fase hari ini: `"Menstruasi"` | `"Masa Subur"` | `"Ovulasi"` | `"Fase PMS"` | `"Fase Folikuler / Luteal"`.

### 3.6 Pipeline Scan Struk (OCR)
1. Terima upload gambar -> validasi MIME (`jpeg/png/webp`) & ukuran (`<= 10 MB`) -> simpan ke `UPLOAD_DIR/<uuid>.<ext>`.
2. Panggil AI Vision API (`AI_VISION_PROVIDER`, timeout 25 detik) dengan prompt terstruktur agar mengembalikan JSON ketat:
   ```json
   {"merchant": "string", "date": "YYYY-MM-DD", "total": 0, "tax_and_fee": 0, "items": [{"name": "string", "price": 0}]}
   ```
3. Jika API Key kosong, request timeout, atau JSON tidak valid -> fallback kembalikan `ocr_status: "failed"` beserta `receipt_image_url` dan nilai kosong agar frontend langsung membuka form edit manual.

---

## 4. Jadwal Background Jobs (APScheduler — `Asia/Jakarta`)

Semua job terdaftar di `backend/app/jobs/scheduler.py` dan dijalankan via FastAPI lifespan.

| Job ID | Jadwal (WIB) | Tugas | Idempotency Guard |
| :--- | :--- | :--- | :--- |
| `sync_stock_prices` | Setiap 15 menit (Sen–Jum, 08:00–17:00 & 20:00–04:00) | Fetch harga terbaru watchlist via `yfinance` + kurs `USDIDR=X`, update `stock_price_cache`, cek `target_buy_price`/`target_sell_price` & kirim Web Push | `stock_watchlist.last_alert_date != today` |
| `process_subscriptions` | Harian `07:00` | 1) Kirim Push H-`reminder_days_before` untuk langganan aktif; 2) Jika `next_billing_date <= today` & `auto_record_expense=True`, buat transaksi `expense` dan majukan `next_billing_date` | `last_notified_date != today` & update `next_billing_date` atomik |
| `sync_yahoo_calendar` | Setiap 6 jam (`00:05, 06:05, 12:05, 18:05`) | Fetch `.ics` / CalDAV dari `app_settings['yahoo_calendar']`, parse recurring events (+90 hari), upsert ke `calendar_events` berdasarkan `external_uid` | `UNIQUE(external_uid)`, tidak menyentuh `source='manual'` |
| `send_calendar_reminders` | Harian `07:30` | Cek acara dengan selisih hari `in reminder_days_before` (mis. H-7, H-3, H-1, H-0), kirim Web Push | `calendar_events.last_notified_date != today` |
| `send_period_reminders` | Harian `08:00` | Hitung prediksi siklus; kirim Push jika hari ini = H-2 sebelum `pms_window[0]` atau H-2 sebelum `next_period_start` | Simpan `last_period_notified_date` di `app_settings` |

---

## 5. Catatan Integrasi Pihak Ketiga

- **Yahoo Finance (`yfinance`):** Bungkus panggilan sinkron `yfinance` di `asyncio.to_thread(...)` agar tidak memblokir event loop FastAPI; gunakan batch download `yf.Tickers(" ".join(symbols))` untuk hemat waktu.
- **Yahoo Calendar:** Prioritaskan private `.ics` URL (fetch via `httpx.AsyncClient(timeout=15.0)`, parse via `icalendar` + `recurring_ical_events`); sediakan opsi CalDAV (`caldav`) untuk autentikasi App Password Yahoo.
- **Web Push (`pywebpush`):** Kirim ke semua baris `push_subscriptions`. Jika endpoint merespons HTTP `404` atau `410` (*Gone/Expired*), otomatis hapus baris subscription tersebut dari database.
