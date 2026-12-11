# AUDIT READ-ONLY — Fase 3A: Generation Guard & Pseudocode Handler Async (REVISI 3)

**Tanggal:** Thu Dec 10 2026  
**Status:** Hasil audit READ-ONLY. Tidak ada source code diubah. Tidak ada dokumen perencanaan diubah.  
**Sumber aktual:** `apps/web/components/AuthProvider.tsx`, `apps/web/lib/auth.ts`, `apps/web/lib/supabase/auth.ts`, `apps/web/lib/data.ts`, `RENCANA_FASE3_UUID_SUPABASE.md`.  
**Catatan:** `identityStore.ts` BELUM ada di codebase. Kontrak identityStore dirujuk dari `RENCANA_FASE3_UUID_SUPABASE.md` bagian 4.

---

## 1. KONTRAK FUNGSI DARI SOURCE CODE AKUTAL

| Fungsi | Sinkron/Async | Mengembalikan | Catatan |
|--------|---------------|---------------|---------|
| `login(email, password)` | Async | `{ success, user?, error }` | `lib/auth.ts:111`. Tulis `temubalik_session` internal. |
| `register(nama, email, password, nomorTelepon?)` | Async | `{ success, user?, error }` | `lib/auth.ts:62`. |
| `logout()` | Sync | `void` | `lib/auth.ts:156`. Hanya hapus `temubalik_session`. |
| `logoutSupabase()` | Async | `Promise<{ success, error? }>` | `lib/supabase/auth.ts:315`. |
| `getSession()` | Sync | `User \| null` | `lib/auth.ts:50`. Mengembalikan `User` langsung (bukan objek dengan `.user`). |
| `getSupabaseUser()` | Async | `Promise<User \| null>` | `lib/supabase/auth.ts:334`. |
| `getSupabaseSession()` | Async | `Promise<SupabaseSession \| null>` | `lib/supabase/auth.ts:350`. |
| `findIdentityByLegacyId(legacyId)` | Sync | `IdentityMapEntry \| null` | `lib/data.ts:263`. |
| `findIdentityByUuid(uuid)` | Sync | `IdentityMapEntry \| null` | `lib/data.ts:252`. |
| `identityStore.setActiveIdentity(uuid, legacyId)` | Sync | `void` | Kontrak rencana bagian 4. Menghitung `activeUserIds` internal. |
| `identityStore.clearActiveIdentity()` | Sync | `void` | Kontrak rencana bagian 4. |
| `identityStore.setIdentityReady(ready)` | Sync | `void` | Kontrak rencana bagian 4. |

---

## 2. STATE YANG DIKELOLA Oleh AuthProvider

```
React state (AuthProvider):
  user: User | null = null
  isLoading: boolean = true
  sessionReady: boolean = false       // true hanya jika sesi Supabase aktif
  currentGeneration: number = 0       // disimpan dalam useRef
  lastResolvedEvent: string | null = null
  lastResolvedUUID: string | null = null

Ref tambahan (tidak React state):
  activeSupabaseUUIDRef: useRef<string | null>(null)  // UUID Supabase yang aktif saat ini, diset saat SIGNED_IN/INITIAL_SESSION dengan UUID, dibersihkan saat SIGNED_OUT
  legacyGeneration: number = 0  // Generation terpisah untuk operasi autentikasi legacy (login/register/logout legacy), BUKAN generation resolver Supabase

identityStore (modul terpisah, bukan React state):
  uuid: string | null = null
  legacyId: string | null = null
  activeUserIds: string[] = []
  identityReady: boolean = false
```

### Kepemilikan state (final)

| State | Pemilik | Diubah oleh |
|-------|---------|-------------|
| `user` (React) | AuthProvider | `handleLogin`, `handleRegister`, `handleLogoutLegacy`, `handleLogoutSupabase`, `handleLogoutFull`, `onAuthStateChange` |
| `sessionReady` | AuthProvider | `onAuthStateChange` (INITIAL_SESSION dengan UUID / SIGNED_IN → true; SIGNED_OUT → false; INITIAL_SESSION tanpa UUID → false + cek legacy) |
| `currentGeneration` | AuthProvider (useRef) | Setiap event autentikasi baru sebelum resolver/handler dijadwalkan |
| `activeSupabaseUUIDRef` | AuthProvider (useRef) | Di-set saat SIGNED_IN/INITIAL_SESSION dengan UUID; dibersihkan saat SIGNED_OUT |
| `identityStore.uuid`, `.legacyId`, `.activeUserIds`, `.identityReady` | identityStore | `setActiveIdentity`, `clearActiveIdentity`, `setIdentityReady` |
| `lastResolvedEvent`, `lastResolvedUUID` | AuthProvider | `onAuthStateChange` (deduplikasi) |

### Kepemilikan `user` React state (eksplisit)

| Kondisi | Nilai `user` | Keterangan |
|---------|--------------|------------|
| Sesi Supabase aktif (setelah resolver selesai) | `setUser({ id: uuid, nama, email, ... })` | **Wajib diisi**, tidak opsional. |
| Sesi Supabase aktif (resolver belum selesai) | `null` | Belum ada user data yang valid. |
| Login legacy berhasil, Supabase tidak aktif | `setUser(result.user)` | Legacy User. |
| Login legacy berhasil, Supabase aktif dengan mapping valid | `setUser({ id: uuid, ... })` | **Tetap Supabase user**, tidak diubah menjadi legacy user. Identitas gabungan `[uuid, legacyId]` dipertahankan. |
| Register legacy berhasil, Supabase tidak aktif | `setUser(result.user)` | Legacy User baru. |
| Register legacy berhasil, Supabase aktif dengan mapping valid | `setUser({ id: uuid, ... })` | **Tetap Supabase user**, tidak diubah menjadi legacy user. Identitas gabungan `[uuid, legacyId]` dipertahankan. |
| SIGNED_OUT | `setUser(null)` | Dikosongkan. |
| INITIAL_SESSION tanpa UUID, legacy valid | `setUser(legacyUser)` | Pulihkan legacy user. |
| INITIAL_SESSION tanpa UUID, legacy tidak valid | `setUser(null)` | Dikosongkan. |
| Tidak ada sesi apa pun | `user = null` | Default. |

**Aturan konsistensi:** `user` React state dan identityStore tidak boleh menunjuk ke dua akun yang berbeda sekaligus. Jika `user.id` adalah legacyId B, maka `identityStore.uuid`/`legacyId` harus sesuai B atau kosong — tidak boleh A.

---

## 3. KEBIJAKAN DUAL-SESSION FINAL

| Kondisi | Keputusan |
|---------|-----------|
| Hanya legacy session aktif | `user` = legacy user, `identityStore` = `[legacyId]`, `identityReady = true`, `sessionReady = false`, `activeSupabaseUUIDRef = null`. |
| Hanya Supabase session aktif | `user` = Supabase user (UUID), `identityStore` = `[uuid]` atau `[uuid, legacyId]`, `identityReady = true`, `sessionReady = true`, `activeSupabaseUUIDRef = uuid`. |
| Kedua session aktif dengan mapping valid | `user` = Supabase user (UUID prioritas), `identityStore` = `[uuid, legacyId]`, `identityReady = true`, `sessionReady = true`, `activeSupabaseUUIDRef = uuid`. |
| Kedua session aktif tanpa mapping (akun berbeda) | **Dilarang penggabungan.** Operasi baru ditolak jika akan menimpa akun lain. `user` dan identityStore selaras ke akun yang sudah aktif. |

**Pemeriksaan konflik akun:** Gunakan `activeSupabaseUUIDRef` (UUID Supabase yang sebenarnya aktif dari event autentikasi), bukan `identityStore.uuid` (yang mungkin null selama resolver berjalan). Jika `activeSupabaseUUIDRef` null dan `sessionReady` false, tidak ada konflik Supabase.

---

## 4. KEBIJAKAN KONFLIK AKUN

> **Transisi sesi eksplisit dan aman.** Saat operasi legacy (login/register) berjalan dan ternyata sesi Supabase aktif milik akun berbeda (tidak ada mapping valid), operasi legacy dibatalkan. `user` React state dan identityStore tidak diubah. Tidak ada penggabungan akun tanpa mapping yang tervalidasi. Pengguna harus logout Supabase terlebih dahulu sebelum login legacy ke akun lain.

Pemeriksaan dilakukan setelah `await` selesai (Generation Guard #2), menggunakan `activeSupabaseUUIDRef` dan `findIdentityByLegacyId()`.

**Validasi pasangan mapping:** `findIdentityByLegacyId(legacyId)` mengembalikan entri `{uuid, legacyId, email, createdAt}`. Jika entri ditemukan dan `entri.uuid === activeSupabaseUUIDRef.current`, maka mapping valid dan akun sama. Jika entri tidak ditemukan atau `entri.uuid !== activeSupabaseUUIDRef.current`, akun berbeda — ditolak. Tidak ada perbandingan langsung antara UUID dan legacyId.

---

## 5. KEBIJAKAN LOGOUT (TIGA OPERASI TERPISAH)

| Jenis | Aksi | Contract aktual |
|-------|------|-----------------|
| **Legacy logout** (`handleLogoutLegacy`) | `logout()` (sync, hapus `temubalik_session`), `setUser(null)`, `identityStore.clearActiveIdentity()`, generation++, `sessionReady = false`, `identityReady = false`, `activeSupabaseUUIDRef = null`. **Tidak** memanggil `logoutSupabase()`. | `lib/auth.ts:156` — sync. |
| **Supabase logout** (`handleLogoutSupabase`) | `logoutSupabase()` (async). Setelah selesai dan generation masih sama: `setUser(null)`, generation++, `sessionReady = false`, `identityReady = false`, `activeSupabaseUUIDRef = null`. Jika `SIGNED_OUT` tiba selama operasi, handler SIGNED_OUT membersihkan identityStore dan `user`; Generation Guard mencegah duplikasi. **Tidak** memanggil `logout()`. | `lib/supabase/auth.ts:315` — async. |
| **Logout seluruh sesi** (`handleLogoutFull`) | `logout()` (sync) → `logoutSupabase()` (async). Tunggu Supabase selesai sebelum membersihkan identityStore. | Kombinasi keduanya. |

**Kebijakan legacy session setelah Supabase SIGNED_OUT (Policy A — Pulihkan legacy session):**
Ketika `SIGNED_OUT` diterima:
1. `currentGeneration++`, `sessionReady = false`, `activeSupabaseUUIDRef = null`.
2. `setUser(null)`, `identityStore.clearActiveIdentity()`, `identityStore.setIdentityReady(false)`.
3. `const legacyUser = getSession()` (sync).
4. Jika `legacyUser && legacyUser.id`: `setUser(legacyUser)`, `identityStore.setActiveIdentity(null, legacyUser.id)`, `identityStore.setIdentityReady(true)`.
5. Jika tidak ada legacy user: biarkan `user = null`, `identityStore` kosong, `identityReady = true` (tidak ada sesi apa pun).
6. **Tidak** memanggil `logout()` — `temubalik_session` tetap ada di storage tetapi tidak menjadi identitas aktif jika tidak valid.

**Aturan:** Supabase logout **tidak otomatis** menghapus `temubalik_session`. Setiap jenis logout bersandar sendiri. Jika event `SIGNED_OUT` terjadi selama operasi logout berlangsung, Generation Guard mencegah cleanup yang bertabrakan.

---

## 6. GENERATION GENERATOR DAN KEWENANGAN

### Generasi terpisah untuk Supabase dan legacy

Ada dua generation counter yang berdiri sendiri, sehingga operasi legacy yang ditolak **tidak** membatalkan resolver Supabase yang masih valid:

| Counter | Digunakan oleh | Dinaikkan oleh | Tujuan |
|---------|---------------|----------------|--------|
| `currentGeneration` (resolver/Supabase) | `resolveIdentity` Generation Guard #1 & #2; `handleLogoutSupabase`; `handleLogoutFull` | `onAuthStateChange` (INITIAL_SESSION/SIGNED_IN/USER_UPDATED/SIGNED_OUT); mulai `handleLogoutSupabase`/`handleLogoutFull` | Melindungi resolver identitas Supabase dan operasi logout Supabase dari operasionalitas lain. |
| `legacyGeneration` | `makeGuardedLegacyHandler` (handleLogin, handleRegister); `handleLogoutLegacy` | Mulai dan selesai `handleLogin`/`handleRegister`/`handleLogoutLegacy` | Melindungi operasi legacy dari pencalonan saling, **tidak** memengaruhi resolver Supabase. |

- `currentGeneration` dan `legacyGeneration` disimpan dalam `useRef(0)` agar nilai selalu aktual di callback asynchronous.
- **Siapa menaikkan `currentGeneration`:** Setiap event autentikasi baru Supabase (`onAuthStateChange` INITIAL_SESSION/SIGNED_IN/USER_UPDATED/SIGNED_OUT) dan setiap handler async Supabase logout (`handleLogoutSupabase`, `handleLogoutFull`) menaikkan `currentGeneration++` **sebelum** operasi asynchronous dimulai.
- **Kapan `currentGeneration` dinaikkan:** Sebelum `await`, saat operasi dimulai. `capturedGeneration = currentGeneration` ditangkap saat itu juga.
- **Cek `currentGeneration` setelah await:** Bandingkan `capturedGeneration !== currentGeneration`. Jika berbeda → buang hasil, jangan terapkan ke `user` maupun `identityStore`.
- **`legacyGeneration`:** Digunakan **hanya** oleh operasi autentikasi legacy. Operasi legacy yang **ditolak** (konflik akun) menaikkan `legacyGeneration` tetapi **tidak** menaikkan `currentGeneration`, sehingga resolver Supabase yang sedang berjalan tidak dibuang.
- `handleLogoutLegacy` adalah sinkron; `legacyGeneration` dinaikkan sebelum dan setelah cleanup.
- `TOKEN_REFRESHED` **tidak menaikkan generation** (baik `currentGeneration` maupun `legacyGeneration`) dan diabaikan sepenuhnya.
- Resolver `resolveIdentity` **tidak menaikkan generation** — hanya membandingkan `currentGeneration`.
- Legacy logout sinkron menaikkan `legacyGeneration` dua kali (sebelum dan setelah cleanup) karena tidak ada operasi async di antaranya.

---

## 7. HELPER GENERATION GUARD (untuk handler async legacy)

```
function makeGuardedLegacyHandler(asyncOperation, onSuccess, onStale, onError) {
  // asyncOperation: () => Promise<result>
  // onSuccess: (result) => { success: boolean, conflict?: boolean, stale?: boolean }
  //   — dijalankan hanya jika generation masih sama setelah await.
  //   — Harus mengembalikan objek hasil yang akan dikembalikan ke pemanggil.
  // onStale: () => { success: boolean, stale: boolean }
  //   — dijalankan jika generation berubah (operasi kedaluwarsa).
  // onError: (error) => { success: boolean, error: string }
  //   — dijalankan jika asyncOperation gagal dan generation masih sama.

  return async function guarded(...args) {
    // Langkah 1: Capture generation SAAT OPERASI DIMULAI (sebelum await).
    // legacyGeneration melindungi dari operasi legacy lain; currentGeneration
    // (snapshot) melindungi dari event Supabase yang lebih baru (misalnya SIGNED_IN
    // yang datang saat operasi legacy masih berjalan). Operasi legacy yang
    // DITOLAK (konflik) tidak menaikkan currentGeneration, sehingga resolver
    // Supabase yang sedang berjalan tidak dibuang.
    legacyGeneration++
    const legacyGenAtStart = legacyGeneration
    const currentGenAtStart = currentGeneration   // snapshot generasi Supabase

    let result
    try {
      result = await asyncOperation(...args)
    } catch (error) {
      // Langkah 2a: Error — cek keduanya sebelum melaporkan.
      if (legacyGenAtStart !== legacyGeneration || currentGenAtStart !== currentGeneration) {
        return onStale()   // Operasi sudah kedaluwarsa (legacy lain atau event Supabase baru).
      }
      return onError(error)  // Generasi masih sama — tangani error.
    }

    // Langkah 2b: Sukses — cek keduanya setelah await selesai.
    if (legacyGenAtStart !== legacyGeneration || currentGenAtStart !== currentGeneration) {
      return onStale()   // Hasil operasi lama; jangan menerapkan ke user maupun identityStore.
    }

    // Langkah 2c: Generasi masih sama — terapkan hasil dan kembalikan ke pemanggil.
    return onSuccess(result)
  }
}
```

**Penting:** `onSuccess`, `onStale`, dan `onError` harus mengembalikan objek hasil yang akan dikembalikan oleh `guarded()` ke pemanggil. Tidak ada hasil yang diam-diam diabaikan.

---

## 7A. KONTRAK FUNGSI UNTUK ALUR DUA TAHAP (login dan register)

### Masalah aktual
`login()` di `lib/auth.ts` menulis `temubalik_session` **sebelum** mengembalikan hasil (baris 142–151). `register()` menulis `temubalik_users` (membuat akun baru) **sebelum** mengembalikan hasil (baris 103–106). Efek samping penyimpanan terjadi **sebelum** AuthProvider menjalankan pemeriksaan konflik dan generation di `onSuccess`. Oleh karena itu, `onSuccess` atau `onStale` **tidak dapat mencegah** perubahan storage yang sudah terjadi.

### Solusi desain: alur dua tahap dengan commit tunggal
Karena source code READ-ONLY tidak dapat diubah, pseudocode ini mendefinisikan **kontrak fungsi internal baru** yang harus dibuat selama implementasi Fase 3A:

| Fungsi | Tugas | Menulis `temubalik_session` / `temubalik_users`? |
|--------|-------|--------------------------------------------------|
| `loginValidate(email, password)` | Validasi kredensial hanya (baca `temubalik_users`). Tidak mengubah sesi aktif. | **Tidak** |
| `registerValidate(nama, email, password, ...)` | Membuat akun legacy di `temubalik_users`. Tidak mengaktifkan sesi. | Menulis `temubalik_users` (akun dibuat), **tidak** menulis `temubalik_session` |
| `commitLegacySession(user)` | **Satu-satunya tempat** untuk: (a) menulis `temubalik_session` dan memastikan penulisan berhasil, (b) memperbarui React `user` state, (c) memperbarui `identityStore`. Hanya dipanggil setelah pemeriksaan konflik dan generation lulus. Tidak ada `await` antara pemeriksaan terakhir dan operasi commit sinkron. | **Ya** |

### Kontrak `commitLegacySession(user)`
```
function commitLegacySession(user) {
  // (a) Tulis temubalik_session terlebih dahulu.
  const writeOk = tryWriteSession(user)   // localStorage.setItem, tangkap error, kembalikan boolean
  if (!writeOk) {
    return { success: false, error: "Gagal menyimpan sesi.", storageWriteFailed: true }
  }
  // (b) Baru setelah penulisan berhasil, perbarui React state.
  // Jika activeSupabaseUUIDRef.current !== null (Supabase aktif), user TETAP mewakili
  // sesi Supabase aktif (tidak diubah menjadi legacy user).
  setUser(computeUserState(user))
  // (c) Baru setelah user state diperbarui, perbarui identityStore.
  identityStore.setActiveIdentity(computeUuid(user), computeLegacyId(user))
  identityStore.setIdentityReady(true)
  return { success: true }
}
```
- Jika `localStorage.setItem()` gagal: identitas baru **tidak diaktivasi**, `user` **tidak diubah**, state identitas sebelumnya **pertahankan**. Kembalikan hasil kegagalan yang jelas.
- Tidak ada try/catch yang menelan kegagalan storage lalu tetap melanjutkan aktivasi identitas.
- `computeUuid(user)` dan `computeLegacyId(user)` menentukan UUID dan legacyId untuk `activeUserIds` berdasarkan keberadaan sesi Supabase aktif.
- `computeUserState(user)` mengembalikan Supabase user jika `activeSupabaseUUIDRef.current !== null`, legacy user jika Supabase tidak aktif.

### Aturan identitas gabungan saat Supabase aktif
Jika `activeSupabaseUUIDRef.current !== null` (sesi Supabase aktif):
- `activeSupabaseUUIDRef.current` **tetap dipertahankan** (`uuid_A`).
- `identityStore` **tetap merepresentasikan** `[uuid_A, legacyId_A]` (identitas gabungan), **bukan** legacy-only `[legacyId_A]`.
- UUID Supabase **tidak dihilangkan** selama sesi Supabase masih aktif.
- `user` React state **tidak diubah** menjadi legacy user jika hal itu akan membuat representasi sesi aktif tidak konsisten. User tetap mewakili sesi Supabase aktif.
- Jika desain mengharuskan pergantian ke legacy-only, diperlukan mekanisme eksplisit untuk mengakhiri sesi Supabase terlebih dahulu (misalnya `handleLogoutSupabase`). Sesi Supabase **tidak diasumsikan otomatis berakhir** hanya karena operasi legacy berhasil.

### Alur dua tahap `handleLogin`
1. **Tahap validasi:** Panggil `loginValidate(email, password)` → `{ success, user, error }`. Tidak ada perubahan storage.
2. **Tahap pemeriksaan:** Setelah `await`, cek `legacyGenAtStart === legacyGeneration` dan `currentGenAtStart === currentGeneration`. Jika berbeda → `onStale`, tidak ada perubahan apa pun.
3. **Tahap konflik:** Jika `activeSupabaseUUIDRef.current !== null`, cek `findIdentityByLegacyId(result.user.id)`. Jika tidak cocok → `onSuccess` mengembalikan `{ success: false, conflict: true }`. **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama tetap utuh di storage.
4. **Tahap commit:** Hanya jika semua pemeriksaan lulus, panggil `commitLegacySession(result.user)` → tulis `temubalik_session` (harus berhasil), perbarui `user`, perbarui `identityStore`.

### Alur dua tahap `handleRegister`
1. **Tahap pembuatan akun:** Panggil `registerValidate(...)` → membuat akun di `temubalik_users`, mengembalikan `{ success, user, error }`. Akun **telah dibuat** meskipun sesi belum diaktifkan.
2. **Tahap pemeriksaan:** Setelah `await`, cek generation. Jika berbeda → `onStale`. Akun sudah ada di `temubalik_users` tetapi sesi **tidak diaktifkan**.
3. **Tahap Konflik:** Jika `activeSupabaseUUIDRef.current !== null`, cek mapping. Jika tidak cocok → `onSuccess` mengembalikan `{ success: false, conflict: true }`. Akun tetap ada di `temubalik_users`, tetapi **tidak** ditulis ke `temubalik_session` dan **tidak** memperbarui `identityStore`.
4. **Tahap aktivasi:** Hanya jika semua pemeriksaan lulus, panggil `commitLegacySession(result.user)` → tulis `temubalik_session` (harus berhasil), perbarui `user`, perbarui `identityStore`.

**Asumsi yang belum dapat dibuktikan:** Tidak ada fungsi `loginValidate`, `registerValidate`, atau `commitLegacySession` di source code saat ini. Kontrak di atas adalah spesifikasi desain yang harus diimplementasikan.

---

## 8. handleLogin() legacy (dengan Generation Guard + kebijakan konflik, alur dua tahap)

```
const handleLogin = useCallback(
  async (email, password) => {
    const guarded = makeGuardedLegacyHandler(
      async (email, password) => {
        // TAHAP 1: Validasi kredensial tanpa mengubah sesi aktif.
        // Dipanggil fungsi internal baru (belum ada di source code saat ini).
        return await loginValidate(email, password)
      },
      (result) => {  // onSuccess — legacyGeneration dan currentGeneration masih sama
        if (result.success && result.user) {
          // TAHAP 2: Pemeriksaan konflik identitas.
          const activeSupabaseUUID = activeSupabaseUUIDRef.current
          if (activeSupabaseUUID !== null) {
            const legacyEntry = findIdentityByLegacyId(result.user.id)
            const sameAccount = legacyEntry !== null && legacyEntry.uuid === activeSupabaseUUID
            if (!sameAccount) {
              // Akun berbeda atau tidak bisa dikonfirmasi sama — tolak aktivasi sesi.
              // Tidak ada penulisan temubalik_session. Sesi legacy lama tetap utuh di storage.
              // currentGeneration (resolver Supabase) TIDAK berubah.
              return { success: false, error: "Sesi Supabase aktif dengan akun berbeda.", conflict: true, sessionActivated: false }
            }
          }
          // TAHAP 3: Commit sesi legacy — hanya setelah semua pemeriksaan lulus.
          // commitLegacySession adalah satu-satunya tempat untuk menulis temubalik_session,
          // memperbarui user state, dan memperbarui identityStore.
          return commitLegacySession(result.user)
        }
        return { ...result, sessionActivated: result.success }
      },
      () => {  // onStale — generation berubah, jangan ubah state maupun storage
        return { success: false, error: "Hasil operasi sudah kedaluwarsa.", stale: true, sessionActivated: false }
      },
      (error) => {  // onError — generation masih sama, operasi gagal
        return { success: false, error: error.message || "Gagal masuk.", sessionActivated: false }
      }
    )

    return await guarded(email, password)
  },
  []
)
```

**Kontrak commitLegacySession dalam handleLogin:**
- `commitLegacySession(result.user)` menulis `temubalik_session` terlebih dahulu. Jika penulisan gagal → identitas tidak diaktivasi, `user` tidak diubah, state sebelumnya dipertahankan.
- Jika penulisan berhasil → `setUser(result.user)` kemudian `identityStore.setActiveIdentity(...)` dan `identityStore.setIdentityReady(true)`.
- Tidak ada `await` antara pemeriksaan generation terakhir dan commit sinkron.

**Hasil login legacy tanpa sesi Supabase (`activeSupabaseUUIDRef = null`):**
- Tahap 1: `loginValidate` berhasil, tidak menulis storage.
- Tahap 2: `activeSupabaseUUIDRef.current = null` → skip cek Konflik.
- Tahap 3: `commitLegacySession(result.user)` → tulis `temubalik_session` (harus berhasil), `setUser(result.user)`, `identityStore.setActiveIdentity(null, result.user.id)`, `identityStore.setIdentityReady(true)`.
- `uuid = null`, `legacyId = result.user.id`, `activeUserIds = [legacyId]`, `identityReady = true`, `sessionReady = false`.

**Hasil login legacy saat Supabase aktif dengan mapping valid (identitas gabungan):**
- `findIdentityByLegacyId(result.user.id)` mengembalikan entri dengan `uuid === activeSupabaseUUIDRef.current` → `sameAccount = true` → lanjut ke `commitLegacySession`.
- `activeSupabaseUUIDRef.current` **tetap** `uuid_A` (tidak diubah).
- `identityStore` **tetap merepresentasikan** `[uuid_A, legacyId_A]` (identitas gabungan, bukan legacy-only).
- UUID Supabase **tidak dihilangkan** selama sesi Supabase aktif.
- `user` React state **tetap mewakili sesi Supabase aktif** (Supabase user A), **tidak diubah** menjadi legacy user. Identitas aktif untuk CRUD adalah `activeUserIds[0]` = `uuid_A` (UUID Supabase prioritas per Section 3).

**Hasil login legacy saat Supabase aktif tanpa mapping / akun berbeda:**
- `sameAccount = false` atau `findIdentityByLegacyId = null` → ditolak pada tahap 2. **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama (jika ada) tetap utuh di storage. `conflict: true`, `sessionActivated: false`, state `user` dan `identityStore` tidak berubah.

**Hasil login legacy yang stale (generation berubah selama await):**
- `onStale` dipanggil. **Tidak ada penulisan `temubalik_session`**, tidak ada perubahan `identityStore`. Sesi legacy lama tetap utuh.

---

## 9. handleRegister() legacy (dengan Generation Guard + kebijakan konflik)

```
const handleRegister = useCallback(
  async (nama, email, password, nomorTelepon?) => {
    const guarded = makeGuardedLegacyHandler(
      async (nama, email, password, nomorTelepon) => {
        // TAHAP 1: Buat akun legacy di temubalik_users. Tidak mengaktifkan sesi.
        // Dipanggil fungsi internal baru (belum ada di source code saat ini).
        return await registerValidate(nama, email, password, nomorTelepon)
      },
      (result) => {  // onSuccess — legacyGeneration dan currentGeneration masih sama
        if (result.success && result.user) {
          // TAHAP 2: Pemeriksaan konflik identitas.
          const activeSupabaseUUID = activeSupabaseUUIDRef.current
          if (activeSupabaseUUID !== null) {
            const legacyEntry = findIdentityByLegacyId(result.user.id)
            const sameAccount = legacyEntry !== null && legacyEntry.uuid === activeSupabaseUUID
            if (!sameAccount) {
              // Akun berbeda — tolak aktivasi sesi.
              // Akun legacy TELAH DIBUAT di temubalik_users oleh registerValidate, tetapi
              // temubalik_session TIDAK ditulis dan identityStore TIDAK diperbarui.
              // currentGeneration (resolver Supabase) TIDAK berubah.
              return { success: false, error: "Sesi Supabase aktif dengan akun berbeda.", conflict: true, sessionActivated: false, accountCreated: true }
            }
          }
          // TAHAP 3: Aktivasi sesi legacy — hanya setelah semua pemeriksaan lulus.
          // commitLegacySession adalah satu-satunya tempat untuk menulis temubalik_session,
          // memperbarui user state, dan memperbarui identityStore.
          return commitLegacySession(result.user)
        }
        return { ...result, sessionActivated: result.success }
      },
      () => {
        // onStale — generation berubah. Akun sudah dibuat oleh registerValidate, tapi sesi tidak diaktifkan.
        return { success: false, error: "Hasil operasi sudah kedaluwarsa.", stale: true, sessionActivated: false, accountCreated: true }
      },
      (error) => {
        return { success: false, error: error.message || "Gagal mendaftar.", sessionActivated: false, accountCreated: false }
      }
    )

    return await guarded(nama, email, password, nomorTelepon)
  },
  []
)
```

**Kontrak commitLegacySession dalam handleRegister:**
- `commitLegacySession(result.user)` menulis `temubalik_session` terlebih dahulu. Jika penulisan gagal → identitas tidak diaktivasi, `user` tidak diubah, state sebelumnya dipertahankan.
- Jika penulisan berhasil → `setUser(result.user)` kemudian `identityStore.setActiveIdentity(...)` dan `identityStore.setIdentityReady(true)`.
- Tidak ada `await` antara pemeriksaan generation terakhir dan commit sinkron.

**Hasil register legacy tanpa sesi Supabase:**
- Tahap 1: `registerValidate` membuat akun di `temubalik_users`, tidak menulis `temubalik_session`.
- Tahap 2: `activeSupabaseUUIDRef.current = null` → skip cek Konflik.
- Tahap 3: `commitLegacySession(result.user)` → tulis `temubalik_session` (harus berhasil), `setUser(result.user)`, `identityStore.setActiveIdentity(null, result.user.id)`, `identityStore.setIdentityReady(true)`.
- `uuid = null`, `legacyId = result.user.id`, `activeUserIds = [legacyId]`, `identityReady = true`, `sessionReady = false`.

**Hasil register legacy saat Supabase aktif tanpa mapping / akun berbeda:**
- Tahap 1: Akun baru telah dibuat di `temubalik_users` (sisi samping yang tidak dapat dibatalkan).
- Tahap 2: `sameAccount = false` → ditolak. **Tidak ada penulisan `temubalik_session`**, tidak ada pembaruan `identityStore`.
- Akun tetap ada di `temubalik_users` meski operasi register ditolak. **Tidak ada rollback otomatis** — konsekuensi perlu dianalisis saat implementasi.
- `conflict: true`, `sessionActivated: false`, `accountCreated: true`, state `user` dan `identityStore` tidak berubah.

**Hasil register legacy yang stale (generation berubah selama await):**
- `onStale` dipanggil. Akun sudah dibuat di `temubalik_users`, tetapi sesi tidak diaktivasi. Tidak ada perubahan `identityStore`.

---

## 10. handleLogoutLegacy() (legacy logout murni — sinkron)

```
const handleLogoutLegacy = useCallback(() => {
  // Menggunakan legacyGeneration (bukan currentGeneration) agar operasi legacy
  // tidak membatalkan resolver Supabase yang sedang berjalan.
  legacyGeneration++
  const genAtStart = legacyGeneration

  // Operasi sinkron — tidak ada await. Hanya hapus temubalik_session.
  logout()                          // lib/auth.ts — hapus temubalik_session

  // Jika Supabase tidak aktif, bersihkan identitas legacy murni.
  // Jika Supabase aktif, JANGAN menyentuh identitas Supabase (user, sessionReady,
  // activeSupabaseUUIDRef, identityStore.uuid) — legacy logout hanya menghapus
  // sesi legacy, bukan identitas Supabase.
  if (activeSupabaseUUIDRef.current === null) {
    setUser(null)
    identityStore.clearActiveIdentity()
    sessionReady = false
    lastResolvedEvent = null
    lastResolvedUUID = null
    identityStore.setIdentityReady(false)
  }
  // Jika activeSupabaseUUIDRef.current !== null (Supabase aktif):
  //   - user           : dipertahankan (Supabase user A)
  //   - sessionReady   : dipertahankan (true)
  //   - activeSupabaseUUIDRef.current : dipertahankan (uuid_A)
  //   - identityStore.uuid / legacyId : dipertahankan (identitas Supabase A)
  // Hanya temubalik_session yang dihapus oleh logout() di atas.

  legacyGeneration++                // genAtStart + 1

  return { success: true }
}, [])
```

**Catatan:** `handleLogoutLegacy` **tidak** memanggil `logoutSupabase()`. Hanya membersihkan sesi legacy. Ketika Supabase aktif, `handleLogoutLegacy` **tidak** menghapus identitas Supabase — `activeSupabaseUUIDRef`, `sessionReady`, `user`, dan `identityStore` Supabase tetap utuh.

**Ketika Supabase tidak aktif (legacy-only):** `user = null`, `identityStore.uuid = null`, `identityStore.legacyId = null`, `activeUserIds = []`, `sessionReady = false`, `identityReady = false`, `activeSupabaseUUIDRef.current = null`.

---

## 11. handleLogoutSupabase() (Supabase logout — async)

```
const handleLogoutSupabase = useCallback(async () => {
  currentGeneration++
  const genAtStart = currentGeneration

  try {
    const result = await logoutSupabase()   // lib/supabase/auth.ts — async

    if (genAtStart !== currentGeneration) {
      // SIGNED_OUT telah muncul selama logout berlangsung; cleanup sudah ditangani oleh handler SIGNED_OUT.
      return { success: false, error: "Operasi kedaluwarsa.", stale: true }
    }

    // Supabase logout berhasil dan tidak ada event SIGNED_OUT yang tiba-tiba.
    setUser(null)
    identityStore.clearActiveIdentity()   // uuid = null, legacyId = null, activeUserIds = []
    // Catatan: tidak memanggil logout() — legacy session dibersihkan terpisah.
    currentGeneration++
    sessionReady = false
    activeSupabaseUUIDRef.current = null
    lastResolvedEvent = null
    lastResolvedUUID = null
    identityStore.setIdentityReady(false)

    return { success: true }
  } catch (error) {
    if (genAtStart !== currentGeneration) {
      return { success: false, error: "Operasi kedaluwarsa.", stale: true }
    }
    return { success: false, error: error.message || "Gagal keluar dari Supabase." }
  }
}, [])
```

**Catatan:** `handleLogoutSupabase` tidak memanggil `logout()`. Jika ingin membersihkan legacy session juga, gunakan `handleLogoutFull`.

---

## 12. handleLogoutFull() (logout seluruh sesi — legacy + Supabase)

```
const handleLogoutFull = useCallback(async () => {
  currentGeneration++
  const genAtStart = currentGeneration

  // Langkah 1: Legacy logout (sinkron)
  logout()                          // lib/auth.ts — hapus temubalik_session
  setUser(null)

  try {
    // Langkah 2: Supabase logout (async)
    const result = await logoutSupabase()

    if (genAtStart !== currentGeneration) {
      // SIGNED_OUT muncul selama logout berlangsung; cleanup identityStore sudah ditangani handler SIGNED_OUT.
      return { success: false, error: "Operasi kedaluwarsa.", stale: true }
    }

    identityStore.clearActiveIdentity()
    currentGeneration++
    sessionReady = false
    activeSupabaseUUIDRef.current = null
    lastResolvedEvent = null
    lastResolvedUUID = null
    identityStore.setIdentityReady(false)

    return { success: true }
  } catch (error) {
    if (genAtStart !== currentGeneration) {
      return { success: false, error: "Operasi kedaluwarsa.", stale: true }
    }
    // Supabase logout gagal — legacy sudah dibersihkan, identityStore tetap di-clear untuk konsistensi.
    identityStore.clearActiveIdentity()
    currentGeneration++
    sessionReady = false
    activeSupabaseUUIDRef.current = null
    lastResolvedEvent = null
    lastResolvedUUID = null
    identityStore.setIdentityReady(false)
    return { success: false, error: error.message || "Gagal keluar dari semua sesi." }
  }
}, [])
```

**Peristiwa `SIGNED_OUT` selama logout berlangsung:** Jika `logoutSupabase()` memicu `SIGNED_OUT` via `onAuthStateChange`, handler SIGNED_OUT akan menaikkan generation dan membersihkan identityStore. Setelah `logoutSupabase()` resolve, Generation Guard (#2) mendeteksi `genAtStart !== currentGeneration` dan membuang hasil cleanup duplikat. State dari SIGNED_OUT handler (termasuk pemulihan legacy jika Policy A) tetap utuh.

---

## 13. onAuthStateChange — SIGNED_OUT (Policy A — Pulihkan legacy session)

```
case 'SIGNED_OUT':
  // Hanya operasi sinkron di dalam callback — tidak ada await.
  currentGeneration++
  // Bersihkan React state dan identityStore.
  setUser(null)
  identityStore.clearActiveIdentity()
  sessionReady = false
  activeSupabaseUUIDRef.current = null
  lastResolvedEvent = null
  lastResolvedUUID = null
  identityStore.setIdentityReady(false)

  // Policy A: Coba pulihkan legacy session setelah SIGNED_OUT.
  const legacyUser = getSession()   // sinkron, mengembalikan User | null
  if (legacyUser && legacyUser.id) {
    setUser(legacyUser)
    identityStore.setActiveIdentity(null, legacyUser.id)
    identityStore.setIdentityReady(true)
  } else {
    // Tidak ada legacy user valid — biarkan user = null, identityStore kosong, identityReady = true.
    identityStore.setIdentityReady(true)
  }
  return
```

**Perilaku ketika sesi legacy masih tersimpan:** SIGNED_OUT membersihkan identityStore dan `user` React state, kemudian mencoba memulihkan legacy session melalui `getSession()`. Jika legacy valid, identitas legacy-only dipulihkan. Jika tidak, identitas kosong. **Tidak** memanggil `logout()` — `temubalik_session` tetap ada di storage tetapi tidak menjadi identitas aktif jika tidak valid.

---

## 14. onAuthStateChange — INITIAL_SESSION / SIGNED_IN / USER_UPDATED

```
case 'INITIAL_SESSION':
case 'SIGNED_IN':
case 'USER_UPDATED':
  const capturedUUID = supabaseUser?.id ?? null
  const capturedEmail = supabaseUser?.email ?? null
  const capturedEmailConfirmedAt = supabaseUser?.email_confirmed_at ?? null
  const capturedCreatedAt = supabaseUser?.created_at ?? null

  const ALLOWED_EVENTS = ['INITIAL_SESSION', 'SIGNED_IN', 'USER_UPDATED', 'SIGNED_OUT']
  if (!ALLOWED_EVENTS.includes(event)) return   // TOKEN_REFRESHED diabaikan sepenuhnya

  if (event === 'SIGNED_OUT') { /* lihat bagian 13 */ return }

  // Pemulihan legacy-only: INITIAL_SESSION tanpa sesi Supabase
  if (event === 'INITIAL_SESSION' && !capturedUUID) {
    if (lastResolvedEvent === event && lastResolvedUUID === capturedUUID) return
    lastResolvedEvent = event
    lastResolvedUUID = capturedUUID

    currentGeneration++
    const capturedGeneration = currentGeneration

    // sessionReady = false karena tidak ada sesi Supabase.
    sessionReady = false
    activeSupabaseUUIDRef.current = null
    identityStore.setIdentityReady(false)

    // getSession() mengembalikan User | null secara sinkron (bukan objek dengan .user)
    const legacyUser = getSession()
    if (legacyUser && legacyUser.id) {
      setUser(legacyUser)
      identityStore.setActiveIdentity(null, legacyUser.id)
      identityStore.setIdentityReady(true)
    } else {
      setUser(null)
      identityStore.setActiveIdentity(null, null)
      identityStore.setIdentityReady(true)
    }
    return
  }

  // Deduplikasi:
  // - INITIAL_SESSION dan SIGNED_IN: dedup berdasarkan (event, UUID).
  // - USER_UPDATED: TIDAK di-dedup agar perubahan metadata (email, email_confirmed_at)
  //   tidak terabaikan ketika UUID sama.
  if (event !== 'USER_UPDATED' &&
      lastResolvedEvent === event &&
      lastResolvedUUID === capturedUUID) {
    return
  }
  lastResolvedEvent = event
  lastResolvedUUID = capturedUUID

  currentGeneration++
  const capturedGeneration = currentGeneration

  // Simpan UUID Supabase yang aktif sebelum resolver berjalan.
  activeSupabaseUUIDRef.current = capturedUUID

  // Bersihkan identitas lama sebelum menetapkan yang baru.
  setUser(null)
  identityStore.clearActiveIdentity()
  sessionReady = true      // Sesi Supabase aktif
  identityStore.setIdentityReady(false)

  // Jadwalkan resolver di luar callback (non-blocking, via queueMicrotask)
  queueMicrotask(() => resolveIdentity(capturedGeneration, capturedUUID, capturedEmail, capturedEmailConfirmedAt, capturedCreatedAt))
  return
```

**Catatan `sessionReady`:**
- `INITIAL_SESSION` dengan UUID → `sessionReady = true` (sesi Supabase aktif).
- `INITIAL_SESSION` tanpa UUID → `sessionReady = false` (tidak ada sesi Supabase, hanya legacy).
- `SIGNED_IN` → `sessionReady = true`.
- `SIGNED_OUT` → `sessionReady = false` (kemudian cek legacy via Policy A).
- `TOKEN_REFRESHED` → diabaikan, `sessionReady` tidak berubah.

**Catatan USER_UPDATED:** Tidak di-deduplikasi. Setiap USER_UPDATED dengan UUID yang sama tetap diproses untuk pembaruan metadata. Generation masih dinaikkan dan resolver dijadwalkan ulang.

---

## 15. resolveIdentity() (dengan Generation Guard #1 dan #2)

```
async function resolveIdentity(generationAtStart, uuid, email, emailConfirmedAt, createdAt) {
  // Generation Guard #1 — sebelum operasi async.
  if (generationAtStart !== currentGeneration) return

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
    console.warn('[resolveIdentity] syncIdentityAfterSupabaseLogin gagal:', error)
    // Kegagalan mapping tidak dibatalkan sebagai keberhasilan.
  }

  // Generation Guard #2 — setelah operasi async selesai.
  if (generationAtStart !== currentGeneration) return

  const identityMap = getStoredIdentityMap()
  const entry = uuid ? identityMap.find((e) => e.uuid === uuid) : null

  let legacyId = null
  if (entry && entry.legacyId) {
    legacyId = entry.legacyId
  }

  identityStore.setActiveIdentity(uuid, legacyId)
  identityStore.setIdentityReady(true)

  // Wajib: set user React state ke Supabase user agar konsisten dengan identityStore.
  // setUser({ id: uuid, nama: email, email: email, ... })
}
```

**`identityReady` tidak tertahan `false` tanpa jalur pemulihan:**
- Jika `resolveIdentity` dibuang oleh Generation Guard, `identityReady` tetap sesuai state terakhir yang valid (tidak di-set ke `false` secara permanen).
- Jika `syncIdentityAfterSupabaseLogin` gagal, `resolveIdentity` tetap melanjutkan ke `setActiveIdentity` dan `setIdentityReady(true)` berdasarkan mapping yang tersedia.
- Jika `SIGNED_OUT` terjadi saat resolver pending, handler SIGNED_OUT (Policy A) akan membersihkan dan mencoba pemulihan legacy. Resolver lama dibuang oleh Generation Guard #2. Tidak ada kondisi di mana sesi Supabase aktif dengan `identityReady = false` secara permanen tanpa pemulihan.

---

## 16. TABEL TRANSISEN GENERATION

| Trigger | Counter yang menaikkan | Sebelum | Sesudah | Keterangan |
|---------|----------------------|---------|---------|------------|
| `onAuthStateChange` INITIAL_SESSION (dengan UUID) | `currentGeneration` | n | n+1 | Sebelum capturedGeneration ditangkap dan activeSupabaseUUIDRef di-set. |
| `onAuthStateChange` INITIAL_SESSION (legacy-only) | `currentGeneration` | n | n+1 | Sebelum pemeriksaan getSession(). |
| `onAuthStateChange` SIGNED_IN | `currentGeneration` | n | n+1 | Sebelum activeSupabaseUUIDRef di-set dan resolver dijadwalkan. |
| `onAuthStateChange` USER_UPDATED | `currentGeneration` | n | n+1 | Setiap USER_UPDATED diproses (tidak di-dedup). |
| `onAuthStateChange` SIGNED_OUT | `currentGeneration` | n | n+1 | Membersihkan identitas, activeSupabaseUUIDRef dibersihkan. |
| `handleLogin()` mulai | `legacyGeneration` | n | n+1 | Sebelum `await login()`. Tidak menyentuh `currentGeneration`. |
| `handleRegister()` mulai | `legacyGeneration` | n | n+1 | Sebelum `await register()`. Tidak menyentuh `currentGeneration`. |
| `handleLogoutLegacy()` | `legacyGeneration` | n | n+1 → n+2 | Sebelum dan setelah cleanup sinkron. Tidak menyentuh `currentGeneration`. |
| `handleLogoutSupabase()` mulai | `currentGeneration` | n | n+1 | Sebelum `await logoutSupabase()`. |
| `handleLogoutSupabase()` selesai | `currentGeneration` | n+1 | n+2 | Setelah cleanup (jika tidak ada SIGNED_OUT). |
| `handleLogoutFull()` mulai | `currentGeneration` | n | n+1 | Sebelum `await logoutSupabase()`. |
| `handleLogoutFull()` selesai | `currentGeneration` | n+1 | n+2 | Setelah cleanup. |
| Resolver selesai | — | — | — | Resolver hanya membanding `currentGeneration`, tidak menaikkan. |
| TOKEN_REFRESHED | — | — | — | **Tidak menaikkan generation** (keduanya). Diabaikan sepenuhnya. |

**Aturan:** `currentGeneration` hanya dinaikkan saat **event autentikasi Supabase baru** atau **mulai operasi logout Supabase**. `legacyGeneration` hanya dinaikkan saat **mulai/selesai operasi autentikasi legacy**. Resolver dan handler tidak menaikkan generation saat selesai — hanya membandingkan. Operasi legacy yang ditolak (konflik) menaikkan `legacyGeneration` tetapi **tidak** menaikkan `currentGeneration`, sehingga resolver Supabase yang masih valid tidak dibuang.

---

## 16A. AUDIT LIFECYCLE activeSupabaseUUIDRef

### Semua jalur yang mengubah activeSupabaseUUIDRef

| Jalur | Kondisi | Aksi pada activeSupabaseUUIDRef.current | Generation |
|-------|---------|----------------------------------------|------------|
| `INITIAL_SESSION` dengan UUID | Sesi Supabase tersimpan saat reload | `= uuid` (diset sebelum resolver dijadwalkan) | `currentGeneration++` |
| `SIGNED_IN` | Login Supabase baru berhasil | `= uuid` (diset sebelum resolver dijadwalkan) | `currentGeneration++` |
| `USER_UPDATED` | Metadata berubah, UUID sama atau berbeda | `= uuid` (diset ulang, resolver dijadwalkan ulang) | `currentGeneration++` |
| `SIGNED_OUT` | Logout / kedaluwarsa | `= null` (dibersihkan) | `currentGeneration++` |
| `handleLogoutSupabase()` | Logout Supabase (async) | `= null` setelah `logoutSupabase()` selesai (jika generation masih sama) | `currentGeneration++` |
| `handleLogoutFull()` | Logout seluruh sesi | `= null` setelah `logoutSupabase()` selesai | `currentGeneration++` |
| Pergantian akun Supabase A → B | SIGNED_IN B setelah A | `= uuid_B` (menimpa uuid_A) pada event SIGNED_IN B; resolver A dibuang karena `currentGeneration` berubah | `currentGeneration++` |
| Resolver lama selesai setelah akun berubah | Resolver A (capturedGeneration lama) | Tidak diubah oleh resolver; resolver dibuang oleh Generation Guard #2 karena `currentGeneration` sudah berbeda | Tidak menaikkan |
| `handleLogoutLegacy()` | Legacy logout saat Supabase aktif | **Tidak diubah** — `activeSupabaseUUIDRef.current` tetap `uuid_A` | `legacyGeneration++` (tidak menyentuh `currentGeneration`) |
| `handleLogoutLegacy()` | Legacy logout tanpa Supabase | `= null` (sudah null, tidak ada efek) | `legacyGeneration++` |
| `TOKEN_REFRESHED` | Token diakses diperbarui, UUID tidak berubah | **Tidak diubah** — event diabaikan sepenuhnya | Tidak menaikkan |

### Jaminan lifecycle

1. **Selalu mewakili sesi Supabase yang benar-benar aktif:** `activeSupabaseUUIDRef.current` hanya di-set pada `INITIAL_SESSION`/`SIGNED_IN`/`USER_UPDATED` dengan UUID, dan dibersihkan (`null`) pada `SIGNED_OUT` dan `handleLogoutSupabase`/`handleLogoutFull` setelah sukses. Tidak pernah di-set dari operasi legacy.

2. **Tidak dibersihkan oleh operasi logout lama setelah akun baru masuk:** `handleLogoutLegacy` menggunakan `legacyGeneration` dan **tidak menyentuh** `activeSupabaseUUIDRef` atau `currentGeneration`. Jika akun Supabase baru (B) sudah masuk, `activeSupabaseUUIDRef.current = uuid_B` dan legacy logout tidak akan mengosongkannya.

3. **Tidak tetap menunjuk UUID lama setelah SIGNED_OUT:** Handler `SIGNED_OUT` dan `handleLogoutSupabase`/`handleLogoutFull` mengatur `activeSupabaseUUIDRef.current = null`. Generation Guard mencegah cleanup duplikat yang bertabrakan.

4. **Tidak berubah akibat TOKEN_REFRESHED:** `TOKEN_REFRESHED` tidak ada dalam `ALLOWED_EVENTS`, sehingga `activeSupabaseUUIDRef.current` tidak berubah dan generation tidak dinaikkan.

### Kapan generation dinaikkan vs kapan ref diubah

- **Generation dinaikkan** (`currentGeneration++`) **sebelum** `activeSupabaseUUIDRef` diubah, pada saat event autentikasi baru diterima. `capturedGeneration` ditangkap setelah increment.
- **Ref diubah** (`activeSupabaseUUIDRef.current = uuid`) setelah generation dinaikkan, masih di dalam callback sinkron (sebelum resolver dijadwalkan).
- **Ref dibersihkan** (`= null`) pada `SIGNED_OUT` dan setelah `logoutSupabase()` selesai, masing-masing dengan generation yang sesuai.
- Resolver membandingkan `capturedGeneration` dengan `currentGeneration` saat ini — ref itu sendiri tidak dibandingkan oleh resolver, hanya digunakan untuk pemeriksaan konflik operasi legacy.

---

## 17. DAFTAR RISIKO YANG BELUM TERSELESAIKAN

| # | Risiko | Dampak | Status |
|---|--------|--------|--------|
| 1 | `identityStore.ts` belum ada di codebase. | Tidak dapat diimplementasi tanpa membuat file baru. | Belum terselesaikan (kontrak hanya di rencana). |
| 2 | `onAuthStateChange` listener belum terdaftar di `AuthProvider.tsx`. | Tidak ada penanganan SIGNED_IN/SIGNED_OUT/INITIAL_SESSION saat ini. | Belum terselesaikan. |
| 3 | `currentGeneration`, `sessionReady`, `lastResolvedEvent`, `lastResolvedUUID`, `activeSupabaseUUIDRef` belum ada di `AuthProvider.tsx`. | State generation belum tersedia untuk Guard. | Belum terselesaikan. |
| 4 | `handleLogin`/`handleRegister`/`handleLogout` saat ini langsung overwrite state tanpa Generation Guard. | Race condition dapat terjadi jika diimplementasikan segera tanpa revisi. | Ditangani dalam pseudocode, belum di source. |
| 5 | `getSupabaseUser()` / `getSupabaseSession()` belum dipanggil di `AuthProvider`. | Pemeriksaan konflik saat ini mengandalkan `activeSupabaseUUIDRef` + `identityStore.uuid`, belum panggilan async ke Supabase. | Belum terselesaikan (sesuai batasan callback sinkron). |
| 6 | `syncIdentityAfterSupabaseLogin()` tetap menulis mapping ke `temubalik_identity_map` meski generation berubah. | Mapping tertulis tapi tidak diterapkan ke identityStore aktif — aman, bukan sumber kebenaran. | Teridentifikasi, diterima. |
| 7 | `sessionReady` dapat true sementara `identityStore.uuid` belum diatur (resolver pending). | Legacy login/register akan ditolak (tidak bisa konfirmasi akun sama) — aman tapi mungkin menolak operasi yang sebenarnya valid. | Teridentifikasi, diterima sebagai trade-off keamanan. |
| 8 | `login()` di `lib/auth.ts` menulis `temubalik_session` **sebelum** mengembalikan hasil (baris 142–151). Jika `onSuccess` kemudian menolak karena konflik akun, sesi legacy sudah tertulis ke storage dan **tidak dapat dibatalkan** oleh Generation Guard. | Sesi legacy milik akun yang ditolak tetap ada di `temubalik_session`, meski tidak menjadi identitas aktif. | Belum terselesaikan — perlu langkah tambahan (misalnya hapus `temubalik_session` saat penolakan konflik, atau validasi sebelum `login()` dipanggil). |
| 9 | `register()` di `lib/auth.ts` menulis `temubalik_users` (akun baru) **sebelum** mengembalikan hasil (baris 103–106), setelah `await hashPassword()`. Jika `onSuccess` kemudian menolak karena konflik akun, akun legacy baru sudah tersimpan dan **tidak dapat dibatalkan** oleh Generation Guard. | Akun legacy baru sudah tertunda di storage meski operasi register ditolak. Tidak ada mekanisme rollback dalam pseudocode. | Belum terselesaikan — perlu langkah tambahan atau dokumentasi bahwa akun terdaftar meski sesi tidak diaktifkan. |

---

## 18. SILANG PEMERIKSAAN (CROSS-CHECK) PSEUDOCODE ↔ SKENÁRIO

Semua skenario dalam `AUDIT_FASE3A_SCENARIO_TEST.md` harus konsisten dengan pseudocode di atas:
- Tidak ada skenario yang diharapkan menghasilkan `user` berbeda akun dengan `identityStore` yang menunjuk ke akun lain.
- Login/register legacy tanpa sesi Supabase → `uuid = null`, `legacyId = result.user.id`, `activeUserIds = [legacyId]`, `identityReady = true`, `sessionReady = false`.
- Operasi kedaluwarsa (generation berubah) → tidak ada perubahan `user` maupun `identityStore`.
- `TOKEN_REFRESHED` → generation tidak bertambah, state tidak berubah.
- Logout legacy murni → tidak memanggil `logoutSupabase()`.
- Logout Supabase → tidak memanggil `logout()`.
- Logout seluruh sesi → memanggil keduanya dengan urutan eksplisit.
- `handleLogoutLegacy` adalah sinkron; `handleLogoutSupabase` dan `handleLogoutFull` adalah async.
- SIGNED_OUT (Policy A) mencoba pemulihan legacy setelah membersihkan identitas Supabase.
- `activeSupabaseUUIDRef` digunakan untuk pemeriksaan konflik, bukan `identityStore.uuid` saat resolver pending.
- Operasi legacy yang ditolak (konflik) menaikkan `legacyGeneration` tetapi **tidak** menaikkan `currentGeneration` → resolver Supabase yang masih valid tidak dibuang (skenario 10).
- `handleLogoutSupabase` memanggil `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []` (skenario 5).
- `handleLogoutLegacy` saat Supabase aktif: **tidak** menyentuh `activeSupabaseUUIDRef`, `sessionReady`, `user`, atau `identityStore` Supabase; hanya `logout()` (skenario 3 revisi + skenario khusus legacy-logout-saat-Supabase-aktif).
- Alur dua tahap `handleLogin`/`handleRegister`: `loginValidate`/`registerValidate` tidak menulis `temubalik_session`; commit dilakukan hanya setelah pemeriksaan konflik dan generation lulus (skenario 6, 7, 8, 11, 12).
- Risiko 8 dan 9 (Section 17): `login()` dan `register()` asli menulis storage sebelum pemeriksaan konflik. Alur dua tahap adalah solusi desain yang **belum diimplementasikan** — risiko masih memerlukan perubahan source code.

Audit pseudocode selesai.
