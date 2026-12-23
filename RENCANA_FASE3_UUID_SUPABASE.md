# RENCANA TEKNIS IMPLEMENTASI — TEMUBALIK Fase 3: UUID Supabase

**Status:** Hanya perencanaan (READ-ONLY). Belum ada file source code yang diubah.  
**Sumber:** Hasil audit read-only dalam `AUDIT_FASE3_UUID_SUPABASE.md`.  
**Tanggal:** Wed Dec 09 2026  
**Tinjauan arsitektur akhir:** 19 Des 2026 — fokus `identityStore` dan Identity Ownership (lihat §2.5 dan §5.2).

---

## 1. Tujuan dan Batasan Fase 3

**Tujuan utama:** Mengubah identitas pemilik laporan baru dari legacy ID (numeric string) menjadi UUID Supabase sebagai identitas utama, sambil mempertahankan kompatibilitas dengan laporan lama yang masih menggunakan legacy ID melalui identity mapping.

**Batasan yang dipatuhi:**
- Jangan mengubah source code (hanya perencanaan).
- Jangan mengubah database, migration, maupun RLS.
- Jangan menghapus atau memodifikasi localStorage pengguna.
- Jangan membaca `.env`, `.env.local`, atau credential.
- Jangan melanjutkan implementasi sebelum rencana ini disetujui.
- `temubalik_active_user_ids` dan `temubalik_identity_map` **bukan** mekanisme otorisasi keamanan.
- Semua perubahan tetap di lapisan aplikasi (Next.js + localStorage).

---

## 2. Hasil Audit Teknis Saat Ini

Audit dilakukan terhadap file aktual yang benar-benar ditemukan di codebase.

### 2.1 File autentikasi yang diperiksa

| File | Kondisi saat ini |
|------|------------------|
| `apps/web/components/AuthProvider.tsx` | Membaca sesi legacy (`temubalik_session`) **dan** memanggil `getSupabaseUser()` di `init()`. Sudah memiliki listener `onAuthStateChange`, tetapi `INITIAL_SESSION` diabaikan dan identitas ditulis langsung ke `temubalik_active_user_ids` (lihat §2.5). |
| `apps/web/app/masuk/page.tsx` | Memanggil `login()` legacy dari `useAuth()`. Tidak ada opsi login Supabase. |
| `apps/web/app/daftar/page.tsx` | Memanggil `register()` legacy dari `useAuth()`. Tidak ada opsi daftar Supabase. |
| `apps/web/lib/supabase/auth.ts` | `loginSupabase()`, `registerSupabase()`, `getSupabaseUser()`, `getSupabaseSession()` sudah ada dan lengkap. `syncIdentityAfterSupabaseLogin()` sudah ada. Tidak dipanggil oleh halaman mana pun. |
| `apps/web/lib/supabase/client.ts` | `createClient()` menggunakan `createBrowserClient` dari `@supabase/ssr`. Siap pakai. |
| `apps/web/lib/supabase/server.ts` | `createClient()` untuk server menggunakan `cookies()` dari `next/headers`. Siap pakai. |
| `apps/web/proxy.ts` | Middleware Next.js untuk sinkronisasi cookie Supabase. Tidak melakukan redirect/proteksi halaman. |

### 2.2 `getActiveUserIds()` dan pemanggilnya

`getActiveUserIds()` di `apps/web/lib/data.ts` (baris 326–345):
- Fungsi sinkron yang membaca `temubalik_active_user_ids` dari localStorage.
- Key ini **ditulis** oleh `AuthProvider` (`setActiveUserIdsSingle`) dan dihapus di beberapa jalur (`init()`, `SIGNED_IN` tanpa verifikasi, `SIGNED_OUT`, `handleLogout`). Tidak ada pembaca selain `getActiveUserIds()` sendiri (lihat §2.5).
- Saat key `null` → fallback ke `getCurrentUser()` (legacy ID).
- Saat key `[]` → mengembalikan `[]` tanpa fallback.
- JSON rusak → `[]`.
- SSR-safe (`typeof window === 'undefined'` → `[]`).

Pemanggil `getActiveUserIds()`:
1. `saveReport()` — menentukan `userId` laporan baru.
2. `updateReport()` — verifikasi kepemilikan untuk edit.
3. `deleteReport()` — verifikasi kepemilikan untuk hapus.
4. `saveClaim()` — verifikasi claimer dan pemilik.
5. `updateClaimStatus()` — verifikasi pemanggil dan pemilik laporan.
6. `canClaimReport()` — pengecekan layak klaim.

Semua pemanggil menggunakan `activeUserIds[0]` atau `activeUserIds.includes(...)` sebagai dasar otorisasi pada alur aplikasi.

### 2.3 Masalah yang ditemukan

| Masalah | Deskripsi |
|---------|-----------|
| `temubalik_active_user_ids` ditulis langsung dari beberapa jalur | `getActiveUserIds()` mempercayai key mentah yang diisi `AuthProvider` tanpa validasi sesi/mapping; tidak ada identity resolver. |
| `getActiveUserIds()` sinkron vs sesi Supabase asynchronous | Kesenjangan waktu di mana CRUD dapat berjalan dengan identitas yang belum siap. |
| `onAuthStateChange` tidak lengkap | Listener ada, tetapi `INITIAL_SESSION` diabaikan dan tidak ada identity resolver yang menetapkan identitas aktif. |
| Dual session tidak terkelola | Pengguna dapat memiliki sesi legacy dan Supabase bersamaan tanpa prioritas. |
| Tidak ada test untuk `data.ts` | Regresi sulit terdeteksi otomatis. |

### 2.4 Audit Fungsi CRUD (getActiveUserIds callers)

Berikut adalah audit perilaku aktual setiap fungsi CRUD yang memanggil `getActiveUserIds()` di `apps/web/lib/data.ts`, dan bagaimana rancangan Fase 3 mencegah operasi ketika identitas belum siap atau kosong.

| Fungsi | Penggunaan `getActiveUserIds()` | Perilaku saat `identityReady === false` | Perilaku saat `identityReady === true` tetapi `activeUserIds = []` | Jaminan Fase 3 |
|--------|--------------------------------|------------------------------------------|---------------------------------------------------------------------|----------------|
| `saveReport` | Menentukan `userId` laporan baru via `activeUserIds[0]` | `getActiveUserIds()` mengembalikan `[]` → `saveReport` mengembalikan `null`, laporan tidak tersimpan | `[]` → `saveReport` mengembalikan `null` | Tidak ada `userId` fallback ke legacy ID saat identity belum siap. UUID (index [0]) digunakan ketika tersedia. |
| `updateReport` | Verifikasi kepemilikan via `activeUserIds.includes(report.userId)` | `getActiveUserIds()` mengembalikan `[]` → operasi ditolak, laporan tidak diperbarui | `[]` → `includes()` selalu false → ditolak | Hanya identitas yang terverifikasi (via identityStore) yang boleh mengedit. Tidak ada fallback ke identitas lama. |
| `deleteReport` | Verifikasi kepemilikan via `activeUserIds.includes(report.userId)` | `getActiveUserIds()` mengembalikan `[]` → operasi ditolak, laporan tidak dihapus | `[]` → `includes()` selalu false → ditolak | Hanya identitas yang terverifikasi yang boleh menghapus. Laporan tanpa `userId` tetap ditolak. |
| `saveClaim` | Verifikasi claimer dan pemilik laporan | `getActiveUserIds()` mengembalikan `[]` → operasi ditolak, klaim tidak tersimpan | `[]` → verifikasi gagal → ditolak | Self-claim dan klaim oleh identitas yang tidak valid diblokir. `isSameUser()` digunakan untuk mengenali UUID dan legacyId sebagai satu pengguna. |
| `updateClaimStatus` | Verifikasi pemanggil dan pemilik laporan | `getActiveUserIds()` mengembalikan `[]` → operasi ditolak | `[]` → verifikasi gagal → ditolak | Hanya pemilik/pemberi klaim yang terverifikasi yang dapat mengupdate status. |
| `canClaimReport` | Pengecekan layak klaim | `getActiveUserIds()` mengembalikan `[]` → mengembalikan `false` | `[]` → mengembalikan `false` | Tidak ada asumsi bahwa pengguna lain dapat klaim saat identitas kosong. |

**Pencegahan identitas lama / fallback tidak valid:**
- `getActiveUserIds()` di `data.ts` tidak lagi membaca `temubalik_active_user_ids` mentah. Semua identitas berasal dari `identityStore.getActiveIdentity()` yang dikontrol oleh `AuthProvider`.
- Saat `identityReady === false`, `getActiveUserIds()` mengembalikan `[]` — tidak ada fallback ke `getCurrentUser()` (legacy ID) saat key aktif kosong atau belum siap.
- Semua fungsi CRUD yang menerima `[]` akan menolak operasi (`return null` / `return false`). Tidak ada fungsi CRUD yang melanjutkan dengan identitas kosong atau identitas legacy yang tidak tervalidasi.

**Perbedaan kondisi kode aktual vs target implementasi:**

| Aspek | Kondisi kode aktual saat ini (`apps/web/lib/data.ts`) | Target setelah Fase 3 selesai |
|-------|------------------------------------------------------|-------------------------------|
| Sumber identitas | Membaca `temubalik_active_user_ids` dari localStorage | Membaca dari `identityStore.getActiveIdentity()` |
| Fallback saat key null | Fallback ke `getCurrentUser()` (legacy ID dari `temubalik_session`) | Tidak ada fallback; mengembalikan `[]` |
| Fallback saat key `[]` | Mengembalikan `[]` tanpa fallback | Mengembalikan `[]` tanpa fallback |
| UUID di index [0] | Tidak dijamin; `activeUserIds[0]` dapat berupa legacy ID | UUID Supabase selalu di index [0] saat tersedia |
| `identityReady` | Tidak ada konsep ini; `getActiveUserIds()` selalu mengembalikan array | `[]` saat `identityReady === false`; identitas terverifikasi saat `true` |

Tabel di atas (baris 74–81) menggambarkan **target perilaku setelah Fase 3 selesai**, bukan kondisi kode yang sudah ada saat ini. Kode aktual masih menggunakan `temubalik_active_user_ids` mentah dengan fallback ke `getCurrentUser()`.

### 2.5 Pembaruan verifikasi audit (19 Des 2026)

Verifikasi ulang read-only terhadap codebase menemukan bahwa sebagian kondisi di §2.1–§2.3 sudah berubah setelah commit integrasi username. Selisih yang relevan untuk Fase 3:

| Klaim audit awal | Kondisi aktual |
|------------------|----------------|
| `AuthProvider` hanya membaca sesi legacy | `AuthProvider` memanggil `getSupabaseUser()` di `init()` dan sudah memiliki listener `onAuthStateChange`. |
| Tidak ada listener `onAuthStateChange` | Listener ada, tetapi `INITIAL_SESSION` diabaikan (`if (event === "INITIAL_SESSION") return`) dan tidak ada identity resolver. |
| `temubalik_active_user_ids` tidak pernah ditulis | Ditulis lewat `setActiveUserIdsSingle()` (1 tempat) dan dihapus di 5 tempat. Tidak ada pembaca selain `getActiveUserIds()`. |
| Login/daftar hanya legacy | `loginSupabase()` / `registerSupabase()` sudah dipakai `AuthProvider` (`handleLogin`, `handleRegister`). |

**Konsekuensi untuk Fase 1 (bukan perubahan desain):** penulisan langsung `temubalik_active_user_ids`, jalur `init()` yang lama, dan `sessionSeqRef` sebagai penjaga identitas harus dihapus/digantikan agar tidak ada dua penulis identitas yang bersaing dengan `identityStore`. `sessionSeqRef` boleh dipertahankan hanya untuk pemuatan profil tampilan, bukan untuk identitas.

---

## 3. Rekomendasi Arsitektur Akhir

Berdasarkan hasil audit, berikut adalah rekomendasi arsitektur yang mengatasi kesenjangan antara `getActiveUserIds()` (sinkron) dan pemulihan sesi Supabase (asynchronous), serta mencegah identitas sementara yang salah.

### Prinsip utama
- Sesi Supabase yang sudah tervalidasi adalah sumber kebenaran UUID.
- `getActiveUserIds()` tidak boleh mempercayai `temubalik_active_user_ids` mentah sebagai sumber identitas.
- AuthProvider harus menunggu pemulihan sesi awal sebelum aplikasi menggunakan identitas.
- UUID Supabase adalah identitas utama (index [0]).
- legacyId hanya boleh ditambahkan jika identity mapping membuktikan akun yang sama.
- Sesi legacy yang tidak cocok tidak boleh digabungkan dengan akun Supabase.

---

## 4. Client-Side Identity Store

**Masalah:** `data.ts` adalah modul biasa (bukan React component) dan tidak dapat mengakses React state dari `AuthProvider` secara langsung. Sementara itu, `temubalik_active_user_ids` di localStorage tidak pernah ditulis, sehingga tidak dapat dipercaya sebagai sumber kebenaran.

**Solusi:** Buat modul identitas terpisah di sisi klien (bukan React component) yang bertindak sebagai sumber identitas aktif yang dapat diakses secara sinkron oleh `data.ts`. Modul ini dikelola oleh `AuthProvider`.

**File yang direkomendasikan:** `apps/web/lib/identityStore.ts` (baru)

**API modul identitas:**

| Fungsi | Deskripsi |
|--------|-----------|
| `setActiveIdentity(uuid: string \| null, legacyId: string \| null): void` | Dipanggil oleh `AuthProvider` setelah sesi Supabase tervalidasi dan identity mapping diperiksa. Menulis `uuid`, `legacyId`, dan `activeUserIds` (dihitung internal), **dan selalu menetapkan `identityReady = false`** sebagai bagian dari penulisan. `activeUserIds` dihitung: `[uuid]`, `[uuid, legacyId]`, `[legacyId]`, atau `[]`. |
| `setIdentityReady(ready: boolean): void` | Dipanggil oleh `AuthProvider` untuk menandai apakah resolusi identitas selesai. Hanya dimiliki oleh `identityStore`, tidak ada duplikasi state di `AuthProvider`. |
| `getActiveIdentity(): { uuid: string \| null; legacyId: string \| null; activeUserIds: string[]; identityReady: boolean }` | Dipanggil oleh `getActiveUserIds()` di `data.ts` untuk membaca identitas secara sinkron. Mengembalikan salinan `activeUserIds`. |
| `clearActiveIdentity(): void` | Dipanggil saat logout, pergantian akun, atau sebelum resolusi baru. Mengosongkan `uuid`, `legacyId`, `activeUserIds`, dan menetapkan `identityReady = false`. |
| `isIdentityReady(): boolean` | Mengembalikan `true` hanya jika `identityReady === true`. |

**Bentuk state `identityStore` (satu-satunya sumber identitas aktif):**

| Field | Tipe | Nilai awal (SSR & sebelum resolusi) | Arti |
|-------|------|--------------------------------------|------|
| `uuid` | `string \| null` | `null` | UUID Supabase pemilik identitas aktif. **Tidak pernah** berisi legacy ID. `null` berarti tidak ada sesi Supabase tervalidasi (legacy-only atau tanpa sesi). |
| `legacyId` | `string \| null` | `null` | Legacy ID yang boleh dipakai bersama `uuid` (hasil mapping tervalidasi) **atau** legacy ID dari sesi legacy-only. |
| `activeUserIds` | `string[]` | `[]` | Daftar identitas siap pakai, dihitung internal oleh `setActiveIdentity()`. |
| `identityReady` | `boolean` | `false` | `true` hanya setelah resolusi identitas selesai. |

**Aturan perhitungan `activeUserIds` (internal store, bukan parameter pemanggil):**

| `uuid` | `legacyId` | `activeUserIds` |
|--------|------------|-----------------|
| UUID valid | `null` / `''` / sama dengan `uuid` | `[uuid]` |
| UUID valid | legacy ID non-kosong dan berbeda dari `uuid` | `[uuid, legacyId]` |
| `null` | legacy ID non-kosong | `[legacyId]` |
| `null` | `null` / `''` | `[]` |

**Invarian store:**
1. `setActiveIdentity()` selalu menetapkan `identityReady = false` bersamaan dengan penulisan `uuid`/`legacyId`/`activeUserIds`. `identityReady` hanya dapat menjadi `true` melalui `setIdentityReady(true)` setelah identitas tertulis. Dengan demikian tidak ada urutan pemanggilan pemanggil yang dapat menghasilkan `identityReady === true` dengan identitas milik akun lain.
2. `identityReady === true` dengan `activeUserIds` kosong adalah state valid (tidak ada identitas yang boleh dipakai CRUD).
3. `uuid` tidak pernah diisi legacy ID; `legacyId` tidak pernah diisi UUID.
4. Dalam dokumen ini, `identityStore.uuid` berarti `identityStore.getActiveIdentity().uuid`.
5. Hanya `AuthProvider` dan resolver-nya yang memanggil mutator store.

### Sumber UUID aktif yang otoritatif (terpisah dari identityStore)

AuthProvider menyimpan `activeSupabaseUUIDRef` — referensi ke UUID Supabase yang aktif saat ini — yang **terpisah** dari `identityStore.activeUserIds`. Alasannya: `clearActiveIdentity()` mengosongkan `activeUserIds`, sehingga `activeUserIds[0]` tidak dapat dijadikan sumber UUID aktif yang andal setelah identitas dibersihkan.

| Elemen | Pemilik | Deskripsi |
|--------|---------|-----------|
| `activeSupabaseUUIDRef` | AuthProvider (useRef) | UUID Supabase yang aktif saat ini. Di-set pada `INITIAL_SESSION`/`SIGNED_IN`/`USER_UPDATED` dengan UUID, dibersihkan (`null`) pada `SIGNED_OUT` dan logout Supabase. Digunakan untuk pemeriksaan konflik akun dan generation guard. |
| `identityStore.uuid` / `identityStore.legacyId` | identityStore | Identitas yang telah diverifikasi dan siap untuk CRUD. Diperbarui oleh resolver setelah generation guard lolos, atau oleh jalur legacy-only yang sinkron (`uuid = null`). |
| `identityStore.activeUserIds` | identityStore | Daftar identitas aktif yang dihitung internal oleh `setActiveIdentity()`: `[uuid]`, `[uuid, legacyId]`, atau `[legacyId]`. Tidak digunakan sebagai sumber UUID aktif otoritatif saat transisi. |

**Aturan konsistensi:** `activeSupabaseUUIDRef` adalah sumber kebenaran untuk "UUID Supabase mana yang aktif saat ini" selama transisi identitas. `identityStore.uuid` merepresentasikan identitas yang sudah tervalidasi untuk CRUD. Keduanya tidak boleh menunjuk ke dua akun yang berbeda sekaligus.

**Ketika `clearActiveIdentity()` dipanggil:** `identityStore.activeUserIds` dikosongkan, tetapi `activeSupabaseUUIDRef` hanya diubah oleh event autentikasi atau logout imperatif (yang juga menaikkan `currentGeneration`) — tidak secara blind oleh `clearActiveIdentity()` itu sendiri. Ini mencegah resolver lama menulis hasil ketika UUID aktif sudah berubah.

**Kontrak SSR-safe identityStore:**
- `identityStore.ts` adalah modul client-side yang mengekspos objek state tunggal. Modul ini **bukan** sumber otorisasi server dan tidak menyimpan identitas di level server yang dapat tercampur antar-request.
- Store **tidak membaca dan tidak menulis** `localStorage`. Key `temubalik_active_user_ids` tidak lagi menjadi sumber identitas: `getActiveUserIds()` tidak membacanya dan `identityStore` tidak menulisnya. Penulisan langsung key tersebut di `AuthProvider` (`setActiveUserIdsSingle`) dihapus pada Fase 1 agar tidak ada penulis identitas kedua. Data lama di key tersebut tidak dibaca, tidak dimigrasi, dan tidak dihapus; `removeItem` yang sudah ada pada logout boleh dipertahankan sebagai pembersihan, bukan bagian dari logika identitas.
- Kondisi identitas di setiap konteks:
  - **Server (SSR):** `activeUserIds = []`, `uuid = null`, `legacyId = null`, `identityReady = false`.
  - **Browser sebelum resolver selesai:** keadaan sama dengan server (`activeUserIds = []`, `identityReady = false`).
  - **Browser setelah resolver berhasil:** `activeUserIds` sesuai hasil validasi (`[uuid]`, `[uuid, legacyId]`, atau `[legacyId]`), `identityReady = true`.
  - **Logout:** `clearActiveIdentity()` langsung dipanggil, mengosongkan semua identitas.
- Mutasi store hanya dilakukan di browser (melalui `AuthProvider` yang berjalan sebagai `"use client"`). Saat SSR, modul diimpor tetapi tidak dilakukan mutasi state; semua fungsi getter mengembalikan nilai default kosong.
- `getActiveUserIds()` di `data.ts` memanggil `getActiveIdentity()` secara sinkron. Pada sisi server, `getActiveIdentity()` mengembalikan identitas kosong karena store tidak dimutasi selama SSR.

**Pencegahan CRUD sebelum identitas siap:**
- `getActiveUserIds()` di `data.ts` memanggil `getActiveIdentity()` dan mengembalikan `[]` jika `identityReady === false`.
- Semua fungsi CRUD (`saveReport`, `updateReport`, `deleteReport`, `saveClaim`, `updateClaimStatus`, `canClaimReport`) yang memanggil `getActiveUserIds()` akan menerima `[]` dan menolak operasi (`return null` / `return false`) selama `identityReady === false`.

---

## 5. Pemulihan Sesi dan Identity Resolution

### 5.1 Tiga konsep terpisah

| Konsep | Arti | Sumber |
|--------|------|--------|
| `sessionReady` | Sesi awal Supabase sudah dipulihkan dari browser (`INITIAL_SESSION` diterima) | `onAuthStateChange` listener |
| `identityReady` | Identity mapping sudah diperiksa dan resolusi identitas selesai | Identity resolver |
| `activeUserIds` | Daftar identitas yang sudah tervalidasi dan siap digunakan untuk CRUD | Hasil resolusi: `[uuid]` atau `[uuid, legacyId]` atau `[legacyId]` |

### 5.2 Identity Resolver (untuk login baru dan pemulihan sesi)

**Mekanisme terpusat:** `AuthProvider` mengelola satu identity resolver terpisah yang dipanggil baik setelah login baru (`SIGNED_IN`) maupun setelah pemulihan sesi awal (`INITIAL_SESSION`). Resolver **tidak dipanggil hanya dari `loginSupabase()`** — `INITIAL_SESSION` juga memicu resolver saat halaman direload dan sesi Supabase sudah tersimpan di browser.

**Penanggulangan operasi asynchronous di callback:**
- Callback `onAuthStateChange` hanya melakukan pekerjaan sinkron: menyetel flag `sessionReady`, memanggil `clearActiveIdentity()`, dan menjadwalkan resolver melalui mekanisme non-blocking di luar konteks callback langsung (`queueMicrotask()`).
- Tidak ada panggilan asynchronous (tidak ada `await`) di dalam callback listener.
- `syncIdentityAfterSupabaseLogin()` dipanggil oleh resolver yang dijadwalkan, bukan langsung dari callback.
- Pengecualian yang tetap sinkron: jalur legacy-only (`INITIAL_SESSION` tanpa UUID) membaca `getSession()` yang sinkron dan langsung menulis `identityStore`; tidak ada operasi async di jalur ini sehingga tidak memerlukan penjadwalan.

**Keputusan: tanpa deduplikasi berbasis `(event, capturedUUID)` (pendekatan konservatif).**

Setiap event dalam `ALLOWED_EVENTS` yang membawa UUID selalu menjalankan resolver. Tidak ada `lastResolvedEvent`, `lastResolvedUUID`, atau flag `forceResolve`.

Alasan:
- Tidak ada cara andal membedakan "event duplikat" dari "login ulang dengan UUID sama yang perlu resolusi ulang" hanya dari `(event, capturedUUID)`.
- Generation Guard #1/#2 sudah menjamin hanya resolver terbaru yang boleh menulis identitas, sehingga resolusi ganda tidak dapat menimpa identitas dengan hasil basi.
- Resolusi ulang murah: `syncIdentityAfterSupabaseLogin()` hanya membaca/menulis `localStorage` (tanpa jaringan), sehingga jendela `identityReady === false` sangat singkat.
- Menghapus deduplikasi menghilangkan dua variabel state dan satu kelas bug "resolver dilewati padahal identitas belum siap".

Satu-satunya jalan pintas yang dipertahankan adalah pemeriksaan kepemilikan pada UUID yang sama (`USER_UPDATED` metadata): lihat "Aturan kondisional USER_UPDATED".

`TOKEN_REFRESHED` tidak ada dalam `ALLOWED_EVENTS`, sehingga selalu diabaikan sepenuhnya.

**Mekanisme pembatalan (generation guard):**
- `currentGeneration` disimpan di **scope modul** (bukan `useRef` per-instance), sehingga tetap berlaku setelah `AuthProvider` remount (React StrictMode/HMR) dan dapat membatalkan resolver yang masih berjalan dari instance sebelumnya.
- `currentGeneration` dinaikkan pada setiap event autentikasi baru (`INITIAL_SESSION`, `SIGNED_IN`, `USER_UPDATED`, `SIGNED_OUT`) **sebelum** `capturedGeneration` ditangkap dan sebelum resolver dijadwalkan.
- Urutan pada setiap event dengan UUID: (1) `currentGeneration++`, (2) `capturedGeneration = currentGeneration`, (3) `previousUUID = activeSupabaseUUIDRef.current` **sebelum** penimpaan, (4) `activeSupabaseUUIDRef.current = capturedUUID`, (5) tentukan cabang (transisi akun / pemilik cocok / resolusi), (6) `clearActiveIdentity()` bila cabang memerlukan, (7) jadwalkan resolver dengan `capturedGeneration`. Ini memastikan `capturedGeneration` selalu mencerminkan nilai generasi terbaru pada saat event ditangani, dan `previousUUID` selalu merepresentasikan UUID aktif sebelum penimpaan.
- Urutan `SIGNED_OUT`: (1) `currentGeneration++`, (2) `activeSupabaseUUIDRef.current = null`, (3) `clearActiveIdentity()`, (4) `sessionReady = false`, (5) `setUser(null)`. Tidak ada resolver.
- **Logout imperatif (`logoutSupabase()`):** `currentGeneration++` dan `activeSupabaseUUIDRef.current = null` dilakukan **sebelum** `await logoutSupabase()`, lalu `clearActiveIdentity()` di `finally`. Ini menutup jendela di mana resolver yang sedang berjalan dapat menulis identitas kembali setelah logout dimulai. `SIGNED_OUT` berikutnya bersifat idempoten.
- Aturan ini berlaku untuk **semua** event dalam `ALLOWED_EVENTS`, termasuk `USER_UPDATED` — tidak ada pengecualian kondisional pada `USER_UPDATED`.
- **Generation Guard #1:** Sebelum operasi asynchronous (`syncIdentityAfterSupabaseLogin()`), resolver memeriksa `generationAtStart !== currentGeneration`. Jika berbeda, resolver dibuang segera tanpa memulai operasi async.
- **Generation Guard #2:** Setelah semua operasi asynchronous selesai, resolver membandingkan `generationAtStart` dengan `currentGeneration` saat ini. Jika berbeda, hasil dibuang dan pembaruan identity store tidak dilanjutkan.
- Jalur legacy-only tidak memiliki operasi asynchronous (`getSession()` sinkron), sehingga pemeriksaan generation di jalur itu bersifat defensif dan selalu lolos selama tidak ada event lain yang menyela. Generation guard tetap wajib karena jalur ini berbagi `currentGeneration` dengan resolver Supabase.
- Perbandingan Generation Guard #2 dilakukan **setelah** operasi asynchronous, sehingga generation yang berubah selama pemrosesan asynchronous akan terdeteksi.
- Resolver baru yang dijadwalkan dengan `capturedGeneration` terbaru **tidak langsung dianggap kedaluwarsa** — Generation Guard #1 dan #2 membandingkan dengan `currentGeneration` yang dapat dinaikkan oleh event yang lebih baru saja.

### Aturan pemanggilan clearActiveIdentity()

`clearActiveIdentity()` mengosongkan `identityStore.activeUserIds`, `identityStore.uuid`, `identityStore.legacyId`, dan menetapkan `identityStore.identityReady = false`. Tidak menyentuh `activeSupabaseUUIDRef`.

| Event | `clearActiveIdentity()` dipanggil? | Alasan |
|-------|-----------------------------------|--------|
| `INITIAL_SESSION` (dengan sesi Supabase) | **Ya** | Membersihkan identitas lama sebelum UUID baru ditetapkan. |
| `INITIAL_SESSION` (tanpa sesi Supabase, legacy-only) | **Ya** | Membersihkan identitas lama sebelum memeriksa sesi legacy. |
| `SIGNED_IN` | **Ya** | Membersihkan identitas pengguna lama sebelum UUID baru ditetapkan. |
| `USER_UPDATED` | **Kondisional** | Hanya jika UUID berbeda (A → B atau A → null), atau null → UUID (defensif). Jika UUID sama dan pemilik cocok (identityStore.uuid === capturedUUID), tidak dipanggil. |
| `SIGNED_OUT` | **Ya** | Membersihkan semua identitas saat logout / kedaluwarsa. |
| Logout Supabase imperatif (`logoutSupabase()`) | **Ya** | Membersihkan identitas segera (fail-closed) sebelum `signOut()` selesai; `SIGNED_OUT` berikutnya mengulang secara idempoten. |
| Sesi Supabase ada tetapi email belum terverifikasi | **Ya** | Tidak ada identitas yang boleh dipakai CRUD; `identityReady = true` dengan `activeUserIds = []`. |
| `TOKEN_REFRESHED` | **Tidak** | Event diabaikan sepenuhnya, tidak ada perubahan identitas. |

**Aturan penting:**
- `clearActiveIdentity()` dipanggil paling banyak sekali per event autentikasi. Pengecualian: logout imperatif memanggilnya lebih awal, lalu `SIGNED_OUT` memanggilnya lagi — idempoten dan tidak berbahaya.
- `clearActiveIdentity()` dipanggil **setelah** `previousUUID` dibandingkan dan **setelah** `activeSupabaseUUIDRef.current` diperbarui (untuk event dengan UUID). Untuk `SIGNED_OUT`, dipanggil setelah `currentGeneration++` dan setelah `activeSupabaseUUIDRef.current = null`.
- Untuk `USER_UPDATED`: `clearActiveIdentity()` dipanggil pada kasus transisi UUID berbeda (A → B), UUID A → null, dan null → UUID (defensif, karena previousUUID null TIDAK berarti identityStore kosong). Pada kasus UUID sama, hanya dipanggil jika identityStore.uuid !== capturedUUID atau identityStore.identityReady !== true. Jika UUID sama, pemilik cocok (identityStore.uuid === capturedUUID), dan identityReady === true, `clearActiveIdentity()` tidak dipanggil.
- Identitas lama tidak dapat digunakan setelah akun berganti karena `clearActiveIdentity()` mengosongkan `activeUserIds`, dan resolver baru (dengan generation terbaru) akan menetapkan identitas baru melalui `setActiveIdentity()`.
- `clearActiveIdentity()` sudah menetapkan `identityReady = false`. Pemanggilan `setIdentityReady(false)` terpisah setelahnya tidak diperlukan dan tidak ada dalam pseudocode. Ketika resolver selesai dan generation guard lolos, `setActiveIdentity()` lalu `setIdentityReady(true)` dipanggil.

### Aturan kondisional USER_UPDATED

`USER_UPDATED` diproses secara kondisional untuk menghindari pembersihan identitas yang tidak perlu, sambil memastikan identitas lama tidak dapat diwarisi oleh UUID baru:

| Kondisi UUID | Kondisi identityStore.uuid | Kondisi identityReady | Aksi `clearActiveIdentity()` | Aksi Resolver | Keterangan |
|-------------|---------------------------|----------------------|------------------------------|---------------|------------|
| Berbeda (A → B) | Tidak relevan | Tidak relevan | **Ya** | Resolver penuh dijadwalkan | Transisi akun, identitas lama harus dibersihkan |
| null → UUID B | Tidak relevan | Tidak relevan | **Ya (defensif)** | Resolver pemulihan dijadwalkan | previousUUID null TIDAK berarti identityStore kosong |
| UUID A → null | Tidak relevan | Tidak relevan | **Ya** | Tidak ada resolver | Edge case, bersihkan identitas lama |
| Sama (A → A) | === capturedUUID | `true` | **Tidak** | Tidak ada | Pemilik cocok, identitas siap, metadata update saja |
| Sama (A → A) | !== capturedUUID atau null | Tidak relevan | **Ya** | Resolver pemulihan dijadwalkan | Pemilik tidak cocok, identitas harus dibersihkan |
| Sama (A → A) | === capturedUUID | `false` | **Ya** | Resolver pemulihan dijadwalkan | Pemilik cocok tapi identitas belum siap |

**Pemeriksaan verifikasi email (berlaku sebelum tabel di atas):** Sesi Supabase dengan UUID tetapi `email_confirmed_at` kosong tidak menghasilkan identitas apa pun: `clearActiveIdentity()` lalu `identityReady = true` dengan `activeUserIds = []`. Ini menjaga aturan Fase 3 ("CRUD ditolak hingga email terverifikasi") tetap berlaku di lapisan `getActiveUserIds()`, bukan hanya di UI. Legacy-only tidak dipakai selama sesi Supabase ada.

**Konsep Identity Ownership:**

`identityStore.uuid` adalah penanda kepemilikan identitas aktif. Sebelum mempertahankan identitas tanpa pembersihan, sistem memverifikasi bahwa `identityStore.uuid === capturedUUID` **dan** `identityStore.identityReady === true`. Jika salah satu tidak terpenuhi, identitas adalah milik pengguna lain atau belum valid, dan harus dibersihkan.

**Alasan aturan kondisional:**
- `USER_UPDATED` dipicu Supabase saat metadata profil berubah (email, `email_confirmed_at`, `user_metadata`). Ini **bukan** pergantian akun — UUID tetap sama.
- `previousUUID === null` **tidak berarti** `identityStore` kosong. Identitas lama dari sesi sebelumnya bisa masih tersimpan dalam `identityStore.uuid`, `identityStore.legacyId`, atau `identityStore.activeUserIds`. Oleh karena itu, kasus null → UUID B selalu memanggil `clearActiveIdentity()` secara defensif.
- Jika `identityReady === true` dan UUID sama dan `identityStore.uuid === capturedUUID`, identitas sudah terverifikasi dan siap untuk CRUD. Menghapus identitas hanya karena metadata berubah akan memblokir CRUD secara sementara tanpa kebutuhan.
- Jika `identityStore.uuid !== capturedUUID`, identitas saat ini adalah milik pengguna yang berbeda dan harus dibersihkan sebelum UUID baru diatur.
- Generation Guard #1 dan #2 tetap melindungi resolver yang dijadwalkan dari operasi yang kedaluwarsa.
- Tidak ada risiko identitas lama tertinggal karena `activeSupabaseUUIDRef.current` selalu di-update ke `capturedUUID` sebelum keputusan `clearActiveIdentity()` diambil, dan `identityStore.uuid` selalu dicek sebelum identitas dipertahankan.

**Pemulihan identityStore ketika identitas belum siap:**
- Saat `identityReady === false` dan `activeUserIds = []`, CRUD ditolak (mengembalikan `[]`).
- Resolver yang dijadwalkan melalui `INITIAL_SESSION` atau `SIGNED_IN` akan menyelesaikan identitas dan menetapkan `identityReady = true` setelah generation guard lolos.
- Jika resolver dibuang oleh generation guard, event yang membatalkannya sudah menaikkan generation dan (kecuali `SIGNED_OUT` dan cabang tanpa-identitas) menjadwalkan resolver baru. `identityReady` tidak tertinggal `false` selama masih ada sesi valid. Cabang `email_confirmed_at` kosong menetapkan `identityReady = true` dengan `activeUserIds = []`.

---

Berikut adalah algoritma konkret untuk resolver (pseudocode, bukan implementasi):

```
function onAuthStateChange(event, supabaseUser) {
  // HANYA operasi sinkron di sini — tidak ada await, tidak ada operasi async Supabase langsung
  const capturedUUID = supabaseUser?.id ?? null
  const capturedEmail = supabaseUser?.email ?? null
  const capturedEmailConfirmedAt = supabaseUser?.email_confirmed_at ?? null
  const capturedCreatedAt = supabaseUser?.created_at ?? null

  // Allowlist event yang memerlukan resolusi identitas.
  // Event lain (termasuk TOKEN_REFRESHED) diabaikan sepenuhnya — tidak menaikkan
  // currentGeneration, tidak mengosongkan identitas aktif, tidak mengubah identityReady,
  // dan tidak menjadwalkan resolver.
  const ALLOWED_EVENTS = ['INITIAL_SESSION', 'SIGNED_IN', 'USER_UPDATED', 'SIGNED_OUT']
  if (!ALLOWED_EVENTS.includes(event)) return

  if (event === 'SIGNED_OUT') {
    // Urutan: generation dulu (batalkan resolver yang berjalan), lalu ref, lalu store.
    currentGeneration++
    activeSupabaseUUIDRef.current = null
    clearActiveIdentity()          // uuid, legacyId, activeUserIds, identityReady
    sessionReady = false
    setUser(null)
    return
  }

  // Pemulihan legacy-only: INITIAL_SESSION tanpa sesi Supabase.
  // Seluruh jalur ini SINKRON — tidak ada await.
  if (event === 'INITIAL_SESSION' && !capturedUUID) {
    currentGeneration++
    const capturedGeneration = currentGeneration
    activeSupabaseUUIDRef.current = null
    clearActiveIdentity()          // identityReady = false
    sessionReady = true

    // getSession() adalah fungsi sinkron yang mengembalikan User | null
    // (bukan objek sesi dengan properti .user).
    const legacyUser = getSession()

    // Pemeriksaan generation bersifat defensif: tidak ada await di jalur ini,
    // sehingga nilainya selalu sama. Tetap dipertahankan karena jalur ini
    // berbagi currentGeneration dengan resolver Supabase.
    if (capturedGeneration !== currentGeneration) return

    if (legacyUser && legacyUser.id) {
      // Legacy valid: uuid tetap null (legacy ID BUKAN UUID Supabase).
      identityStore.setActiveIdentity(null, legacyUser.id)
    }
    // Legacy tidak valid: activeUserIds tetap [] dari clearActiveIdentity().
    // Resolusi selesai pada kedua kasus.
    identityStore.setIdentityReady(true)
    return
  }

  // Tidak ada deduplikasi berbasis (event, capturedUUID): setiap event dengan UUID
  // selalu di-resolve. Resolver yang kedaluwarsa dibuang oleh generation guard.

  // Setiap event baru: increment generation dulu, baru capture generation
  currentGeneration++
  const capturedGeneration = currentGeneration

  // Ambil UUID aktif sebelumnya SEBELUM activeSupabaseUUIDRef diperbarui.
  const previousUUID = activeSupabaseUUIDRef.current

  // Deteksi pergantian akun berdasarkan kombinasi UUID lama dan baru:
  // - UUID A → UUID B: pergantian akun, wajib bersihkan identitas lama.
  // - null → UUID B: login pertama atau pemulihan sesi. previousUUID null
  //   TIDAK berarti identityStore kosong — identitas lama dari sesi sebelumnya
  //   bisa masih tersimpan. Wajib pembersihan defensif.
  // - UUID A → null: kasus edge (logout-like), wajib bersihkan identitas lama.
  // - UUID A → UUID A: hanya aman melewati pembersihan jika store dimiliki
  //   UUID yang sama DAN identitas sudah siap.
  const isAccountTransition =
    previousUUID !== null && capturedUUID !== null && previousUUID !== capturedUUID

  // Tetapkan UUID aktif baru setelah perbandingan selesai.
  activeSupabaseUUIDRef.current = capturedUUID
  sessionReady = true

  // Pemeriksaan kepemilikan identitas: store hanya boleh dipertahankan jika
  // uuid pemilik sama dengan UUID sesi saat ini dan identityReady === true.
  const active = identityStore.getActiveIdentity()
  const ownerMatches =
    capturedUUID !== null &&
    active.uuid === capturedUUID &&
    active.identityReady === true

  if (capturedUUID === null) {
    // UUID A → null: tidak ada UUID baru. Bersihkan identitas lama, tanpa resolver.
    clearActiveIdentity()
    return
  }

  if (!capturedEmailConfirmedAt) {
    // Sesi Supabase ada tetapi email belum terverifikasi: tidak ada identitas
    // yang boleh dipakai CRUD. Legacy-only TIDAK dipakai selama sesi Supabase ada.
    clearActiveIdentity()
    identityStore.setIdentityReady(true)   // resolusi selesai; activeUserIds tetap []
    return
  }

  if (!isAccountTransition && previousUUID === capturedUUID && ownerMatches) {
    // UUID sama dan store dimiliki UUID yang sama: metadata berubah (USER_UPDATED).
    // Identitas tetap valid. Tidak ada pembersihan, tidak ada resolver.
    return
  }

  // Semua kasus lain (A → B, null → B, UUID sama tetapi pemilik tidak cocok
  // atau belum siap): bersihkan identitas lama lalu jadwalkan resolver baru.
  clearActiveIdentity()
  queueMicrotask(() =>
    resolveIdentity(capturedGeneration, capturedUUID, capturedEmail, capturedEmailConfirmedAt, capturedCreatedAt)
  )
}

async function resolveIdentity(generationAtStart, uuid, email, emailConfirmedAt, createdAt) {
  // Langkah 0: Generation Guard #1 — sebelum operasi async.
  // Jika generation sudah berubah, buang resolver segera tanpa memulai operasi async.
  if (generationAtStart !== currentGeneration) return

  // Langkah 1: pastikan entri mapping dibuat. Satu-satunya penulis mapping.
  // Fungsi ini di-export dari lib/supabase/auth.ts pada Fase 1 (lihat catatan di bawah).
  try {
    await syncIdentityAfterSupabaseLogin({
      id: uuid,
      email: email,
      email_confirmed_at: emailConfirmedAt,
      created_at: createdAt,
    })
  } catch (error) {
    // Kegagalan mapping tidak dianggap sebagai keberhasilan mapping.
    // Resolver tetap memakai mapping yang sudah tersedia di localStorage.
    console.warn('[resolveIdentity] syncIdentityAfterSupabaseLogin gagal:', error)
  }

  // Langkah 2: Generation Guard #2 — setelah operasi async selesai.
  if (generationAtStart !== currentGeneration) return

  // Langkah 3: baca mapping secara sinkron. Tidak ada await setelah titik ini.
  const entry = getStoredIdentityMap().find((e) => e.uuid === uuid) ?? null
  const legacyId = entry?.legacyId ?? null

  // Langkah 4: tulis identitas lalu tandai siap.
  // setActiveIdentity() menetapkan identityReady = false;
  // setIdentityReady(true) hanya dipanggil setelah identitas tertulis.
  identityStore.setActiveIdentity(uuid, legacyId)
  identityStore.setIdentityReady(true)
}

// Logout imperatif — menutup jendela resolver yang masih berjalan.
async function logout() {
  currentGeneration++                    // batalkan resolver yang sedang berjalan
  activeSupabaseUUIDRef.current = null
  try {
    await logoutSupabase()               // SIGNED_OUT akan datang; idempoten
  } finally {
    clearActiveIdentity()
    sessionReady = false
    setUser(null)
  }
}
```

**Catatan penting tentang pseudocode:**
- `currentGeneration` disimpan di **scope modul** dan dinaikkan **sebelum** `capturedGeneration = currentGeneration` ditangkap. Ini memastikan `generationAtStart` mencerminkan generasi terbaru dan tetap berlaku setelah `AuthProvider` remount.
- Generation Guard #1 berjalan **sebelum** `await syncIdentityAfterSupabaseLogin()`, mencegah resolver yang sudah kedaluwarsa memulai operasi async.
- Generation Guard #2 berjalan **setelah** `await syncIdentityAfterSupabaseLogin()`, mencegah resolver lama melanjutkan pembaruan identity store ketika generation sudah berubah.
- Tidak ada deduplikasi `(event, capturedUUID)`. Setiap event dengan UUID menjalankan resolver; generation guard yang membuang hasil basi.
- `syncIdentityAfterSupabaseLogin()` adalah fungsi **lokal** di `lib/supabase/auth.ts` yang menerima objek `{id, email, email_confirmed_at, created_at}` dan mengembalikan `Promise<void>`. Ia **tidak mengembalikan mapping data**, hanya menulis ke `temubalik_identity_map`. Resolver membaca `getStoredIdentityMap()` untuk menentukan legacyId.
- **Keputusan akses `syncIdentityAfterSupabaseLogin()` (Masalah D):** Fase 1 mengekspor fungsi yang sudah ada (`export async function syncIdentityAfterSupabaseLogin`) tanpa membuat fungsi baru. AuthProvider mengimpornya langsung. Tidak ada wrapper kedua dan tidak ada penulis mapping kedua. Alternatif (memindahkan resolver ke `lib/supabase/auth.ts`) tidak dipakai agar resolver tetap satu tempat dengan generation guard.
- **Batas sampingan `syncIdentityAfterSupabaseLogin()`:** Fungsi ini tidak menerima parameter generation dan tidak memeriksa generation selama eksekusi. Jika generation berubah selama `await` berjalan, fungsi tetap dapat menyelesaikan penulisan mapping ke `temubalik_identity_map`. Generation Guard #2 hanya mencegah resolver melanjutkan pembaruan state identitas aktif (`setActiveIdentity` / `setIdentityReady`). Mapping yang ditulis bukan sumber kebenaran identitas aktif dan bukan mekanisme otorisasi keamanan.
- Kegagalan `syncIdentityAfterSupabaseLogin()` (termasuk exception) ditangkap oleh `try-catch`. Kegagalan mapping tidak dianggap sebagai keberhasilan mapping, tetapi resolver tetap menentukan identitas aktif dari mapping yang sudah tersedia di localStorage melalui `getStoredIdentityMap()`.
- `email`, `emailConfirmedAt`, `createdAt` ditangkap dari objek `supabaseUser` saat callback diterima dan diteruskan sebagai parameter `resolveIdentity`.
- `previousUUID` digunakan untuk deteksi pergantian akun: dibandingkan dengan `capturedUUID` sebelum `activeSupabaseUUIDRef.current` diperbarui.
- Pemeriksaan `email_confirmed_at` dilakukan **sebelum** penjadwalan resolver. Sesi Supabase tanpa email terverifikasi tidak pernah menghasilkan `activeUserIds` berisi UUID.
- `activeUserIds` dihitung secara internal oleh `identityStore.setActiveIdentity(uuid, legacyId)`, bukan variabel lokal `AuthProvider`.
- `identityReady` hanya dimiliki oleh `identityStore`. `AuthProvider` hanya memiliki `sessionReady`.

### 5.4 State machine identitas aktif

| State | Kondisi | `sessionReady` | `identityReady` | `uuid` | `legacyId` | `activeUserIds` |
|-------|---------|----------------|-----------------|--------|------------|-----------------|
| A (Initial) | Belum ada sesi, masih loading | `false` | `false` | `null` | `null` | `[]` |
| B (Sesi Supabase dipulihkan) | `INITIAL_SESSION` atau `SIGNED_IN`, UUID tersedia, email terverifikasi, resolver belum selesai | `true` | `false` | `null` | `null` | `[]` |
| B' (Email belum terverifikasi) | Sesi Supabase ada, `email_confirmed_at` kosong | `true` | `true` | `null` | `null` | `[]` |
| C (Mapping diverifikasi) | Resolver selesai. Valid → `[uuid, legacyId]`. Tidak ada/tidak valid → `[uuid]`. Legacy-only valid → `[legacyId]` dengan `uuid = null` | `true` | `true` | UUID atau `null` (legacy-only) | legacyId hasil mapping atau legacy-only, atau `null` | Sesuai validasi |
| D (Sesi berakhir) | `SIGNED_OUT` atau logout imperatif | `false` | `false` | `null` | `null` | `[]` |

**Catatan penting:** Pada state B (`sessionReady = true` tapi `identityReady = false`), `activeUserIds` tetap `[]` meski UUID sudah tersedia. CRUD tetap ditolak hingga `identityReady = true`. Ini mencegah penggunaan UUID sebagai identitas utama sebelum identity mapping divalidasi. Pada state B' `getActiveUserIds()` juga mengembalikan `[]` karena `activeUserIds = []`.

`identityReady` hanya dimiliki oleh `identityStore` dan **tidak** merupakan status login. `identityReady = true` berarti resolusi identitas selesai; identitas aktif hanya boleh dipakai CRUD jika `activeUserIds` tidak kosong. `sessionReady = true` hanya berarti sesi Supabase sudah dipulihkan (atau pemeriksaan legacy-only selesai), belum berarti identitas siap untuk CRUD.

**Alur pemulihan legacy-only:**
Jika `INITIAL_SESSION` tidak memiliki sesi Supabase:
1. AuthProvider memeriksa sesi legacy (`temubalik_session` via `getSession()`, sinkron).
2. Validasi sesi legacy dilakukan (apakah ada user dengan ID non-kosong).
3. Jika valid, `setActiveIdentity(null, legacyId)` → `activeUserIds = [legacyId]`, `uuid` tetap `null`, lalu `identityReady = true`.
4. Jika tidak valid atau tidak tersedia, identitas tetap `[]` dan `identityReady = true` setelah pemeriksaan selesai.
5. Jika sesi Supabase tersedia (terverifikasi maupun belum), legacy ID tidak dipakai sama sekali: hanya mapping valid yang boleh menggabungkan legacy ID dengan UUID.

---

## 6. Penanganan onAuthStateChange dan Race Condition

### 6.1 Siklus hidup listener

- Listener terdaftar di `useEffect` dengan dependency array kosong (`[]`), sehingga terdaftar sekali saat mount.
- Cleanup function dari `useEffect` yang sama memanggil fungsi unsubscribe dari Supabase (`onAuthStateChange` callback return), sehingga listener dibersihkan saat komponen unmount.
- Tidak ada state update komponen pada komponen yang sudah unmount karena cleanup mencegahnya. Resolver yang sudah dijadwalkan tetap boleh selesai setelah unmount karena ia hanya menulis ke `identityStore` level modul (dijaga generation guard), bukan ke state React.

### 6.2 Keamanan asynchronous di callback auth

- Callback `onAuthStateChange` hanya melakukan operasi sinkron: `setUser(...)`, `clearActiveIdentity()`, `setSessionReady(...)`, dan penjadwalan resolver via `queueMicrotask()` di luar konteks callback langsung. `clearActiveIdentity()` sudah menetapkan `identityReady = false`.
- **Tidak ada panggilan asynchronous langsung di dalam callback listener** (tidak ada `await` di dalam callback).
- `syncIdentityAfterSupabaseLogin()` dipanggil oleh resolver yang dijadwalkan, bukan langsung dari callback.
- `identityReady` hanya dimiliki oleh `identityStore` melalui `identityStore.setIdentityReady()`. Tidak ada state `identityReady` duplikat di `AuthProvider`.
- `TOKEN_REFRESHED`: tidak memerlukan perubahan identitas karena UUID tidak berubah.

### 6.3 Analisis race condition

| Titik | Kondisi | Dampak pada identitas |
|-------|---------|----------------------|
| `INITIAL_SESSION` | Sesi Supabase tersimpan di browser, terdeteksi saat mount | `sessionReady = true`, `identityReady = false`, `activeUserIds = []` |
| `SIGNED_IN` | Login baru berhasil | `sessionReady = true`, `identityReady = false`, `activeUserIds = []` |
| Resolver dijadwalkan | `queueMicrotask(() => resolveIdentity(...))` di luar callback | Resolver berjalan setelah callback selesai |
| `syncIdentityAfterSupabaseLogin()` | Identity mapping diperiksa (asynchronous, bagian dari resolver) | Setelah selesai: `identityReady = true`, `activeUserIds = [uuid]` atau `[uuid, legacyId]` |
| Sesi Supabase tanpa email terverifikasi | `email_confirmed_at` kosong | `sessionReady = true`, `identityReady = true`, `uuid = null`, `activeUserIds = []` (CRUD ditolak) |
| `USER_UPDATED` (UUID sama, pemilik cocok, siap) | Metadata profil berubah | Tidak ada perubahan identitas |
| Logout imperatif | `logoutSupabase()` dipanggil | `currentGeneration++`, `activeSupabaseUUIDRef = null` sebelum `await`, lalu `clearActiveIdentity()`, `sessionReady = false`, `activeUserIds = []` |
| `SIGNED_OUT` | Logout atau kedaluwarsa | `sessionReady = false`, `identityReady = false`, `uuid = null`, `legacyId = null`, `activeUserIds = []` |
| Pemulihan legacy-only | Tidak ada sesi Supabase, tapi sesi legacy valid | `sessionReady = true`, `identityReady = true`, `uuid = null`, `activeUserIds = [legacyId]` |

**Risiko teridentifikasi:** Jika `getActiveUserIds()` dipanggil antara `SIGNED_IN`/`INITIAL_SESSION` dan selesainya resolver, `identityReady` masih `false`, sehingga `activeUserIds = []` dan CRUD ditolak. Ini **aman** — tidak ada data yang tersimpan dengan identitas yang belum tervalidasi.

**Risiko lebih besar dihindari:** `getActiveUserIds()` **tidak membaca** `temubalik_active_user_ids` mentah. Semua identitas berasal dari store yang dikontrol oleh `AuthProvider`.

**Sesi legacy yang tidak cocok:** Jika sesi legacy tersimpan di `temubalik_session` tetapi legacy ID-nya tidak terhubung melalui identity mapping dengan UUID Supabase yang aktif, legacy ID tersebut tidak boleh ditambahkan ke identitas aktif. Sesi legacy yang tidak cocok diabaikan untuk keperluan identitas aktif Supabase.

**Sesi Supabase ada tetapi belum terverifikasi:** identitas kosong (`activeUserIds = []`) dan sesi legacy tidak dipakai. Setelah email terverifikasi, event Supabase berikutnya (`SIGNED_IN` atau `USER_UPDATED` dengan `email_confirmed_at` terisi) memicu resolusi baru.

---

## 7. Diagram Alur Proses

```
Mount AuthProvider
    │
    ▼
identityStore: identityReady=false, activeUserIds=[], uuid=null, legacyId=null
AuthProvider: user=null, sessionReady=false, activeSupabaseUUIDRef=null
Module scope: currentGeneration=0
    │
    ▼
useEffect → onAuthStateChange listener terdaftar
    │
    ├─ SIGNED_OUT ───────────────────────────────────────────────────┤
    │   → currentGeneration++                                      │
    │   → activeSupabaseUUIDRef.current = null                     │
    │   → clearActiveIdentity() (uuid, legacyId, activeUserIds, identityReady=false) │
    │   → sessionReady = false, setUser(null)                      │
    │   → CRUD ditolak                                             │
    │                                                              │
    ├─ INITIAL_SESSION (tidak ada sesi Supabase, legacy-only) ─────┤
    │   → currentGeneration++                                      │
    │   → capturedGeneration = currentGeneration                  │
    │   → activeSupabaseUUIDRef.current = null                     │
    │   → clearActiveIdentity()                                    │
    │   → sessionReady = true                                      │
    │   → legacyUser = getSession() (sinkron)                      │
    │   → generation guard defensif (selalu lolos: tanpa await)    │
    │   → legacy valid → setActiveIdentity(null, legacyId)         │
    │     (uuid tetap null; activeUserIds = [legacyId])            │
    │   → legacy tidak valid → activeUserIds tetap []              │
    │   → setIdentityReady(true)                                   │
    │                                                              │
    ├─ INITIAL_SESSION / SIGNED_IN / USER_UPDATED (dengan UUID) ──┤
    │   → currentGeneration++                                      │
    │   → capturedGeneration = currentGeneration                  │
    │   → previousUUID = activeSupabaseUUIDRef.current             │
    │   → activeSupabaseUUIDRef.current = capturedUUID             │
    │   → isAccountTransition = previousUUID !== null && capturedUUID !== null && previousUUID !== capturedUUID │
    │   → ownerMatches = store.uuid === capturedUUID && identityReady === true │
    │   → sessionReady = true                                      │
    │   → Jika capturedUUID === null:                              │
    │       → clearActiveIdentity(); return (tanpa resolver)        │
    │   → Jika email_confirmed_at kosong:                           │
    │       → clearActiveIdentity()                                 │
    │       → setIdentityReady(true) (activeUserIds tetap [])       │
    │       → return (tanpa resolver)                               │
    │   → Jika !isAccountTransition && previousUUID === capturedUUID && ownerMatches: │
    │       → return (metadata update; identitas tetap)             │
    │   → Selain itu (A → B, null → B, pemilik tidak cocok, belum siap): │
    │       → clearActiveIdentity()                                 │
    │       → queueMicrotask(resolveIdentity(capturedGeneration, ...)) │
    │                                                              │
    ├─ TOKEN_REFRESHED / event lain ────────────────────────────────┤
    │   → diabaikan sepenuhnya (tidak ada perubahan state)         │
    │                                                              │
    ├─ Logout imperatif (logoutSupabase) ───────────────────────────┤
    │   → currentGeneration++                                      │
    │   → activeSupabaseUUIDRef.current = null                     │
    │   → try { await logoutSupabase() } finally {                 │
    │        clearActiveIdentity(); sessionReady = false; setUser(null) } │
    │                                                              │
    ├─ Resolver (di luar callback via queueMicrotask) ─────────────┤
    │   → Generation Guard #1: generationAtStart !== currentGeneration → buang │
    │   → await syncIdentityAfterSupabaseLogin(...) (try-catch, satu-satunya penulis mapping) │
    │   → Generation Guard #2: generationAtStart !== currentGeneration → buang │
    │   → entry = getStoredIdentityMap().find(e => e.uuid === uuid) │
    │   → setActiveIdentity(uuid, entry?.legacyId ?? null)          │
    │       (menetapkan identityReady = false secara internal)      │
    │   → setIdentityReady(true)                                   │
    │   → CRUD sekarang diizinkan                                  │
    │                                                              │
    └─ Selesai ────────────────────────────────────────────────────┘

CRUD (saveReport, updateReport, deleteReport, saveClaim, dll.)
    │
    ▼
getActiveUserIds() → identityStore.getActiveIdentity()
    │
    ├─ identityReady === false → return [] → CRUD ditolak (null/false)
    ├─ identityReady === true → activeUserIds = [uuid] atau [uuid, legacyId] atau [legacyId]
    │   ├─ activeUserIds[0] === UUID (saat tersedia) → gunakan sebagai userId utama
    │   └─ activeUserIds[0] === legacyId (saat tidak ada Supabase) → gunakan legacyId
```

---

## 8. Urutan Implementasi Fase 1–7

Urutan berikut dirancang sehingga tidak ada tahap yang menghasilkan kondisi identitas sementara yang salah. Setiap fase memiliki tujuan, file yang diubah, kondisi selesai, dan pengujian yang harus lulus sebelum melanjutkan.

### Fase 1: Fondasi Session, Identity Store, dan Kesiapan Identitas

**Tujuan:** Membangun mekanisme identitas aktif yang dapat diakses secara sinkron oleh `data.ts`, terpisah dari React state, dan tidak mempercayai `temubalik_active_user_ids` mentah. Fase 1 mencakup pemulihan `INITIAL_SESSION`, penanganan `SIGNED_IN` dan `SIGNED_OUT`, generation ID, SSR-safe identity store, pemulihan legacy-only, dan pengujian reload serta pergantian akun.

**File yang diubah:**
- `apps/web/lib/identityStore.ts` (BARU) — modul identitas klien dengan `setActiveIdentity(uuid, legacyId)`, `setIdentityReady(ready)`, `getActiveIdentity()`, `clearActiveIdentity()`, `isIdentityReady()`.
- `apps/web/lib/supabase/auth.ts` — ekspor fungsi yang sudah ada: `export async function syncIdentityAfterSupabaseLogin(...)`. Tidak ada fungsi baru dan tidak ada penulis mapping kedua.
- `apps/web/components/AuthProvider.tsx` — ganti jalur `init()`/`sessionSeqRef` untuk identitas dengan `onAuthStateChange` listener + identity resolver; tambah `sessionReady`, `activeSupabaseUUIDRef`, `currentGeneration` (module scope), dan pemanggilan `identityStore.setActiveIdentity()` / `clearActiveIdentity()` / `setIdentityReady()`; hapus semua penulisan langsung `temubalik_active_user_ids` (`setActiveUserIdsSingle`, `removeItem` sebagai bagian logika identitas); tangani `INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `USER_UPDATED`; logout imperatif menaikkan `currentGeneration` + mengosongkan `activeSupabaseUUIDRef` sebelum `await`. `sessionSeqRef` boleh tetap ada hanya untuk pemuatan profil tampilan.
- `apps/web/lib/data.ts` — ubah `getActiveUserIds()` untuk membaca dari `identityStore.getActiveIdentity()` (bukan localStorage mentah, bukan React state langsung).

**Kondisi selesai:**
- Store dimulai dengan `identityReady = false`, `activeUserIds = []`, `uuid = null`, `legacyId = null`.
- `setActiveIdentity()` selalu menetapkan `identityReady = false` secara internal; `setIdentityReady(true)` hanya dipanggil setelah identitas tertulis.
- `getActiveUserIds()` mengembalikan `[]` selama `identityReady === false` (CRUD ditolak).
- `INITIAL_SESSION` memicu resolver; `SIGNED_IN` memicu resolver; `SIGNED_OUT` membersihkan identitas. Tidak ada deduplikasi `(event, capturedUUID)`.
- Generation ID (`currentGeneration`, module scope) dinaikkan saat setiap event autentikasi baru, logout imperatif, dan `SIGNED_OUT` sebelum resolver dijadwalkan; resolver yang outdated dibuang oleh Generation Guard #1 dan #2.
- Sesi Supabase dengan `email_confirmed_at` kosong tidak pernah menghasilkan `activeUserIds` berisi UUID.
- Saat SSR: `identityReady = false`, `activeUserIds = []`.
- Pemulihan legacy-only: jika tidak ada sesi Supabase tetapi sesi legacy valid, `activeUserIds = [legacyId]`, `uuid = null`, dan `identityReady = true`.
- `identityReady` hanya dimiliki oleh `identityStore`; tidak ada state `identityReady` di `AuthProvider`.
- Tidak ada penulis identitas lain: `temubalik_active_user_ids` tidak dibaca maupun ditulis oleh logika identitas.

**Pengujian yang harus lulus sebelum Fase 2:**
- State awal store (sebelum event apa pun) → `isIdentityReady()` = `false`, `getActiveUserIds()` = `[]`.
- Mount halaman tanpa login maupun sesi legacy → setelah `INITIAL_SESSION` selesai: `identityReady = true`, `uuid = null`, `getActiveUserIds()` = `[]`.
- Reload halaman setelah login Supabase → `identityReady` = `true`, `identityStore.uuid` = UUID, `activeUserIds[0]` = UUID.
- Pergantian akun (login pengguna berbeda) → generation dinaikkan, identitas lama dibuang, identitas baru diterapkan.
- Logout (lewat UI maupun `logoutSupabase()` langsung) → generation dinaikkan, `clearActiveIdentity()` dipanggil, `getActiveUserIds()` = `[]`; resolver yang sedang menunggu `await` tidak dapat menulis identitas kembali.
- Sesi Supabase ada tetapi `email_confirmed_at` kosong → `getActiveUserIds()` = `[]`.
- Tidak login → `getActiveUserIds()` = `[]`.
- Tidak ada crash saat `getActiveUserIds()` dipanggil sebelum `identityReady` (harus mengembalikan `[]`).
- Sesi legacy-only tanpa Supabase → `activeUserIds = [legacyId]`, `uuid = null`, `identityReady = true`.
- Sesi legacy yang tidak cocok dengan UUID Supabase aktif → legacy ID diabaikan.
- Validasi `setActiveIdentity()`: `(uuid, null)` → `[uuid]`; `(uuid, legacyId)` → `[uuid, legacyId]`; `(null, legacyId)` → `[legacyId]`; `(null, null)` → `[]`; `identityReady` selalu `false` setelahnya.

### Fase 2: Identity Mapping dan Identitas-Aware

**Tujuan:** Menambahkan fungsi helper untuk mengenali UUID dan legacyId yang milik sama-sama pengguna sebagai satu identitas.

**File yang diubah:**
- `apps/web/lib/data.ts` — tambah fungsi helper `getUserIdentities()`, `isSameUser(idA, idB)`, `normalizeUserId(reportUserId, activeIds)`.

**Kondisi selesai:**
- `isSameUser(uuid, legacyId)` = true jika entri mapping valid dan tidak duplikat.
- `isSameUser(uuid, idOrangLain)` = false.
- Helper bekerja dengan satu identitas saja jika mapping tidak lengkap.

**Pengujian yang harus lulus sebelum Fase 3:**
- Login Supabase dengan email yang cocok akun legacy → `getUserIdentities()` = `[uuid, legacyId]`.
- Login Supabase tanpa legacyId → `getUserIdentities()` = `[uuid]` saja.

### Fase 3: Integrasi Halaman Login dan Daftar

**Tujuan:** Menambahkan opsi login dan daftar melalui Supabase ke halaman `/masuk` dan `/daftar` yang sudah ada, tanpa mengasumsikan halaman login Supabase terpisah sudah ada.

**File yang diubah:**
- `apps/web/components/AuthProvider.tsx` — expose `loginSupabase` dan `registerSupabase` ke konteks.
- `apps/web/app/masuk/page.tsx` — tambah opsi login Supabase via `loginSupabase`.
- `apps/web/app/daftar/page.tsx` — tambah opsi daftar Supabase via `registerSupabase`.

**Kondisi selesai:**
- Login via `/masuk` (Supabase) menghasilkan sesi Supabase aktif dan UUID.
- Daftar via `/daftar` (Supabase) menghormati verifikasi email: jika email belum diverifikasi, sesi tidak aktif dan CRUD ditolak.
- Fungsi legacy (`login`, `register`) tetap tersedia untuk kompatibilitas.

**Pengujian yang harus lulus sebelum Fase 4:**
- Login Supabase berhasil → `user.id` = UUID.
- Daftar Supabase dengan email confirmation aktif → sesi belum aktif hingga konfirmasi email, CRUD ditolak.
- Login legacy tetap bekerja seperti sebelumnya.

### Fase 4: Perubahan saveReport

**Tujuan:** Laporan baru yang dibuat oleh pengguna yang login melalui Supabase disimpan dengan `userId` = UUID Supabase.

**File yang diubah:**
- `apps/web/lib/data.ts` — `saveReport()` gunakan `activeUserIds[0]` (UUID saat tersedia, else legacyId).

**Kondisi selesai:**
- Laporan baru via Supabase disimpan dengan `userId` = UUID.
- Laporan baru via legacy disimpan dengan `userId` = legacy ID.
- Tidak ada migrasi laporan lama.

**Pengujian yang harus lulus sebelum Fase 5:**
- Pengguna login Supabase → buat laporan baru → `userId` = UUID.
- Pengguna login legacy-only → buat laporan baru → `userId` = legacy ID.
- Tidak login → `saveReport` mengembalikan `null`.

### Fase 5: Penyesuaian updateReport dan deleteReport

**Tujuan:** Pemilik yang benar tetap dapat mengelola laporan mereka, baik laporan baru (userId UUID) maupun laporan lama (userId legacyId), melalui identity mapping.

**File yang diubah:**
- `apps/web/lib/data.ts` — `updateReport()`, `deleteReport()` ganti `activeUserIds.includes()` dengan `isSameUser()`.
- `apps/web/app/laporan/[id]/edit/page.tsx` — ganti pengecekan `report.userId !== user.id` dengan `!isSameUser(report.userId, user.id)`.
- `apps/web/app/laporan/[id]/page.tsx` — `isOwner` menggunakan `isSameUser(report.userId, user.id)`.

**Kondisi selesai:**
- Pemilik migrasi (UUID) dapat mengedit/hapus laporan lama (`userId` legacyId) melalui mapping valid.
- Pelindungan `userId` dan `createdAt` dari `updateReport` tetap dipertahankan.
- Laporan lama tanpa `userId` tetap tidak dapat diedit/dihapus.

**Pengujian yang harus lulus sebelum Fase 6:**
- Pengguna migrasi edit laporan legacyId (mapping valid) → diizinkan.
- Pengguna migrasi edit laporan orang lain → ditolak.
- Pengguna legacy-only edit laporan miliknya → diizinkan.

### Fase 6: Penyesuaian Klaim dan getClaimsByUserId

**Tujuan:** Klaim tidak terfragmentasi antara UUID dan legacyId, dan pencegahan klaim-diri (self-claim) menggunakan identitas-aware.

**File yang diubah:**
- `apps/web/lib/data.ts` — `saveClaim()`, `updateClaimStatus()`, `canClaimReport()`, `getClaimsByUserId()` menggunakan `isSameUser()`.

**Kondisi selesai:**
- Klaim tidak terfragmentasi antara UUID dan legacyId.
- Self-claim diblokir via `isSameUser()`.
- `getClaimsByUserId(uuid)` mengembalikan klaim yang dibuat dengan legacyId dan sebaliknya.

**Pengujian yang harus lulus sebelum Fase 7:**
- Pengguna migrasi klaim laporan legacyId miliknya sendiri → diblokir self-claim.
- `getClaimsByUserId(uuid)` mengembalikan klaim legacyId yang sama pengguna.

### Fase 7: Pengujian Regresi Keseluruhan

**Tujuan:** Memastikan tidak ada fitur CRUD, klaim, atau kepemilikan yang rusak setelah implementasi Fase 3.

**File yang dibuat:**
- File tes baru untuk `apps/web/lib/data.ts` (belum ada test file untuk modul ini menurut audit).

**Kondisi selesai:**
- Semua skenario matriks pengujian lulus.
- localStorage lama (`temubalik_reports`, `temubalik_users`, `temubalik_session`, `temubalik_identity_map`) tidak terhapus setelah semua tes.

**Pengujian yang harus lulus:**
- Jalankan suite tes unit untuk `data.ts` dengan skenario matriks lengkap.
- Uji manual (E2E ringan) pada setiap halaman terkait untuk memastikan tombol Edit/Hapus/Klaim muncul atau tidak sesuai `isOwner` / `canClaim`.

---

## 9. Risiko dan Mitigasi

| Risiko | Dampak | Tingkat | Mitigasi |
|--------|--------|---------|----------|
| `getActiveUserIds()` dipanggil sebelum `identityReady` | CRUD tidak berjalan atau ditolak (`[]`) | Sedang | Pastikan semua pemanggil CRUD memeriksa `identityReady` atau `user !== null` sebelum operasi. |
| `temubalik_active_user_ids` manipulasi via localStorage | Tidak berdampak keamanan karena tidak dipercaya sebagai sumber kebenaran | Rendah | Identitas selalu berasal dari state AuthProvider / identity store, bukan localStorage mentah. |
| Dual session tanpa prioritas jelas | Legacy ID tidak boleh menimpa UUID | Tinggi | UUID selalu index [0]; legacy hanya ditambahkan jika mapping valid. |
| Sesi legacy yang tidak cocok digabungkan | Kebocoran kepemilikan data | Tinggi | Legacy ID yang tidak terkait mapping dengan UUID aktif diabaikan. |
| Identity mapping tidak lengkap | Pengguna migrasi tidak dapat kelola laporan lama | Tinggi | Pastikan mapping dibuat saat login Supabase (syncIdentityAfterSupabaseLogin). |
| Tidak ada test untuk `data.ts` sebelumnya | Regresi sulit terdeteksi otomatis | Sedang | Bangun cakupan tes secara bertahap dimulai Fase 7. |
| `getClaimsByUserId` berubah menjadi identitas-aware | Pemanggilan lama yang andalkan exact match menerima lebih banyak data | Sedang | Audit semua pemanggil `getClaimsByUserId` sebelum deploy. |
| Operasi async di callback onAuthStateChange | State inconsistency atau memory leak | Tinggi | Jangan jalankan async di dalam callback listener; gunakan identity resolver di luar callback. |
| Pergantian akun tanpa clearActiveIdentity | Identitas pengguna lama tertinggal | Tinggi | Panggil `clearActiveIdentity()` sebelum menetapkan identitas baru; gunakan generation ID untuk pembatalan resolver yang masih berjalan. |
| Identity store diakses saat SSR | State antar-request tercampur di server | Tinggi | `identityStore` hanya digunakan di browser; SSR selalu menghasilkan `identityReady = false`, `activeUserIds = []`. |
| Resolver tidak dipicu pada INITIAL_SESSION | Sesi Supabase tersimpan tapi identitas belum diselesaikan setelah reload | Tinggi | Resolver dipicu baik oleh `INITIAL_SESSION` maupun `SIGNED_IN`, tidak hanya oleh `loginSupabase()`. |
| Sesi Supabase belum terverifikasi dianggap identitas aktif | CRUD diizinkan untuk email belum terkonfirmasi | Tinggi | Pemeriksaan `email_confirmed_at` sebelum penjadwalan resolver: `clearActiveIdentity()` lalu `identityReady = true` dengan `activeUserIds = []`. |
| Resolver selesai setelah logout imperatif dimulai | Identitas lama tertulis kembali setelah pengguna logout | Tinggi | `logoutSupabase()` menaikkan `currentGeneration` dan mengosongkan `activeSupabaseUUIDRef` **sebelum** `await`, lalu `clearActiveIdentity()` di `finally`. |
| `currentGeneration` per-instance hilang saat `AuthProvider` remount (StrictMode/HMR) | Resolver lama dari instance sebelumnya lolos guard | Sedang | `currentGeneration` disimpan di scope modul; `identityStore` juga module-level. |
| Sesi berubah di tab lain | Tab ini masih memegang identitas lama sampai event/reload | Sedang | Batas yang diketahui; andalkan event Supabase dan reload. Bukan cakupan Fase 3 untuk sinkronisasi lintas tab. |
| Dua jalur penulis identitas (`init()` lama + resolver baru) | State identitas saling menimpa | Tinggi | Fase 1 menghapus penulisan langsung `temubalik_active_user_ids` dan jalur `init()` untuk identitas; hanya resolver dan `identityStore` yang menulis identitas aktif. |
| Generation Guard tidak mencakup semua event | Resolver lama menimpa identitas baru | Tinggi | Setiap event autentikasi (`INITIAL_SESSION`, `SIGNED_IN`, `USER_UPDATED`, `SIGNED_OUT`) harus increment `currentGeneration` sebelum capture `capturedGeneration`. |
| `syncIdentityAfterSupabaseLogin()` menulis mapping meskipun generation berubah | `temubalik_identity_map` berisi mapping yang tidak digunakan oleh identity store aktif | Rendah | Generation Guard #2 mencegah resolver melanjutkan pembaruan state. Mapping bukan sumber kebenaran identitas aktif dan bukan mekanisme otorisasi keamanan. |
| Exception di `resolveIdentity` tanpa try-catch | `identityReady` terjebak `false` permanen | Tinggi | Bungkus `syncIdentityAfterSupabaseLogin()` dalam `try-catch`; resolver tetap menetapkan `identityReady` berdasarkan mapping yang tersedia. |
| Pemulihan legacy-only gagal | Pengguna legacy tanpa Supabase kehilangan akses ke laporan lama | Sedang | AuthProvider memeriksa sesi legacy saat `INITIAL_SESSION` tanpa sesi Supabase; `identityReady = true` setelah pemeriksaan selesai. |

---

## 10. Batas Keamanan

- `temubalik_active_user_ids` dan `temubalik_identity_map` bukan mekanisme otorisasi keamanan. Keduanya hanya digunakan sebagai petunjuk identitas di lapisan aplikasi.
- Semua data ada di localStorage di sisi klien; pengguna dengan akses penuh ke browser dapat membaca dan menulis data ini secara langsung.
- Pemeriksaan client-side adalah validasi kepemilikan pada alur aplikasi (UX), bukan keamanan server. Pengguna yang memanipulasi browser dapat melewati UI ini.
- Perlindungan alur aplikasi ≠ keamanan server/database. Fase 3 hanya melindungi alur aplikasi dari kesalahan operasi pengguna biasa, bukan dari serangan sengaja yang memanipulasi penyimpanan klien.
- Kebutuhan RLS/server-side authorization tetap menjadi catatan terpisah. Jika di masa depan data dipindahkan ke tabel Supabase, RLS harus menggunakan `auth.uid()` sebagai sumber kebenaran, bukan `temubalik_active_user_ids` dari localStorage. Ini tidak termasuk dalam perubahan Fase 3.
- `identityStore` adalah state per-tab di memori. Perubahan sesi di tab lain tidak langsung tercermin sampai tab ini menerima event Supabase atau direload. Ini batas yang diketahui, bukan target Fase 3.

---

## 11. Kondisi Persetujuan Implementasi

Sebelum implementasi Fase 3 dimulai, tim harus menyetujui hal-hal berikut:

1. Dokumen rencana ini telah ditinjau dan disetujui.
2. Identity store (`identityStore.ts`) akan dibuat sebagai modul client-side terpisah, bukan sebagai sumber otorisasi server.
3. `getActiveUserIds()` tidak akan membaca `temubalik_active_user_ids` mentah sebagai sumber kebenaran identitas.
4. Setiap fase harus lulus pengujian yang ditentukan sebelum melanjutkan ke fase berikutnya.
5. Tidak ada CRUD yang diizinkan berjalan selama `identityReady === false`.
6. `temubalik_active_user_ids` dan `temubalik_identity_map` tidak akan digunakan sebagai mekanisme otorisasi keamanan.
7. Tidak ada perubahan database, migration, atau RLS dalam Fase 3.
8. Resolver dijalankan pada setiap event `ALLOWED_EVENTS` dengan UUID tanpa deduplikasi `(event, capturedUUID)`; pembatalan hanya melalui generation guard.
9. Sesi Supabase dengan email belum terverifikasi tidak pernah menghasilkan identitas aktif (`activeUserIds = []`).
10. `setActiveIdentity()` selalu menetapkan `identityReady = false`; `identityReady = true` hanya ditetapkan setelah identitas tertulis.
11. `syncIdentityAfterSupabaseLogin()` diekspor dari `lib/supabase/auth.ts` tanpa membuat fungsi penulis mapping kedua.
12. Logout imperatif menaikkan `currentGeneration` dan mengosongkan `activeSupabaseUUIDRef` sebelum `await`.
13. `currentGeneration` berada di scope modul, bukan `useRef` per-instance.

Setelah persetujuan diberikan, implementasi dapat dimulai dari Fase 1.
