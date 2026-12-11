# Arsitektur TEMUBALIK

Dokumen ini menjelaskan struktur monorepo dan keputusan fondasinya. Belum ada fitur aplikasi dan belum ada koneksi ke Supabase.

## Gambaran umum

TEMUBALIK disusun sebagai monorepo berbasis **npm workspaces** dengan dua aplikasi hasil generator resmi dan satu paket TypeScript bersama:

| Jalur | Peran | Generator |
| --- | --- | --- |
| `apps/web` | Aplikasi web (Next.js 16, App Router, TypeScript, Tailwind, Turbopack) | `create-next-app` |
| `apps/mobile` | Aplikasi mobile (Expo SDK 58, Expo Router, TypeScript) | `create-expo-app` |
| `packages/shared` | Paket TypeScript: types, constants, validation, business logic dasar | dibuat manual |

## Struktur monorepo

```
temubalik/
├── package.json            # root: workspaces + script lintas-app
├── package-lock.json       # satu lockfile untuk seluruh monorepo
├── .env.example            # daftar nama variabel env (tanpa nilai/kredensial)
├── apps/
│   ├── web/                # Next.js — punya .gitignore & package.json sendiri
│   └── mobile/             # Expo — punya .gitignore & package.json sendiri
├── packages/
│   └── shared/             # @temubalik/shared
│       ├── package.json    # main: dist/index.js, types: dist/index.d.ts
│       ├── tsconfig.json   # strict, declaration, outDir dist
│       └── src/
│           ├── index.ts    # barrel: export keempat modul di bawah
│           ├── types/      # Result, Paginated, SortDirection, dst.
│           ├── constants/  # APP_NAME, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, dst.
│           ├── validation/ # isEmail, isIsoDateString, isHttpUrl, dst.
│           └── business/   # ok/err, resolvePagination, buildPaginationMeta
├── supabase/
│   ├── migrations/         # file SQL migrasi (belum berisi migrasi)
│   └── seed/               # skrip seed (belum berisi skrip)
└── docs/
    └── architecture.md     # dokumen ini
```

## Keputusan dan alasannya

1. **Generator resmi, bukan setup manual.** `create-next-app` dan `create-expo-app` menghasilkan proyek yang sesuai rekomendasi vendor dan tetap mudah diperbarui.
2. **npm workspaces, satu instalasi di root.** Seluruh dependensi terhoisting ke `node_modules` root dengan satu `package-lock.json`. Karena itu generator dijalankan dengan `--skip-install`/`--no-install`, lalu `npm install` dijalankan sekali dari root. Perintah instalasi tidak boleh dijalankan di dalam folder app.
3. **Satu repo git di root.** Repo berada di `D:\Projects\temubalik`; generator dijalankan dengan `--disable-git` (dan Expo mendeteksi repo induk) agar tidak ada repo bersarang.
4. **`@temubalik/shared` dikompilasi ke `dist/`.** Paket di-build dengan `tsc` (CommonJS + `.d.ts`) sehingga bisa dikonsumsi Next.js dan Expo tanpa konfigurasi transpile tambahan. Build lewat `npm run build:shared` dari root.
5. **Isi shared masih domain-netral.** Tipe, konstanta, validasi, dan logika dasar (paginasi, `Result`) dibuat tanpa asumsi fitur; tipe bisnis nyata menyusul begitu spesifikasi produk ada.

## Konvensi Supabase (belum dijalankan)

- `supabase/migrations/` — satu file SQL per perubahan skema, penamaan mengikuti konvensi `supabase migration` (`YYYYMMDDHHMMSS_nama_perubahan.sql`). Belum ada file karena koneksi Supabase belum disetel.
- `supabase/seed/` — skrip seed untuk data lokal.
- `config.toml` Supabase **sengaja belum dibuat** — membuatnya bagian dari langkah inisialisasi koneksi yang belum disetujui.
- Kredensial tidak pernah diletakkan di repo. Nilai rahasia hanya di `.env` (di-ignore); `.env.example` hanya berisi nama variabel dengan nilai kosong.

## Kebijakan environment variable

- Root `.env.example` mencatat nama variabel yang akan dipakai: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- Prefiks `NEXT_PUBLIC_` / `EXPO_PUBLIC_` berarti nilai ter-ekspos ke klien — hanya boleh berisi nilai publik (anon).
- `.env` dan turunannya masuk `.gitignore`; `.env.example` dikecualikan agar ter-commit.

## Alur kerja harian (root)

| Perintah | Fungsi |
| --- | --- |
| `npm install` | Sinkronkan seluruh workspace (jalankan dari root saja) |
| `npm run web` | Next.js dev server |
| `npm run mobile` | Expo dev server |
| `npm run build:web` | Build produksi Next.js |
| `npm run build:shared` | Build `packages/shared` ke `dist/` |
| `npm run lint` | Lint semua workspace yang punya skrip `lint` |

## Status

Sudah: monorepo, dua app ter-scaffold, `@temubalik/shared`, folder Supabase, dokumentasi.

Belum (sengaja): fitur aplikasi apa pun, impor `@temubalik/shared` dari app, koneksi/migrasi/seed Supabase, CI.
