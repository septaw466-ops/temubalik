# AUDIT READ-ONLY — TEMUBALIK Fase 3: UUID Supabase sebagai identitas pemilik laporan baru

**Tanggal:** Wed Dec 09 2026  
**Status:** Audit selesai — belum ada implementasi Fase 3. Kode tidak diubah.

---

## 1. File dan fungsi yang diperiksa

| File | Fungsi / elemen yang diperiksa |
|------|-------------------------------|
| `apps/web/lib/data.ts` | `saveReport()`, `updateReport()`, `deleteReport()`, `saveClaim()`, `updateClaimStatus()`, `canClaimReport()`, `getActiveUserIds()`, `getStoredIdentityMap()`, `saveStoredIdentityMap()`, `findIdentityByUuid()`, `findIdentityByLegacyId()`, `addIdentityMapping()`, `getStoredReports()`, `getAllReports()`, `getReportById()`, `getClaimsByUserId()`, `getClaimById()`, `ReportItem`, `IdentityMapEntry`, `DUMMY_REPORTS`, `ACTIVE_USER_IDS_KEY` (`temubalik_active_user_ids`), `IDENTITY_MAP_KEY` (`temubalik_identity_map`) |
| `apps/web/lib/auth.ts` | `getCurrentUser()`, `getSession()`, `getLegacyUsersByEmail()`, `register()`, `login()`, `logout()`, `getUserById()`, `User`, `StoredUser`, `USERS_STORAGE_KEY` (`temubalik_users`), `SESSION_STORAGE_KEY` (`temubalik_session`) |
| `apps/web/lib/supabase/auth.ts` | `registerSupabase()`, `loginSupabase()`, `logoutSupabase()`, `getSupabaseUser()`, `getSupabaseSession()`, `syncIdentityAfterSupabaseLogin()`, `mapSupabaseUserToUser()`, `addIdentityMapping()`, `findIdentityByUuid()`, `findIdentityByLegacyId()`, `getStoredIdentityMap()`, `getLegacyUsersByEmail()`, `SupabaseAuthResult`, `mapSupabaseSession()` |
| `apps/web/components/AuthProvider.tsx` | `useAuth()` → `user` dari `getSession()` (sesi legacy), `handleRegister`, `handleLogin`, `handleLogout` |
| `apps/web/app/laporan/baru/page.tsx` | Pemanggil `saveReport(reportToSave, reportId)` (baris 184) |
| `apps/web/app/laporan/[id]/edit/page.tsx` | Pemanggil `updateReport(id, updates)` (baris 282, 313, 347) |
| `apps/web/app/laporan/[id]/page.tsx` | Pemanggil `deleteReport(report.id)` (baris 119), `saveClaim(...)` (baris 159), `canClaimReport(id, user.id)` (baris 139) |
| `apps/web/app/dashboard/page.tsx` | Pemanggil `deleteReport(id)` (baris 70) |

---

## 2. Kondisi implementasi saat ini

### 2.1 `getActiveUserIds()` (data.ts baris 326–345)
- Membaca `localStorage.getItem('temubalik_active_user_ids')`.
- Jika key **null** (belum ada) → fallback ke `getCurrentUser()` (auth.ts baris 197–199) → `getSession()` → `legacyUser.id` (ID numerik string dari `Date.now()`, legacy). Hanya satu ID dikembalikan: `[legacyId]`.
- Jika key berisi `[]` → kembalikan `[]` **tanpa** fallback.
- Jika key berisi array → filter string non-kosong, kembalikan array tersebut.
- JSON rusak / invalid → `[]`.
- SSR-safe (`typeof window === 'undefined'` → `[]`).

### 2.2 Penulisan `temubalik_active_user_ids` (KRITIS)
- **Key `temubalik_active_user_ids` TIDAK PERNAH ditulis (`localStorage.setItem`) di mana pun di codebase.** Hanya dibaca di `data.ts`.
- Artinya: key ini selalu `null` pada fresh install / pengguna baru, sehingga `getActiveUserIds()` **selalu fallback ke legacy ID** dari sesi lama.
- Tidak ada kode yang mengisi key ini setelah login Supabase (`loginSupabase` di supabase/auth.ts tidak menyentuh `temubalik_active_user_ids`).

### 2.3 Identity mapping (`temubalik_identity_map`)
- Tersedia di `data.ts` (baris 172, 179–184, 198–312).
- Diisi oleh `syncIdentityAfterSupabaseLogin()` (supabase/auth.ts baris 100–162), dipanggil setelah `loginSupabase` berhasil (baris 290–301).
- Kondisi mapping dibuat: UUID valid, email Supabase **terverifikasi** (`email_confirmed_at` terisi), ditemukan **tepat satu** akun legacy dengan email yang sama (normalisasi), tidak ada konflik mapping.
- Mapping disimpan ke `temubalik_identity_map` dengan entri `{ uuid, legacyId, email, createdAt }`.
- **Tetapi**: identity mapping ini **TIDAK dikonsumsi** oleh `getActiveUserIds()` maupun oleh fungsi CRUD laporan (`saveReport`, `updateReport`, `deleteReport`, `saveClaim`, dll.). Mapping hanya tersimpan, tidak digunakan untuk menentukan identitas aktif.

### 2.4 `saveReport()` (data.ts baris 365–385)
```ts
const activeUserIds = getActiveUserIds();
if (activeUserIds.length === 0) return null;
const id = customId ?? generateReportId();
const newReport: ReportItem = {
  ...report,
  id,
  userId: activeUserIds[0],        // ← ambil index [0] saja
  createdAt: new Date().toISOString(),
};
```
- Tidak ada penanganan khusus UUID Supabase.
- Tidak ada prioritas UUID di index [0].
- Tidak ada gabungan `[UUID Supabase, legacyId]`.
- `activeUserIds[0]` saat ini selalu legacy ID (karena key aktif tidak diisi oleh Supabase).

### 2.5 `updateReport()` (data.ts baris 387–426) dan `deleteReport()` (baris 428–468)
- Keduanya memanggil `getActiveUserIds()`.
- Tolak jika `activeUserIds.length === 0`.
- Tolak laporan dummy bawaan.
- Tolak laporan lama tanpa `userId` (`if (!report.userId) return null/false`).
- Hanya izinkan jika `activeUserIds.includes(report.userId)`.
- `updateReport` juga melindungi `userId` dan `createdAt` dari diubah (nilai existing diprioritaskan).

### 2.6 `saveClaim()` (baris 484–555), `updateClaimStatus()` (baris 569–620), `canClaimReport()` (baris 622–683)
- Semua menggunakan `getActiveUserIds()` untuk verifikasi kepemilikan dan claimer.
- `saveClaim` blokir klaim laporan sendiri (cek tunggal baris 518) dan blokir jika `report.userId` dan `claimerId` sama-sama dalam `activeUserIds` (baris 524–526).
- `getClaimsByUserId(userId)` hanya filter exact match pada `claimerId` — tidak memperhitungkan identity mapping.

### 2.7 AuthProvider (AuthProvider.tsx)
- `user` diambil dari `getSession()` → `temubalik_session` → legacy `User` dengan `id` berupa legacy ID (numeric string).
- **Tidak ada integrasi `getSupabaseUser()`** ke dalam konteks auth. Jadi `user.id` di halaman-halaman klien adalah legacy ID, bukan UUID Supabase.

### 2.8 Urutan identitas `[UUID Supabase, legacyId]`
- Tidak ada kode yang memastikan urutan ini. `getActiveUserIds()` mengembalikan array apa adanya dari localStorage, atau `[legacyId]` via fallback.
- Tidak ada logika yang menempatkan UUID di index [0] ketika keduanya tersedia.

### 2.9 Kondisi belum login / identitas kosong
- `saveReport`: return `null` jika `activeUserIds.length === 0`. (Aman)
- `updateReport` / `deleteReport`: return `null` / `false` jika `activeUserIds.length === 0`. (Aman)
- `saveClaim`: return `null` jika `activeUserIds.length === 0`. (Aman)
- Halaman `baru`: redirect ke `/masuk` jika `!user`. (Aman)
- Halaman `edit` / detail: cek `user.id === report.userId` di sisi klien, dan `updateReport`/`deleteReport` mencakup verifikasi lagi di `data.ts`. (Aman)

---

## 3. Masalah yang ditemukan

### Masalah 1 (Kritis) — `temubalik_active_user_ids` tidak pernah diisi
Key `temubalik_active_user_ids` hanya dibaca, tidak pernah ditulis di mana pun. Akibatnya:
- `getActiveUserIds()` selalu fallback ke legacy ID.
- UUID Supabase **tidak pernah masuk** ke daftar identitas aktif.
- Fase 3 (UUID sebagai identitas utama) **tidak dapat bekerja** tanpa menambahkan penulisan key ini setelah login Supabase berhasil.

### Masalah 2 — `saveReport` tidak memprioritaskan UUID
`saveReport` menggunakan `activeUserIds[0]` tanpa memastikan UUID ada di index [0]. Bahkan jika array berisi `[UUID, legacyId]`, urutan tidak dijamin dan tidak ada logika pemilihan UUID sebagai utama. Dokumentasi berharap urutan `[UUID Supabase, legacyId]`, tetapi tidak ada kode yang memaksa ini.

### Masalah 3 — Identity mapping tidak dikonsumsi oleh CRUD
`temubalik_identity_map` diisi oleh `syncIdentityAfterSupabaseLogin`, tetapi `getActiveUserIds()`, `saveReport`, `updateReport`, `deleteReport`, dan `saveClaim` **tidak menggunakannya**. UUID Supabase pengguna tidak diperlaku sebagai identitas aktif untuk CRUD laporan meski mapping sudah ada.

### Masalah 4 — AuthProvider hanya pakai sesi legacy
`useAuth()` mengembalikan user dari `getSession()` (legacy). `getSupabaseUser()` dan `getSupabaseSession()` didefinisikan di `supabase/auth.ts` tetapi **tidak dipanggil di mana pun** di komponen/AuthProvider. `user.id` di halaman-halaman klien adalah legacy ID, bukan UUID.

### Masalah 5 — Potensi inkonsistensi klaim saat ada 2 identitas
Di `saveClaim` (baris 524–526) dan `canClaimReport` (baris 661–666), jika `report.userId` dan `claimerId` sama-sama terdaftar dalam `activeUserIds`, klaim diblokir sebagai "laporan sendiri". Saat `activeUserIds` hanya `[legacyId]` ini tidak bermasalah, tetapi setelah Fase 3 diimplementasikan dengan array 2 entri `[UUID, legacyId]`, logika ini perlu di-review ulang agar UUID dan legacyId yang milik sama-sama pengguna tidak dianggap sebagai dua orang berbeda.

### Masalah 6 — `getClaimsByUserId` tidak memperhitungkan mapping
Hanya filter exact match pada `claimerId`. Jika pengguna klaim dengan UUID sementara laporan pemiliknya tersimpan dengan legacyId (atau sebaliknya), riwayat klaim per pengguna akan terpecah.

### Catatan (bukan masalah baru, perlu diketahui)
- Laporan lama tanpa `userId` sengaja tidak dapat diedit/dihapus/diklaim (`if (!report.userId) return null/false`). Ini adalah perilaku yang sudah ada dan aman, bukan regresi.
- Tidak ada test file untuk `data.ts`, sehingga perubahan perilaku sulit diverifikasi secara otomatis.

---

## 4. Rekomendasi perbaikan (untuk Fase 3)

1. **Isi `temubalik_active_user_ids` setelah login Supabase berhasil.**
   Di `loginSupabase()` (supabase/auth.ts), setelah `syncIdentityAfterSupabaseLogin`, tulis ke localStorage:
   ```
   localStorage.setItem('temubalik_active_user_ids', JSON.stringify([uuid, legacyId]))
   ```
   dengan UUID di index [0]. Jika tidak ada legacyId (pengguna baru tanpa akun lama), gunakan `[uuid]`.

2. **Pastikan `getActiveUserIds()` mengembalikan UUID di index [0] ketika tersedia.**
   Jika key tersedia dan berisi array, pastikan elemen pertama adalah UUID Supabase (misalnya melalui identitas dari sesi Supabase yang aktif), fallback ke legacyId jika UUID tidak tersedia.

3. **`saveReport` harus menggunakan UUID sebagai `userId` utama.**
   Saat UUID Supabase tersedia, gunakannya sebagai `userId` (index [0] dari `activeUserIds`). Fallback ke legacyId hanya jika UUID tidak tersedia.

4. **Integrasikan `getSupabaseUser()` ke `AuthProvider` atau pastikan `user.id` adalah UUID saat login Supabase.**
   Agar `user.id` di halaman klien (`baru`, `edit`, `detail`) merepresentasikan UUID Supabase, bukan hanya legacy ID.

5. **Gunakan identity mapping dalam CRUD untuk mengenali UUID dan legacyId sebagai satu pengguna.**
   Misalnya, saat memeriksa kepemilikan laporan (`report.userId`), terima baik UUID maupun legacyId yang terhubung melalui `temubalik_identity_map`. Demikian pula untuk `claimerId` di klaim dan `getClaimsByUserId`.

6. **Bersihkan `temubalik_active_user_ids` pada logout Supabase.**
   Agar identitas aktif tidak tersisa setelah pengguna keluar.

7. **Tambahkan unit test untuk `data.ts` (terutama `saveReport`, `updateReport`, `deleteReport`, `getActiveUserIds`)** sebelum implementasi Fase 3, karena tidak ada test yang mencakup fungsi ini.

---

## 5. Risiko terhadap fitur yang sudah berjalan

| Risiko | Dampak | Tingkat |
|--------|--------|---------|
| Jika Fase 3 diimplementasikan tanpa mengisi `temubalik_active_user_ids`, UUID tidak akan pernah digunakan; semua laporan baru tetap pakai legacy ID. | Tidak ada regresi, tapi tidak ada progres Fase 3. | Sedang |
| Jika `activeUserIds = [uuid, legacyId]` tetapi `saveReport` masih ambil `[0]` dan legacyId sengaja di index [0] (urutan salah), laporan baru akan diclaim dengan legacyId padahal pemiliknya UUID. Pemilik tidak dapat mengedit/hapus laporan mereka sendiri. | Regresi kepemilikan laporan. | Tinggi |
| Laporan lama tanpa `userId` tetap tidak dapat diedit/dihapus. | Tidak regresi (perilaku sengaja sudah ada), tapi perlu diingat. | Rendah |
| Jika `getClaimsByUserId` tidak diupdate untuk mempertimbangkan identity mapping, riwayat klaim pengguna terpecah antara UUID dan legacyId. | Data klaim tidak lengkap per pengguna. | Sedang |
| Jika `temubalik_active_user_ids` tidak dibersihkan pada logout, identitas aktif dari sesi sebelumnya masih ada (tetapi localStorage tidak dihapus menurut batasan audit, ini adalah catatan untuk implementasi nanti). | Potensi identitas aktif menumpuk. | Rendah |

---

## 6. Kesimpulan

Audit read-only selesai. **Tidak ada file yang diubah.** Implementasi saat ini masih beroperasi sepenuhnya dalam mode legacy ID. Infrastruktur UUID Supabase (client, server, auth, identity mapping) sudah tersedia tetapi **belum terintegrasi** ke dalam alur identitas aktif dan CRUD laporan. Fungsi kunci yang perlu diperhatikan di Fase 3 adalah `getActiveUserIds()` dan `saveReport()` di `apps/web/lib/data.ts`, serta penulisan `temubalik_active_user_ids` setelah login Supabase di `apps/web/lib/supabase/auth.ts`.

Silakan tinjau hasil audit ini sebelum melanjutkan implementasi Fase 3.
