# UI_UX_PWA — Design System, Layout & iOS PWA Specification

> Dokumen ini menjawab: **SEPERTI APA** tampilan, navigasi, interaksi, dan persyaratan teknis PWA agar terasa *native* di iPhone Safari (Add to Home Screen) sekaligus nyaman di desktop.

---

## 1. Prinsip Antarmuka & Design Tokens

- **Gaya Visual:** Clean, kontras tinggi, *dark-first* ala iOS Native / Linear dengan sudut membulat lembut (`rounded-2xl` untuk card, `rounded-xl` untuk input/button) dan border halus (`1px`).
- **Tema:** Dark Mode sebagai default (`class="dark"` pada `<html>`), dengan toggle Light Mode yang tersimpan di `uiStore` (`localStorage`).

### Palet Warna Semantik (Tailwind CSS v4)

| Peran | Dark Mode (Default) | Light Mode |
| :--- | :--- | :--- |
| **Background Canvas** | `#09090B` (`zinc-950`) | `#F8FAFC` (`slate-50`) |
| **Surface / Card** | `#18181B` (`zinc-900`) | `#FFFFFF` (`white`) |
| **Surface Elevated / Modal** | `#27272A` (`zinc-800`) | `#F1F5F9` (`slate-100`) |
| **Border Halus** | `zinc-800` | `slate-200` |
| **Primary Accent** | `indigo-500` / `violet-500` | `indigo-600` |
| **Income / Profit / Aman** | `emerald-400` / `emerald-500` | `emerald-600` |
| **Expense / Loss / Overbudget** | `rose-400` / `rose-500` | `rose-600` |
| **Warning / Mendekati Limit** | `amber-400` / `amber-500` | `amber-600` |

### Kode Warna Fase Period Calendar
- **Haid Aktual:** `rose-500` (solid pill / dot)
- **Prediksi Haid:** `rose-500/30` (dashed border)
- **Masa Subur (*Fertile Window*):** `teal-500/30`
- **Hari Ovulasi:** `teal-400` (ring / star indicator)
- **Fase PMS:** `amber-500/30`

### Tipografi & Formatting Angka
- **Font:** System UI stack (`-apple-system, BlinkMacSystemFont, "Inter", sans-serif`) agar ringan dan native di iOS.
- **Angka Wajib `tabular-nums`:** Terapkan `font-variant-numeric: tabular-nums` (class Tailwind `tabular-nums`) pada seluruh saldo, harga saham, persentase, dan countdown.
- **Rupiah:** Gunakan helper `formatIDR(value)` berbasis `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })`.

---

## 2. Persyaratan Wajib iOS PWA

### 2.1 Meta Tag di `frontend/index.html`
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="AssistHantu" />
<meta name="theme-color" content="#09090B" media="(prefers-color-scheme: dark)" />
<meta name="theme-color" content="#F8FAFC" media="(prefers-color-scheme: light)" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
```

### 2.2 Safe Area iOS (`frontend/src/index.css`)
Agar header tidak tertutup *Dynamic Island / Notch* dan BottomNav tidak tertutup *Home Indicator*:
```css
:root {
  --sat: env(safe-area-inset-top);
  --sab: env(safe-area-inset-bottom);
  --sal: env(safe-area-inset-left);
  --sar: env(safe-area-inset-right);
}
.pt-safe { padding-top: max(1rem, env(safe-area-inset-top)); }
.pb-safe { padding-bottom: max(0.75rem, env(safe-area-inset-bottom)); }
```

### 2.3 Konfigurasi `vite-plugin-pwa` & Custom Service Worker (`sw.ts`)
- Gunakan `strategies: 'injectManifest'`, `srcDir: 'src'`, `filename: 'sw.ts'`.
- Manifest wajib menyertakan:
  - `display: 'standalone'`
  - `start_url: '/'`
  - `icons`: `192x192`, `512x512`, dan `512x512` (`purpose: 'maskable'`).
- `sw.ts` wajib menangani event:
  - `push`: parse JSON `{ title, body, url, tag }` lalu panggil `self.registration.showNotification(title, { body, icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', data: { url }, tag })`.
  - `notificationclick`: tutup notifikasi, fokus ke jendela aplikasi yang sudah terbuka atau buka `event.notification.data.url`.

### 2.4 UX Aktivasi Web Push di iOS Safari
- iOS (`16.4+`) hanya mengizinkan `Notification.requestPermission()` jika aplikasi berjalan dalam mode **Standalone** (`window.matchMedia('(display-mode: standalone)').matches` atau `navigator.standalone === true`).
- Di halaman Settings -> Notifikasi:
  - Jika dibuka di browser biasa (non-standalone iOS), tampilkan panduan singkat *"Ketuk Share -> Add to Home Screen untuk mengaktifkan notifikasi iPhone"*.
  - Jika sudah standalone, tampilkan tombol *"Aktifkan Notifikasi Push"* yang dipicu oleh klik user langsung (iOS menolak prompt otomatis tanpa gesture).

---

## 3. Navigasi & Peta Rute

### Navigasi Adaptif
- **Mobile (`< 768px`):**
  - **Fixed Bottom Navigation Bar** (5 item): `Home` (`/`), `Money` (`/money`), `Stocks` (`/stocks`), `Calendar` (`/calendar`), `Workspace` (`/workspace`).
  - **Floating Quick Action Button (`+`)** di sudut kanan bawah (di atas BottomNav) yang membuka **Bottom Sheet** berisi 4 aksi cepat: *Catat Transaksi*, *Scan Struk*, *Tambah Ide*, *Tulis Note*.
- **Desktop (`>= 768px`):**
  - **Collapsible Sidebar** di kiri dengan 5 menu utama + tombol Quick Action + shortcut `Settings` (`/settings`) + toggle Theme & Privacy Blur di bagian bawah sidebar.

### Peta Rute Frontend (`react-router-dom`)
| Path | Halaman | Keterangan |
| :--- | :--- | :--- |
| `/login` | Login Screen | Public; redirect ke `/` jika sudah login |
| `/` | Dashboard Home | Bento Grid: Net Worth, Period Status, Upcoming Events, Mini Watchlist, Quick Actions |
| `/money` | Money & Wealth | Mobile: Hub Bento (`Overview` + grid menu tanpa *horizontal scroll*) & *drill-down* `/money?tab=<id>` dengan tombol `← Kembali` + *quick jump*. Desktop: Tab bar penuh 1-klik (`Overview`, `Transactions`, `Budgets`, `Split & Debts`, `Subscriptions`, `Goals & Planner`, `Investments`, `Reports`). |
| `/stocks` | Stock Watchlist | Daftar watchlist, P/L portofolio, detail grafik `lightweight-charts`, price alert |
| `/calendar` | Calendar & Period | Switcher tab: `Tanggal Penting (Yahoo Sync)` dan `Period Calendar` |
| `/workspace` | Notes & Idea Vault | Switcher tab: `Notes (Markdown)` dan `Idea Vault (Kanban / List)` |
| `/settings` | Settings | Keamanan (PIN Lock), Sinkronisasi Yahoo Calendar, Web Push, Tema, Kurs USD/IDR |

---

## 4. Komponen & Pola UX Wajib

1. **Privacy Blur (`<PrivacyBlur>`):**
   - Dikontrol oleh `uiStore.privacyBlur` (toggle tombol mata di top bar Dashboard & Sidebar).
   - Saat aktif, menambahkan class `blur-md select-none transition-[filter]` pada angka nominal uang dan teks fase siklus pasangan.
2. **PIN Lock Overlay (`<PinLockModal>`):**
   - Jika `pin_enabled` aktif di akun, saat app dibuka ulang atau kembali dari background setelah > 5 menit, tampilkan keypad numerik 4–6 digit fullscreen yang memverifikasi ke `POST /api/v1/auth/verify-pin`.
3. **3-State Rule di Setiap Widget/Halaman:**
   - **Loading:** Skeleton pulse berbentuk menyerupai konten asli (hindari spinner polos di tengah layar kosong).
   - **Empty State:** Ikon `lucide-react`, 1 kalimat penjelas, dan 1 tombol CTA primer (mis. *"+ Tambah Dompet Pertama"*).
   - **Error State:** Pesan ringkas + tombol *"Coba Lagi"* (`refetch()`).
4. **Form & Input Mobile-Friendly:**
   - Input nominal uang memakai `inputMode="numeric"` agar memunculkan keypad angka di iOS.
   - Modal form di mobile dirender sebagai **Bottom Sheet** (slide-up) agar nyaman dijangkau ibu jari; di desktop dirender sebagai centered Dialog.
5. **Fallback Manual OCR Struk:**
   - Setelah foto/upload struk, tampilkan layar review yang bisa diedit (nama toko, tanggal, total, daftar item). Jika OCR gagal/timeout, tampilkan banner kuning *"OCR gagal membaca struk, silakan isi manual"* tanpa menutup form.
