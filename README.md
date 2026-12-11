# TEMUBALIK

Monorepo TEMUBALIK: aplikasi web (**Next.js**) dan aplikasi mobile (**Expo**) dalam satu repo berbasis npm workspaces, plus paket TypeScript bersama `@temubalik/shared`.

> Status: fondasi saja. Belum ada fitur aplikasi dan belum ada koneksi Supabase. Detail keputusan teknis di [`docs/architecture.md`](docs/architecture.md).

## Prasyarat

- **Node.js** 20 atau lebih baru (dikembangkan & diuji dengan v24.20.0)
- **npm** 11 atau lebih baru (dikembangkan & diuji dengan 11.19.0)
- Akun/entitas lain (Expo, Supabase) **tidak** diperlukan untuk menjalankan fondasi ini

## Instalasi

```powershell
git clone <url-repo>
cd temubalik
npm install
```

Jalankan selalu dari root. Jangan menjalankan `npm install` di dalam `apps/web` atau `apps/mobile` — npm workspaces mengelola seluruh dependensi dari root dengan satu `package-lock.json`.

## Menjalankan

```powershell
# Web (Next.js dev server, biasanya di http://localhost:3000)
npm run web

# Mobile (Expo dev server / Metro)
npm run mobile
```

## Script yang tersedia

| Perintah | Fungsi |
| --- | --- |
| `npm run web` | Dev server Next.js |
| `npm run mobile` | Dev server Expo |
| `npm run build:web` | Build produksi Next.js |
| `npm run build:shared` | Build `packages/shared` ke `dist/` |
| `npm run lint` | Lint semua workspace yang memiliki skrip `lint` |

## Environment variable

Belum ada konfigurasi yang wajib diisi. Saat nanti diperlukan:

```powershell
Copy-Item .env.example .env
```

lalu isi nilai di `.env` (file ini di-ignore git — jangan pernah menaruh kredensial asli di `.env.example` atau di repo).

## Struktur

```
temubalik/
├── apps/web/           # Next.js 16 (TypeScript, App Router, Tailwind, Turbopack)
├── apps/mobile/        # Expo SDK 58 (Expo Router, TypeScript)
├── packages/shared/    # @temubalik/shared: types, constants, validation, business logic dasar
├── supabase/
│   ├── migrations/     # migrasi SQL (belum ada)
│   └── seed/           # skrip seed (belum ada)
└── docs/architecture.md
```

### Paket shared

```powershell
npm run build:shared   # compile packages/shared → dist/ (tsc, strict)
```

```ts
import { APP_NAME, resolvePagination, isEmail } from '@temubalik/shared';
```

Catatan: paket sudah bisa di-build dan dikonsumsi, tetapi belum di-import oleh kedua app — pemasangan sebagai dependensi app dilakukan bersamaan dengan fitur pertama yang memakainya.

## Pengembangan

1. Ubah kode di `apps/*` atau `packages/*`.
2. `npm run lint` dan `npm run build:shared` untuk cek cepat.
3. Commit dari root repo (`git add`/`git commit` di `D:\Projects\temubalik`).
