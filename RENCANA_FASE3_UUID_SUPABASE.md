# RENCANA TEKNIS IMPLEMENTASI — TEMUBALIK Fase 3: UUID Supabase

**Status:** Hanya perencanaan (READ-ONLY). Belum ada file yang diubah.  
**Sumber:** Hasil audit read-only dalam `AUDIT_FASE3_UUID_SUPABASE.md`.  
**Tanggal:** Wed Dec 09 2026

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
| `apps/web/components/AuthProvider.tsx` | Hanya membaca `temubalik_session` (legacy) via `getSession()`. Tidak pernah memanggil `getSupabaseUser()` / `getSupabaseSession()`. `isLoading` diset `false` setelah baca localStorage legacy (sinkron). |
| `apps/web/app/masuk/page.tsx` | Memanggil `login()` legacy dari `useAuth()`. Tidak ada opsi login Supabase. |
| `apps/web/app/daftar/page.tsx` | Memanggil `register()` legacy dari `useAuth()`. Tidak ada opsi daftar Supabase. |
| `apps/web/lib/supabase/auth.ts` | `loginSupabase()`, `registerSupabase()`, `getSupabaseUser()`, `getSupabaseSession()` sudah ada dan lengkap. `syncIdentityAfterSupabaseLogin()` sudah ada. Tidak dipanggil oleh halaman mana pun. |
| `apps/web/lib/supabase/client.ts` | `createClient()` menggunakan `createBrowserClient` dari `@supabase/ssr`. Siap pakai. |
| `apps/web/lib/supabase/server.ts` | `createClient()` untuk server menggunakan `cookies()` dari `next/headers`. Siap pakai. |
| `apps/web/proxy.ts` | Middleware Next.js untuk sinkronisasi cookie Supabase. Tidak melakukan redirect/proteksi halaman. |

### 2.2 `getActiveUserIds()` dan pemanggilnya

`getActiveUserIds()` di `apps/web/lib/data.ts` (baris 326–345):
- Fungsi sinkron yang membaca `temubalik_active_user_ids` dari localStorage.
- Key ini **tidak pernah ditulis** di mana pun di codebase (0 penulisan).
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
| `temubalik_active_user_ids` tidak pernah ditulis | UUID Supabase tidak pernah masuk ke daftar identitas aktif. |
| `getActiveUserIds()` sinkron vs sesi Supabase asynchronous | Kesenjangan waktu di mana CRUD dapat berjalan dengan identitas yang belum siap. |
| Tidak ada `onAuthStateChange` listener | Tidak ada penanganan `INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT` di aplikasi. |
| Dual session tidak terkelola | Pengguna dapat memiliki sesi legacy dan Supabase bersamaan tanpa prioritas. |
| Tid ada test untuk `data.ts` | Regresi sulit terdeteksi otomatis. |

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
| `setActiveIdentity(uuid: string \| null, legacyId: string \| null): void` | Dipanggil oleh `AuthProvider` setelah sesi Supabase tervalidasi dan identity mapping diperiksa. `activeUserIds` dihitung secara internal oleh store: `[uuid]`, `[uuid, legacyId]`, atau `[legacyId]`. |
| `setIdentityReady(ready: boolean): void` | Dipanggil oleh `AuthProvider` untuk menandai apakah resolusi identitas selesai. Hanya dimiliki oleh `identityStore`, tidak ada duplikasi state di `AuthProvider`. |
| `getActiveIdentity(): { uuid: string \| null; legacyId: string \| null; activeUserIds: string[]; identityReady: boolean }` | Dipanggil oleh `getActiveUserIds()` di `data.ts` untuk membaca identitas secara sinkron. |
| `clearActiveIdentity(): void` | Dipanggil saat logout atau pergantian akun. Mengosongkan semua identitas. |
| `isIdentityReady(): boolean` | Mengembalikan `true` hanya jika `identityReady === true`. |

**Kontrak SSR-safe identityStore:**
- `identityStore.ts` adalah modul client-side yang mengekspos objek state tunggal. Modul ini **bukan** sumber otorisasi server dan tidak menyimpan identitas di level server yang dapat tercampur antar-request.
- Store **tidak membaca** `localStorage` sebagai sumber identitas. Key `temubalik_active_user_ids` hanya digunakan sebagai cadangan penyimpanan setelah identitas disusun dari sesi yang tervalidasi.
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
- Callback `onAuthStateChange` hanya melakukan pekerjaan sinkron: menyetel flag `sessionReady`, memanggil `clearActiveIdentity()`, dan menjadwalkan resolver melalui mekanisme non-blocking di luar konteks callback langsung (misalnya `queueMicrotask()` atau `Promise.resolve().then(...)`).
- Tidak ada panggilan asynchronous (tidak ada `await`) di dalam callback listener.
- `syncIdentityAfterSupabaseLogin()` dipanggil oleh resolver yang dijadwalkan, bukan langsung dari callback.

**Deduplikasi event dan sesi:**
- Deduplikasi berdasarkan kombinasi `(event, capturedUUID)`, bukan berdasarkan `event.id` yang mungkin tidak tersedia pada objek sesi Supabase.
- `AuthProvider` melacak `lastResolvedEvent` dan `lastResolvedUUID`. Resolver hanya dijalankan jika kombinasi baru.
- Deduplikasi tidak menghalangi pemulihan sesi atau login ulang karena setiap event dengan UUID yang berbeda dianggap baru.

**Mekanisme pembatalan (generation guard):**
- `currentGeneration` dinaikkan pada setiap event autentikasi baru (`INITIAL_SESSION`, `SIGNED_IN`, `USER_UPDATED`, `SIGNED_OUT`) sebelum resolver dijadwalkan.
- Sebelum resolver dijadwalkan (di dalam callback), `currentGeneration++` dikerjakan terlebih dahulu, lalu `generationAtStart = currentGeneration` ditangkap. Ini memastikan `capturedGeneration` selalu mencerminkan nilai generasi terbaru pada saat event ditangani.
- **Generation Guard #1:** Sebelum operasi asynchronous (`syncIdentityAfterSupabaseLogin()`), resolver memeriksa `generationAtStart !== currentGeneration`. Jika berbeda, resolver dibuang segera tanpa memulai operasi async.
- **Generation Guard #2:** Setelah semua operasi asynchronous selesai, resolver membandingkan `generationAtStart` dengan `currentGeneration` saat ini. Jika berbeda, hasil dibuang dan pembaruan identity store tidak dilanjutkan.
- Perbandingan Generation Guard #2 dilakukan **setelah** operasi asynchronous, sehingga generation yang berubah selama pemrosesan asynchronous akan terdeteksi.

### 5.3 Pseudocode Identity Resolver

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
    clearActiveIdentity()
    currentGeneration++
    lastResolvedEvent = null
    lastResolvedUUID = null
    sessionReady = false
    identityStore.setIdentityReady(false)
    activeUserIds = []
    return
  }

  // Pemulihan legacy-only: INITIAL_SESSION tanpa sesi Supabase
  if (event === 'INITIAL_SESSION' && !capturedUUID) {
    // Deduplikasi berdasarkan kombinasi (event, capturedUUID)
    if (lastResolvedEvent === event && lastResolvedUUID === capturedUUID) return
    lastResolvedEvent = event
    lastResolvedUUID = capturedUUID

    currentGeneration++

    clearActiveIdentity()
    sessionReady = true
    identityStore.setIdentityReady(false)
    activeUserIds = []

    // Cek sesi legacy via getSession() — sinkron, SSR-safe, tanpa await
    // getSession() mengembalikan User | null langsung (tidak objek sesi dengan properti .user)
    const legacyUser = getSession()
    if (legacyUser && legacyUser.id) {
      // Legacy valid — identitas aktif [legacyId], identityReady = true
      identityStore.setActiveIdentity(null, legacyUser.id)
      identityStore.setIdentityReady(true)
    } else {
      // Legacy tidak valid atau tidak tersedia — identitas kosong, identityReady = true
      identityStore.setIdentityReady(true)
    }
    return
  }

  // Deduplikasi untuk INITIAL_SESSION (dengan UUID), SIGNED_IN, dan USER_UPDATED.
  // USER_UPDATED tidak di-deduplikasi agar perubahan metadata (email, email_confirmed_at)
  // tidak terabaikan ketika UUID sama.
  if (event !== 'USER_UPDATED' &&
      lastResolvedEvent === event &&
      lastResolvedUUID === capturedUUID) {
    return
  }
  lastResolvedEvent = event
  lastResolvedUUID = capturedUUID

  // Setiap event baru: increment generation dulu, baru capture generation
  currentGeneration++
  const capturedGeneration = currentGeneration

  clearActiveIdentity()
  sessionReady = true
  identityStore.setIdentityReady(false)
  activeUserIds = []

  // Jadwalkan resolver di luar callback (non-blocking, via microtask)
  queueMicrotask(() => resolveIdentity(capturedGeneration, capturedUUID, capturedEmail, capturedEmailConfirmedAt, capturedCreatedAt))
}

async function resolveIdentity(generationAtStart, uuid, email, emailConfirmedAt, createdAt) {
  // Langkah 0: Generation Guard #1 — sebelum operasi async.
  // Jika generation sudah berubah, buang resolver segera tanpa memulai operasi async.
  if (generationAtStart !== currentGeneration) return

  // Langkah 1: Panggil syncIdentityAfterSupabaseLogin untuk memastikan entri mapping dibuat.
  // Fungsi ini mengembalikan Promise<void> dan tidak mengembalikan mapping data.
  // Data email/email_confirmed_at ditangkap dari objek supabaseUser pada saat callback diterima.
  try {
    if (uuid && emailConfirmedAt) {
      await syncIdentityAfterSupabaseLogin({
        id: uuid,
        email: email,
        email_confirmed_at: emailConfirmedAt,
        created_at: createdAt,
      })
    }
  } catch (error) {
    // Kegagalan mapping tidak dibatalkan sebagai keberhasilan mapping.
    // Resolver tetap dapat menentukan identitas aktif dari mapping yang sudah tersedia di localStorage.
    console.warn('[resolveIdentity] syncIdentityAfterSupabaseLogin gagal:', error)
  }

  // Langkah 2: Generation Guard #2 — setelah operasi async selesai.
  // Mencegah resolver lama melanjutkan pembaruan identity store ketika generation sudah berubah.
  if (generationAtStart !== currentGeneration) return

  // Langkah 3: Baca identity map secara sinkron setelah sync selesai
  const identityMap = getStoredIdentityMap()
  const entry = uuid ? identityMap.find((e) => e.uuid === uuid) : null

  let legacyId = null
  if (entry && entry.legacyId) {
    legacyId = entry.legacyId
  }

  // Langkah 4: Simpan hasil ke identity store.
  // setActiveIdentity menghitung activeUserIds secara internal: [uuid], [uuid, legacyId], atau [legacyId].
  // setIdentityReady dipanggil terpisah; identityReady hanya dimiliki oleh identityStore.
  identityStore.setActiveIdentity(uuid, legacyId)
  identityStore.setIdentityReady(true)
}
```

**Catatan penting tentang pseudocode:**
- `currentGeneration` dinaikkan **sebelum** `capturedGeneration = currentGeneration` ditangkap di dalam callback. Ini memastikan `generationAtStart` selalu mencerminkan generasi terbaru pada saat event ditangani.
- Generation Guard #1 berjalan **sebelum** `await syncIdentityAfterSupabaseLogin()`, mencegah resolver yang sudah kedaluwarsa memulai operasi async.
- Generation Guard #2 berjalan **setelah** `await syncIdentityAfterSupabaseLogin()`, mencegah resolver lama melanjutkan pembaruan identity store ketika generation sudah berubah.
- `syncIdentityAfterSupabaseLogin()` adalah fungsi **lokal (tidak diekspor)** di `lib/supabase/auth.ts` yang menerima objek `{id, email, email_confirmed_at, created_at}` dan mengembalikan `Promise<void>`. Ia **tidak mengembalikan mapping data**, hanya menulis ke `temubalik_identity_map`. Resolver secara terpisah membaca `getStoredIdentityMap()` untuk menentukan legacyId.
- **Batas sampingan `syncIdentityAfterSupabaseLogin()`:** Fungsi ini tidak menerima parameter generation dan tidak memeriksa generation selama eksekusi. Jika generation berubah selama `await` berjalan, fungsi tetap dapat menyelesaikan penulisan mapping ke `temubalik_identity_map`. Generation Guard #2 hanya mencegah resolver melanjutkan pembaruan state identitas aktif (`setActiveIdentity` / `setIdentityReady`). Mapping yang ditulis bukan sumber kebenaran identitas aktif dan bukan mekanisme otorisasi keamanan.
- Kegagalan `syncIdentityAfterSupabaseLogin()` (termasuk exception) ditangkap oleh `try-catch`. Kegagalan mapping tidak dianggap sebagai keberhasilan mapping, tetapi resolver tetap dapat menentukan identitas aktif dari mapping yang sudah tersedia di localStorage melalui `getStoredIdentityMap()`.
- `email`, `emailConfirmedAt`, `createdAt` adalah data yang ditangkap dari objek `supabaseUser` saat callback diterima, disimpan dalam parameter fungsi `resolveIdentity` sebelum resolver dijadwalkan.
- `previousUUID` **tidak digunakan**. UUID Guard telah dihapus karena Generation Guard sudah mencakup semua kasus pergantian akun.
- `activeUserIds` dihitung secara internal oleh `identityStore.setActiveIdentity(uuid, legacyId)`, bukan sebagai variabel lokal terpisah di `resolveIdentity`.
- `identityReady` hanya dimiliki oleh `identityStore`. Tidak ada state `identityReady` duplikat di `AuthProvider`. `AuthProvider` hanya memiliki `sessionReady`.

### 5.4 State machine identitas aktif

| State | Kondisi | `sessionReady` | `identityReady` | `activeUserIds` |
|-------|---------|----------------|-----------------|-----------------|
| A (Initial) | Belum ada sesi, masih loading | `false` | `false` | `[]` |
| B (Sesi Supabase dipulihkan) | `INITIAL_SESSION` atau `SIGNED_IN`, UUID tersedia, mapping **belum** diperiksa | `true` | `false` | `[]` |
| C (Mapping diverifikasi) | Identity mapping diperiksa. Jika valid → `[uuid, legacyId]`. Jika tidak ada/tidak valid → `[uuid]`. Jika tidak ada sesi Supabase tapi legacy valid → `[legacyId]` | `true` | `true` | Sesudah validasi |
| D (Sesi berakhir) | `SIGNED_OUT` atau logout | `false` | `false` | `[]` |

**Catatan penting:** Pada state B (`sessionReady = true` tapi `identityReady = false`), `activeUserIds` tetap `[]` meski UUID sudah tersedia. CRUD tetap ditolak hingga `identityReady = true`. Ini mencegah penggunaan UUID sebagai identitas utama sebelum identity mapping divalidasi.

`identityReady` hanya dimiliki oleh `identityStore` dan **tidak** merupakan status login. `identityReady = true` berarti resolusi identitas selesai dan identitas aktif siap digunakan untuk CRUD. `sessionReady = true` hanya berarti sesi Supabase sudah dipulihkan, belum berarti identitas siap untuk CRUD.

**Alur pemulihan legacy-only:**
Jika `INITIAL_SESSION` tidak memiliki sesi Supabase:
1. AuthProvider memeriksa sesi legacy (`temubalik_session` via `getSession()`).
2. Validasi sesi legacy dilakukan (apakah ada user dengan ID non-kosong).
3. Jika valid, identitas aktif menjadi `[legacyId]` dan `identityReady = true`.
4. Jika tidak valid atau tidak tersedia, identitas tetap `[]` dan `identityReady = true` setelah pemeriksaan selesai.
5. Jika sesi Supabase tersedia, legacy ID tidak digabungkan tanpa mapping yang valid.

---

## 6. Penanganan onAuthStateChange dan Race Condition

### 6.1 Siklus hidup listener

- Listener terdaftar di `useEffect` dengan dependency array kosong (`[]`), sehingga terdaftar sekali saat mount.
- Cleanup function dari `useEffect` yang sama memanggil fungsi unsubscribe dari Supabase (`onAuthStateChange` callback return), sehingga listener dibersihkan saat komponen unmount.
- Tidak ada state update pada komponen yang sudah unmount karena cleanup mencegahnya.

### 6.2 Keamanan asynchronous di callback auth

- Callback `onAuthStateChange` hanya melakukan operasi sinkron: `setUser(...)`, `clearActiveIdentity()`, `setSessionReady(...)`, `identityStore.setIdentityReady(false)`, dan penjadwalan resolver via `queueMicrotask()` atau `Promise.resolve().then(...)` di luar konteks callback langsung.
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
| `SIGNED_OUT` | Logout atau kedaluwarsa | `sessionReady = false`, `identityReady = false`, `activeUserIds = []`, `lastResolvedEvent = null`, `lastResolvedUUID = null` |
| Pemulihan legacy-only | Tidak ada sesi Supabase, tapi sesi legacy valid | `sessionReady = true`, `identityReady = true`, `activeUserIds = [legacyId]` |

**Risiko teridentifikasi:** Jika `getActiveUserIds()` dipanggil antara `SIGNED_IN`/`INITIAL_SESSION` dan selesainya resolver, `identityReady` masih `false`, sehingga `activeUserIds = []` dan CRUD ditolak. Ini **aman** — tidak ada data yang tersimpan dengan identitas yang belum tervalidasi.

**Risiko lebih besar dihindari:** `getActiveUserIds()` **tidak membaca** `temubalik_active_user_ids` mentah. Semua identitas berasal dari store yang dikontrol oleh `AuthProvider`.

**Sesi legacy yang tidak cocok:** Jika sesi legacy tersimpan di `temubalik_session` tetapi legacy ID-nya tidak terhubung melalui identity mapping dengan UUID Supabase yang aktif, legacy ID tersebut tidak boleh ditambahkan ke identitas aktif. Sesi legacy yang tidak cocok diabaikan untuk keperluan identitas aktif Supabase.

**Sampingan `syncIdentityAfterSupabaseLogin()`:** Fungsi ini tidak menerima parameter generation dan tidak memeriksa generation selama eksekusi. Jika generation berubah selama `await` berjalan, fungsi tetap dapat menyelesaikan penulisan mapping ke `temubalik_identity_map`. Generation Guard #2 hanya mencegah resolver melanjutkan pembaruan state identitas aktif. Mapping yang ditulis bukan sumber kebenaran identitas aktif dan bukan mekanisme otorisasi keamanan.

---

## 7. Diagram Alur Proses

```
Mount AuthProvider
    │
    ▼
identityStore: identityReady=false, activeUserIds=[], uuid=null, legacyId=null
AuthProvider: user=null, sessionReady=false, generation=0, lastResolvedEvent=null, lastResolvedUUID=null
    │
    ▼
useEffect → onAuthStateChange listener terdaftar
    │
    ├─ INITIAL_SESSION (session Supabase ada) ─────────────────────┐
    │   → Deduplikasi: jika (event, capturedUUID) sama dengan (lastResolvedEvent, lastResolvedUUID), abaikan │
    │   → lastResolvedEvent = event, lastResolvedUUID = capturedUUID │
    │   → generation++                                               │
    │   → capturedGeneration = currentGeneration                     │
    │   → clearActiveIdentity() (bersihkan sisa identitas lama)   │
    │   → sessionReady = true                                      │
    │   → identityStore.setIdentityReady(FALSE)                    │
    │   → activeUserIds = [] (CRUD ditolak)                        │
    │   → Jadwalkan resolver: queueMicrotask(() => resolveIdentity(capturedGeneration, capturedUUID, capturedEmail, capturedEmailConfirmedAt, capturedCreatedAt)) │
    │                                                              │
    ├─ INITIAL_SESSION (tidak ada sesi Supabase, cek legacy) ─────┐
    │   → Deduplikasi: jika (event, capturedUUID) sama, abaikan   │
    │   → lastResolvedEvent = event, lastResolvedUUID = capturedUUID │
    │   → generation++                                               │
    │   → capturedGeneration = currentGeneration                     │
    │   → clearActiveIdentity()                                      │
    │   → sessionReady = true                                        │
    │   → identityStore.setIdentityReady(FALSE)                      │
    │   → activeUserIds = []                                         │
    │   → Cek sesi legacy via getSession()                           │
    │   → Jika legacy valid → identityStore.setActiveIdentity(null, legacyId), identityStore.setIdentityReady(TRUE) │
    │   → Jika legacy tidak valid → identityStore.setIdentityReady(TRUE) │
    │                                                              │
    ├─ Resolver dijalankan (di luar callback via queueMicrotask) ─┤
    │   → Generation Guard #1: jika generationAtStart !== currentGeneration → buang hasil (sebelum async) │
    │   → syncIdentityAfterSupabaseLogin() (jika perlu, dalam try-catch)            │
    │   → Generation Guard #2: jika generationAtStart !== currentGeneration → buang hasil (setelah async) │
    │   → Baca identityMap, validasi legacyId                      │
    │   → identityStore.setActiveIdentity(uuid, legacyId)          │
    │   → identityStore.setIdentityReady(TRUE)                     │
    │   → CRUD sekarang diizinkan                                  │
    │                                                              │
    ├─ SIGNED_IN (login baru via loginSupabase) ───────────────────┤
    │   → Deduplikasi: jika (event, capturedUUID) sama, abaikan   │
    │   → lastResolvedEvent = event, lastResolvedUUID = capturedUUID │
    │   → generation++                                               │
    │   → capturedGeneration = currentGeneration                     │
    │   → clearActiveIdentity() (bersihkan identitas pengguna lama)│
    │   → sessionReady = true                                      │
    │   → identityStore.setIdentityReady(FALSE)                    │
    │   → activeUserIds = [] (CRUD ditolak)                        │
    │   → Jadwalkan resolver di luar callback listener             │
    │                                                              │
    ├─ USER_UPDATED (pergantian akun tanpa SIGNED_OUT) ────────────┤
    │   → Jika capturedUUID !== activeUserIds[0]:                  │
    │     → generation++                                           │
    │     → capturedGeneration = currentGeneration                 │
    │     → clearActiveIdentity()                                  │
    │     → sessionReady = true                                    │
    │     → identityStore.setIdentityReady(FALSE)                  │
    │     → activeUserIds = []                                     │
    │     → Jadwalkan resolver di luar callback listener           │
    │                                                              │
    ├─ SIGNED_OUT (logout atau kedaluwarsa) ───────────────────────┤
    │   → clearActiveIdentity()                                    │
    │   → generation++                                             │
    │   → lastResolvedEvent = null                                 │
    │   → lastResolvedUUID = null                                  │
    │   → sessionReady = false                                     │
    │   → identityStore.setIdentityReady(false)                    │
    │   → activeUserIds = []                                       │
    │   → setUser(null)                                            │
    │   → hapus temubalik_active_user_ids                          │
    │                                                              │
    └─ TOKEN_REFRESHED ───────────────────────────────────────────┘
        → tidak ada perubahan identitas (UUID tidak berubah)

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
- `apps/web/components/AuthProvider.tsx` — tambah `onAuthStateChange` listener, `sessionReady`, `generation`, `lastResolvedEvent`, `lastResolvedUUID` state, identity resolver, pemanggilan `identityStore.setActiveIdentity()` / `identityStore.clearActiveIdentity()` / `identityStore.setIdentityReady()`, `loginSupabase`, `registerSupabase`, `logoutSupabase`.
- `apps/web/lib/data.ts` — ubah `getActiveUserIds()` untuk membaca dari `identityStore.getActiveIdentity()` (bukan localStorage mentah, bukan React state langsung).

**Kondisi selesai:**
- Store dimulai dengan `identityReady = false`, `activeUserIds = []`, `uuid = null`, `legacyId = null`.
- `getActiveUserIds()` mengembalikan `[]` selama `identityReady === false` (CRUD ditolak).
- `INITIAL_SESSION` memicu resolver; `SIGNED_IN` memicu resolver; `SIGNED_OUT` membersihkan identitas.
- Generation ID dinaikkan saat setiap event autentikasi baru sebelum resolver dijadwalkan; resolver yang outdated dibuang oleh Generation Guard #1 dan #2.
- Saat SSR: `identityReady = false`, `activeUserIds = []`.
- Pemulihan legacy-only: jika tidak ada sesi Supabase tetapi sesi legacy valid, `activeUserIds = [legacyId]` dan `identityReady = true`.
- `identityReady` hanya dimiliki oleh `identityStore`; tidak ada state `identityReady` di `AuthProvider`.

**Pengujian yang harus lulus sebelum Fase 2:**
- Mount halaman tanpa login → `identityStore.isIdentityReady()` = `false`, `getActiveUserIds()` = `[]`.
- Reload halaman setelah login Supabase → `identityReady` = `true`, UUID tetap di `activeUserIds[0]`.
- Pergantian akun (login pengguna berbeda) → generation dinaikkan, identitas lama dibuang, identitas baru diterapkan.
- Logout → `identityStore.clearActiveIdentity()` dipanggil, `generation` dinaikkan, `getActiveUserIds()` = `[]`.
- Tidak login → `getActiveUserIds()` = `[]`.
- Tidak ada crash saat `getActiveUserIds()` dipanggil sebelum `identityReady` (harus mengembalikan `[]`).
- Sesi legacy-only tanpa Supabase → `activeUserIds = [legacyId]`, `identityReady = true`.
- Sesi legacy yang tidak cocok dengan UUID Supabase aktif → legacy ID diabaikan.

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
| Resolver dijalankan dua kali untuk event yang sama | Identitas ditimpa hasil yang duplikat | Sedang | Kombinasi `(lastResolvedEvent, lastResolvedUUID)` dicek sebelum menjalankan resolver; kombinasi yang sama diabaikan. |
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

Setelah persetujuan diberikan, implementasi dapat dimulai dari Fase 1.
