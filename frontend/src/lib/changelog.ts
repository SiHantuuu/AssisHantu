export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION = '2026.12.29.3';
export const SEEN_VERSION_KEY = 'assisthantu_seen_version';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '2026.12.29.3',
    date: '29 Des 2026',
    title: 'Ruang Bersama Dipindahkan ke Love + Hapus Massal',
    highlights: [
      'Tab Berbagi baru di For Relationship: buat ruang bersama, undang email, lalu centang bagian mana saja yang ingin di-share (Lihat atau Edit).',
      'Ruang bersama kini bisa dihapus satuan maupun hapus massal (bulk delete) dengan satu konfirmasi.',
      'Data Kalkulator & Info Hamil tetap dibatasi hanya izin Lihat saat dibagikan.',
    ],
  },
  {
    version: '2026.12.29.2',
    date: '29 Des 2026',
    title: 'Fitur Baru: For Relationship (Love)',
    highlights: [
      'Tab Pacaran: catatan Do & Don\'t dua kolom dengan bintang, Hal Penting tentang Dia (Love Map), dan Tanggal Spesial.',
      'Tab Ide Kencan: daftar rencana kencan dengan estimasi biaya dan tombol Acak Ide Kencan.',
      'Tab Menikah: Budget Nikah dengan total otomatis, kolom penanggung, pos bawaan, dan Checklist linimasa.',
      'Tab Hamil: kalkulator usia kehamilan & HPL dari HPHT dengan tautan ke Kalender & Log Siklus.',
      'Bisa dibuka lewat sidebar Tools & Alat Lokal, ikon Tools di HP/PWA, atau Pencarian Global (Ctrl+K).',
    ],
  },
  {
    version: '2026.12.29',
    date: '29 Des 2026',
    title: 'Halaman Tools, Notifikasi Update & Fitur Roadmap Lengkap',
    highlights: [
      'Halaman Tools (/tools) agar Watermark KTP dan alat lokal mudah dibuka dari HP maupun desktop.',
      'Notifikasi "Update Baru" otomatis muncul di PWA setiap kali ada fitur baru.',
      'Transaksi berulang otomatis, input cepat bahasa alami ("kopi 25rb gopay"), dan grafik tren Net Worth.',
      'Ekspor CSV/JSON, impor mutasi CSV dengan pemetaan kolom, dan antrean offline.',
      'Template catatan (Notulen Rapat, Jurnal Harian, Rencana Belanja) + wikilink [[Judul]].',
      'Pencarian global (Ctrl+K), tugas kalender, log harian siklus, riwayat/dividen saham, dan Ruang Bersama.',
      'Code splitting per halaman sehingga muat awal lebih ringan di HP.',
    ],
  },
];

export function hasUnseenUpdate(): boolean {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY) !== APP_VERSION;
  } catch {
    return false;
  }
}

export function markUpdateSeen(): void {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}
