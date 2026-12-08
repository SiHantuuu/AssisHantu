# Dokumentasi Proyek — AssistHantu (Personal Assistant & Wealth PWA)

Direktori ini adalah **Single Source of Truth** untuk pengembangan proyek oleh manusia maupun agen AI.

## Peta Dokumen & Urutan Baca Wajib (AI)

| Urutan | File | Fokus Utama |
| :---: | :--- | :--- |
| 1 | [AI_RULES.md](AI_RULES.md) | Aturan kerja agen, disiplin phase, konvensi kode, *verification gate*, dan *guardrails* integritas data |
| 2 | [PRD.md](PRD.md) | Daftar fitur, alur bisnis, *acceptance criteria*, dan batasan versi 1 (*Out of Scope*) |
| 3 | [ARCHITECTURE.md](ARCHITECTURE.md) | Tech stack, struktur folder monorepo, skema PostgreSQL + trigger saldo, `.env`, keamanan, dan VPS deployment |
| 4 | [API_AND_INTEGRATIONS.md](API_AND_INTEGRATIONS.md) | Kontrak REST API `/api/v1/*`, rumus algoritma bisnis, jadwal APScheduler, dan integrasi pihak ketiga |
| 5 | [UI_UX_PWA.md](UI_UX_PWA.md) | Design tokens Dark/Light, navigasi mobile/desktop, spesifikasi wajib iOS PWA & Web Push, serta pola UX |
| 6 | [TASKS.md](TASKS.md) | Checklist eksekusi bertahap (`Phase 0` – `Phase 8`) beserta *Verification Gate* tiap phase |

## Aturan Cepat untuk Memulai Sesi AI
1. Cek phase aktif di `docs/TASKS.md`.
2. Baca bagian modul terkait di `PRD.md`, `ARCHITECTURE.md`, `API_AND_INTEGRATIONS.md`, dan `UI_UX_PWA.md`.
3. Kerjakan **hanya satu phase**, jalankan *Verification Gate*, lalu centang checklist di `docs/TASKS.md`.
