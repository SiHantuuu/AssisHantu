# PLAN_MONEY_MOBILE_UX — Rencana Redesign UX Mobile Modul Money

> **Tujuan:** Mengganti navigasi 8 tab horizontal (*slide/scroll* samping) di halaman `/money` menjadi navigasi *mobile-first* yang ergonomis di satu jempol, bebas *horizontal scroll*, dan terasa seperti aplikasi *mobile banking* / iOS native.

---

## 1. Masalah UX Saat Ini di Layar Mobile (`< 768px`)

1. **8 Sub-Tab Horizontal (`overflow-x-auto`):**
   - Hanya ~2,5–3 tab yang terlihat di layar iPhone (`375px–390px`); 5 menu sisanya tersembunyi di kanan (*out of sight, out of mind*).
   - Berpindah dari `Overview` ke `Investments` atau `Reports` butuh berkali-kali *swipe* horizontal.
2. **Tidak Ada Hirarki Frekuensi Pakai:**
   - Fitur harian (*Dompet* & *Transaksi*) sejajar rata dengan fitur mingguan/bulanan (*Budget*, *Langganan*, *Goals*, *Investasi*, *Laporan*).
3. **Tombol Aksi Tersebar:**
   - `Scan Struk` ada di header atas, sedangkan `+ Dompet` dan `+ Transaksi` ada di dalam kartu `Overview`.
4. **Detail Layout Sempit di Sub-Fitur:**
   - **Filter Transaksi:** `flex-wrap` membuat input bulan, tipe, search, dan tombol `+ Catat` pecah tidak rata di layar kecil.
   - **Form Item Split Bill:** `grid-cols-12` dalam 1 baris membuat kolom harga & nama orang terlalu sempit diketik di HP.
   - **Gesture Back iPhone:** State tab hanya disimpan di `useState`, sehingga *swipe-back* di iOS keluar dari halaman `/money` alih-alih kembali ke tampilan utama Money.

---

## 2. Pilihan Arsitektur Navigasi Baru (Tanpa Slide Samping)

### Opsi A (Direkomendasikan) — **Mobile Banking Hub + Drill-Down View**
Mengadopsi pola aplikasi *mobile banking* modern (seperti Bank Jago / Revolut / Apple Wallet):

```text
+------------------------------------------+
| Money & Wealth                           |
|------------------------------------------|
| [ Total Saldo Likuid: Rp 12.500.000 ]    |
| [ + Transaksi ] [ Scan Struk ] [+Dompet] |
|------------------------------------------|
| Dompet Saya (Grid kompak 2 kolom / list) |
| [ BCA ]  [ GoPay ]  [ Tunai ]            |
|------------------------------------------|
| Menu Keuangan (Grid Bento 2x4 — 1 Tap!)  |
| +------------------+-------------------+ |
| | Riwayat Transaksi| Budget Bulanan    | |
| | Semua mutasi     | 2 kategori aktif  | |
| +------------------+-------------------+ |
| | Split & Utang    | Langganan         | |
| | Piutang aktif    | Rp 250rb / bln    | |
| +------------------+-------------------+ |
| | Goals & Planner  | Investasi Tetap   | |
| | 3 target aktif   | SBN / Deposito    | |
| +------------------+-------------------+ |
| | Laporan & Grafik (Full-width card)   | |
| +--------------------------------------+ |
|------------------------------------------|
| 5 Transaksi Terakhir  [Lihat Semua ->]   |
+------------------------------------------+
```

- **Cara Kerja di Mobile (`< 768px`):**
  - Saat membuka `/money`, pengguna langsung melihat **Hub Utama**: Saldo Likuid + Quick Actions + Dompet + **Grid Bento Menu** (semua fitur terlihat sekaligus dalam 1 layar tanpa geser samping!) + preview 5 transaksi terakhir.
  - Saat mengetuk salah satu menu (mis. `Split & Utang`), tampilan masuk ke sub-halaman `/money?tab=split` dengan **Sticky Sub-Header**: tombol `← Kembali` di kiri + dropdown *Quick Jump* di kanan (bisa lompat langsung ke sub-menu lain dalam 1 ketuk, dan *swipe-back* iOS otomatis kembali ke Hub `/money`).
- **Cara Kerja di Desktop (`>= 768px`):**
  - Tetap super cepat: menggunakan **Segmented / Grouped Sub-Navigation** yang muat penuh dalam 1 baris rapi atau *side-rail* kiri tanpa perlu kembali ke Hub.

---

### Opsi B — **iOS 3-Segment Control + Sub-Grid**
Mengelompokkan 8 fitur ke dalam **3 tab utama berukuran sama (`grid-cols-3`, 100% lebar layar, tanpa scroll)**:

1. **`Kas` (Harian):** Dompet + Riwayat Transaksi (dengan toggle `Dompet` | `Transaksi`).
2. **`Rencana` (Bulanan):** Grid 2x2 kompak di bagian atas untuk memilih `Budgets`, `Split & Utang`, `Langganan`, atau `Goals & Planner` dalam 1 ketukan.
3. **`Aset & Laporan` (Kekayaan):** Toggle 2 arah (`Investasi Tetap` | `Laporan Grafik`).

---

## 3. Perbaikan Ergonomi Mobile Tambahan (Berlaku untuk Opsi A maupun B)

1. **Sinkronisasi URL (`useSearchParams` — `/money?tab=<id>`):**
   - Mendukung tombol *Back* browser & *swipe-back* Safari iOS secara alami.
2. **Hero Card & Quick Actions Terpadu:**
   - Menggabungkan tombol `+ Transaksi`, `Scan Struk`, dan `+ Dompet` dalam satu baris tombol proporsional tepat di bawah angka Total Saldo Likuid.
3. **Perapian Filter `TransactionsTab` di Mobile:**
   - Baris 1: Input Search penuh + tombol `+ Catat`.
   - Baris 2: Grid 2 kolom rata (`Bulan` & `Tipe Transaksi`).
4. **Perapian Form Item `SplitDebtsTab` di Mobile:**
   - Mengubah baris item dari `grid-cols-12` sempit menjadi kartu item ringkas 2 baris di mobile (Baris 1: Nama Item + tombol hapus item; Baris 2: Input Harga + Input Nama Orang).
5. **Update Dokumentasi:**
   - Menyesuaikan bagian navigasi `/money` pada `docs/UI_UX_PWA.md` agar dokumentasi tetap sinkron dengan kode.

---

## 4. Rencana Perubahan File & Eksekusi

1. **`frontend/src/features/money/MoneyPage.tsx`**
   - Ganti ribbon `overflow-x-auto` 8 tab dengan arsitektur navigasi terpilih (Opsi A Hub + Drill-Down + Desktop Nav, atau Opsi B 3-Segment) berbasis `useSearchParams`.
2. **`frontend/src/features/money/components/MoneyOverviewTab.tsx`**
   - Integrasikan tombol `Scan Struk` ke Hero Saldo Card, tambahkan Bento Menu Grid (jika Opsi A) beserta ringkasan angka *live* singkat & preview 5 transaksi terakhir.
3. **`frontend/src/features/money/components/TransactionsTab.tsx`**
   - Rapikan layout bar filter menjadi responsif 2 baris di mobile.
4. **`frontend/src/features/money/components/SplitDebtsTab.tsx`**
   - Rapikan form input daftar item Split Bill agar lega diketik di layar HP + tombol hapus per baris item.
5. **`docs/UI_UX_PWA.md`**
   - Perbarui spesifikasi sub-navigasi `/money`.
6. **Verification Gate:**
   - Jalankan `npx tsc --noEmit && npm run build` untuk memastikan zero TypeScript/build error.
