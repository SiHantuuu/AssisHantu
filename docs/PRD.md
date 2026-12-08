# PRD — Personal Assistant & Wealth Management PWA

> Dokumen ini menjawab: **APA** yang dibangun dan kapan setiap fitur dianggap **SELESAI** (*Acceptance Criteria*).
> - Skema data & arsitektur: `docs/ARCHITECTURE.md`
> - Kontrak API, rumus & cron jobs: `docs/API_AND_INTEGRATIONS.md`
> - Standar UI & iOS PWA: `docs/UI_UX_PWA.md`

---

## 1. Ringkasan & Latar Belakang

Aplikasi **Personal Assistant (`AssistHantu`)** berbasis **Progressive Web App (PWA)** yang ringan, *mobile-first* untuk iPhone (Safari *Add to Home Screen*), dan responsif di desktop. Di-hosting secara mandiri (*self-hosted*) di VPS pribadi untuk menggabungkan pengelolaan keuangan menyeluruh (multi-akun, *split bill*, *subscription*, *saving goals*, obligasi, dan saham *real-time*) dengan produktivitas harian (catatan, bank ide, jadwal Yahoo Calendar, dan pelacak siklus pasangan) dalam satu ekosistem privat.

---

## 2. Target Pengguna & Prinsip Produk

- **Single-User Private App:** Dirancang untuk penggunaan pribadi satu pengguna dengan perlindungan login JWT dan kunci PIN opsional.
- **Real-Time Net Worth:** Menggabungkan saldo likuid (bank, e-wallet, tunai), aset pendapatan tetap (obligasi/deposito/emas/reksadana), dan nilai pasar saham *live* dari Yahoo Finance.
- **Proaktif via Web Push:** Server VPS mengirim pengingat otomatis ke layar kunci iPhone untuk jadwal penting, tagihan langganan H-2, target harga saham, dan estimasi siklus pasangan.

---

## 3. Daftar Fitur & Acceptance Criteria

### 3.1 Dashboard Utama (Home — Bento Grid)
Menampilkan ringkasan kondisi harian dan finansial secara *real-time* dalam satu layar:
1. **Net Worth & Saldo Likuid:** Total kekayaan bersih (saldo akun + obligasi/aset tetap + portofolio saham), pemasukan/pengeluaran bulan berjalan, dan *savings rate*.
2. **Status Siklus Pasangan:** Indikator fase saat ini (mis. `"Hari ke-14 • Masa Subur"` atau `"H-3 Menuju Periode"`) dilengkapi tombol **blur privasi sekali sentuh**.
3. **Agenda Terdekat:** 3 tanggal penting terdekat beserta hitung mundur hari.
4. **Watchlist Saham Mini:** 3–5 emiten pilihan dengan harga terakhir dan persentase perubahan harian.
5. **Quick Action:** Tombol cepat untuk Catat Transaksi, Scan Struk, Tambah Ide, dan Tulis Note.

**Acceptance Criteria:**
- [ ] Seluruh ringkasan dimuat dalam 1 request (`GET /api/v1/dashboard/summary`) dengan skeleton loader.
- [ ] Toggle Privacy Blur menyamarkan seluruh nominal uang dan teks status siklus secara instan.

---

### 3.2 Modul Money Management & Wealth
- **Multi-Account & Transfer:** Kelola banyak akun (`bank`, `ewallet`, `cash`), pantau saldo masing-masing dan total keseluruhan, serta transfer antar akun sendiri (termasuk dukungan biaya admin transfer).
- **Income, Salary & Expenses:** Catat gaji/pendapatan rutin (`is_recurring_salary`) dan non-rutin, serta pengeluaran berkategori lengkap dengan catatan dan koordinat lokasi opsional (GPS browser).
- **Budgeting:** Atur batas anggaran bulanan per kategori pengeluaran dengan indikator progres visual (*aman* `< 80%`, *mendekati limit* `80–100%`, *overbudget* `> 100%`).
- **Scan Struk (Real OCR/AI Vision):** Foto atau unggah struk belanja dari iPhone -> backend mengekstrak nama toko, tanggal, total, dan daftar item -> tampilkan layar konfirmasi/edit manual sebelum disimpan ke `transactions` atau langsung diteruskan ke *Split Bill*.
- **Split Bill & Reimburse/Utang (`debts`):** Bagi tagihan berdasarkan item/orang (termasuk pembagian pajak & biaya layanan secara proporsional). Sistem otomatis membuat catatan piutang (`receivable`) atau utang (`payable`) serta melacak status pelunasan (`unpaid`, `partial`, `paid`). Pelunasan otomatis tercatat sebagai transaksi ke akun terkait.
- **Subscription Tracker:** Catat langganan rutin (Spotify, iCloud, AI tools, gym, dll) dengan nominal, siklus (`weekly`, `monthly`, `yearly`), dan tanggal tagih. Menampilkan total biaya per bulan/tahun, mengirim **notifikasi H-2**, dan otomatis mencatat pengeluaran saat jatuh tempo.
- **Saving Goals & Smart Saving Planner:** Buat target tabungan dengan *deadline*, setor tabungan bertahap, dan pantau progres. *Smart Planner* menganalisis rata-rata pemasukan, pengeluaran rutin, dan beban *subscription* untuk menilai apakah target realistis, serta memberi rekomendasi nominal bulanan atau perpanjangan durasi alternatif.
- **Obligasi & Aset Pendapatan Tetap (`fixed_investments`):** Catat investasi non-saham (SBN/obligasi, deposito, emas, reksadana) beserta modal, persentase kupon/bunga tahunan, dan tanggal jatuh tempo untuk menghitung estimasi *return* bulanan dan total *return*.
- **Reports & Analytics:** Grafik pengeluaran per kategori, *cash flow* bulanan (*income vs expense*), *savings rate*, perkembangan tabungan, dan tren *net worth*.

**Acceptance Criteria:**
- [ ] Membuat, mengubah, atau menghapus transaksi otomatis memperbarui `wallets.balance` via PostgreSQL trigger tanpa selisih.
- [ ] Split bill membagi pajak & fee secara proporsional; menghapus split bill menghapus `debts` terkait secara atomik.
- [ ] Pelunasan utang/piutang (parsial maupun penuh) otomatis mencatat transaksi ke wallet terpilih dan memperbarui status `debts`.
- [ ] Scan struk yang gagal/timeout tetap memungkinkan pengguna mengisi form transaksi/split bill secara manual.

---

### 3.3 Modul Pantauan Saham (Yahoo Finance)
- **Watchlist & Kepemilikan Opsional:** Tambah/hapus emiten saham Indonesia (akhiran `.JK`, mis. `BBCA.JK`, `BBNI.JK`) maupun global (`AAPL`, `NVDA`), serta opsional jumlah kepemilikan (lot untuk `.JK` / lembar untuk global) & harga rata-rata beli untuk kalkulasi *unrealized P/L* yang masuk ke *Net Worth*.
- **Data Pasar & Grafik Historis:** Harga terkini, perubahan nominal & persentase harian, serta grafik interaktif (`1D`, `1W`, `1M`, `3M`, `1Y`) menggunakan `lightweight-charts`.
- **Target Harga (Price Alert):** Simpan target beli/jual dan kirim notifikasi Web Push ke iPhone saat harga pasar menyentuh target (maksimal 1x per hari per emiten via `last_alert_date`).

**Acceptance Criteria:**
- [ ] Untuk saham `.JK`, UI menerima input dalam **lot** dan mengonversinya ke `owned_shares = lot * 100` agar nilai portofolio akurat.
- [ ] Nilai saham USD dikonversi menggunakan kurs `USDIDR=X` ter-cache saat dijumlahkan ke *Net Worth* IDR.

---

### 3.4 Modul Tanggal Penting (Yahoo Calendar Sync)
- Sinkronisasi berkala dengan **Yahoo Calendar** menggunakan *private iCal URL (`.ics`)* atau protokol **CalDAV**.
- Dukungan penambahan/edit/hapus acara manual (ulang tahun, *anniversary*, tenggat waktu).
- Tampilan kalender bulanan + daftar *countdown* dengan pengingat otomatis (`H-7`, `H-3`, `H-1`, hari-H).

**Acceptance Criteria:**
- [ ] Sinkronisasi Yahoo Calendar bersifat idempoten (upsert berdasarkan `external_uid`) dan tidak menimpa acara `source = 'manual'`.
- [ ] Kegagalan koneksi Yahoo Calendar menampilkan status error non-blocking tanpa menghapus data lokal yang sudah tersinkron.

---

### 3.5 Modul Period Calendar (Partner Cycle Tracker)
- **Pencatatan Siklus:** Catat tanggal mulai & selesai haid, intensitas aliran (`light`, `medium`, `heavy`), *mood*, gejala (*symptoms*), dan catatan khusus.
- **Prediksi Otomatis:** Estimasi tanggal mulai siklus berikutnya, hari ovulasi, jendela masa subur (*fertile window*), dan fase PMS berdasarkan rata-rata riwayat siklus aktual (default 28 hari jika riwayat `< 2` siklus).
- **Kalender Visual & Pengingat:** Penanda warna berbeda di kalender + notifikasi Web Push otomatis H-2 sebelum fase PMS atau estimasi hari pertama haid.

**Acceptance Criteria:**
- [ ] Kalender menampilkan penanda warna berbeda untuk: Haid aktual, Prediksi Haid, Masa Subur, Ovulasi, dan PMS.
- [ ] Semua teks sensitif mendukung mode Privacy Blur.

---

### 3.6 Modul Notes
- Editor catatan berbasis Markdown dengan *auto-save* (debounce 1–2 detik) dan dukungan *checklist* (`- [ ]` / `- [x]`).
- Pengelompokan berbasis *tags*, fitur *pin*, arsip, dan pencarian teks penuh (*full-text search*).

**Acceptance Criteria:**
- [ ] Perubahan isi catatan tersimpan otomatis tanpa tombol Save manual, dengan indikator status (`Menyimpan...` / `Tersimpan`).
- [ ] Pencarian menemukan kata kunci baik di judul maupun isi catatan.

---

### 3.7 Modul Idea Vault
- Ruang khusus menampung ide proyek, riset, bisnis, atau konten.
- Tampilan **Kanban** (`Backlog` -> `Exploring` -> `In Progress` -> `Executed` -> `Archived`) dan **List View**.
- Atribut lengkap: judul, deskripsi Markdown, skor prioritas (`low`, `medium`, `high`), *tags*, dan tautan referensi.

**Acceptance Criteria:**
- [ ] Status ide dapat diubah cepat (drag-and-drop atau dropdown status di mobile) dan langsung tersinkron ke backend.
- [ ] Filter berdasarkan prioritas dan tag berfungsi pada tampilan Kanban maupun List View.

---

## 4. Out of Scope (Versi 1)

- Open Banking API (koneksi langsung ke mutasi bank).
- Multi-user / family sharing dalam satu instalasi.
- Konversi kurs otomatis multi-mata uang untuk transaksi harian (asumsi transaksi harian dalam IDR; saham US menampilkan USD sekaligus estimasi IDR di Net Worth).
- Sinkronisasi dua arah (menulis balik event dari aplikasi ke Yahoo Calendar).
