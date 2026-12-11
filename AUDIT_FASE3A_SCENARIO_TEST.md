# AUDIT READ-ONLY — Fase 3A: Tabel Skenario Pengujian Generation Guard (REVISI 3)

**Tanggal:** Thu Dec 10 2026  
**Status:** Hasil audit READ-ONLY. Tidak ada source code diubah.  
**Rujukan:** `AUDIT_FASE3A_GENERATION_GUARD_PSEUDOCODE.md` (bagian 1–18).  
**Perbaikan utama revisi 3:**
- `activeSupabaseUUIDRef` digunakan untuk pemeriksaan konflik (bukan `identityStore.uuid` saat resolver pending).
- `handleLogoutLegacy` tidak memanggil `logoutSupabase()`.
- `handleLogoutSupabase` tidak memanggil `logout()`.
- SIGNED_OUT menggunakan Policy A (pemulihan legacy session via `getSession()`).
- `user` React state diisi secara eksplisit untuk Supabase user (tidak opsional).
- `USER_UPDATED` tidak di-deduplikasi.
- Generasi terpisah: `currentGeneration` (Supabase/resolver) dan `legacyGeneration` (operasi legacy). Operasi legacy yang ditolak menaikkan `legacyGeneration` tapi **bukan** `currentGeneration`, sehingga resolver Supabase yang valid tidak dibuang (skenario 10).
- `handleLogoutSupabase` memanggil `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []` (skenario 5).
- `handleLogoutLegacy` saat Supabase aktif: hanya hapus `temubalik_session`; pertahankan `activeSupabaseUUIDRef`, `sessionReady`, `user`, `identityStore` Supabase (skenario 13, 15).
- `makeGuardedLegacyHandler` snapshot `currentGeneration` saat legacy mulai; event Supabase baru mendahului legacy lama via `currentGenAtStart` (skenario 11, 12).
- Semua 15 skenario direvisi dengan simulasi state berurutan (termasuk skenario 15 baru).

---

## 1. KONDISI AWAL STANDAR (baseline)

Sebelum setiap skenario dijalankan, kondisi awal standar adalah:
- `currentGeneration = 0`
- `user = null`
- `identityStore.uuid = null`, `identityStore.legacyId = null`
- `identityStore.activeUserIds = []`
- `identityStore.identityReady = false`
- `sessionReady = false`
- `activeSupabaseUUIDRef.current = null`
- `lastResolvedEvent = null`, `lastResolvedUUID = null`

Jika skenario memerlukan kondisi awal berbeda, akan dinyatakan secara eksplisit.

---

## 2. TABEL RINGKASAN 15 SKENÁRIO

| # | Skenario | Sesi Supabase | Sesi legacy | Fokus pengujian |
|---|----------|---------------|-------------|-----------------|
| 1 | Legacy login tanpa sesi Supabase | Tidak ada | Belum ada | Login legacy mengatur identityStore legacy-only, identityReady true, sessionReady false, user diisi. |
| 2 | Legacy register tanpa sesi Supabase | Tidak ada | Belum ada | Register legacy mengatur identityStore legacy-only, identityReady true, sessionReady false, user diisi. |
| 3 | Legacy logout tanpa sesi Supabase | Tidak ada | Ada | Legacy logout murni (tidak memanggil logoutSupabase), membersihkan identity legacy, generation naik. |
| 4 | Supabase login tanpa sesi legacy | Ada | Tidak ada | SIGNED_IN → resolver → identityStore UUID, user diisi, identityReady true, sessionReady true. |
| 5 | Supabase logout tanpa sesi legacy | Ada | Tidak ada | handleLogoutSupabase membersihkan identitas Supabase lengkap (uuid, legacyId, activeUserIds), generation naik, user null. |
| 6 | Legacy login saat Supabase aktif, akun sama dengan mapping valid | Ada (UUID↔legacyId) | Ada (cocok) | Legacy login diizinkan karena mapping valid menghubungkan legacyId ke UUID yang aktif (cek via activeSupabaseUUIDRef). |
| 7 | Legacy login saat Supabase aktif, akun berbeda tanpa mapping | Ada (UUID A) | Ada (legacyId B, tidak ada mapping) | Legacy login akun B ditolak; user dan identityStore tetap A. |
| 8 | Legacy register saat Supabase aktif | Ada | Tidak ada | Register legacy ditolak jika Supabase aktif akun berbeda. |
| 9 | Supabase logout saat legacy masih aktif | Ada | Ada | handleLogoutSupabase membersihkan identitas Supabase; Policy A mencoba pemulihan legacy setelah SIGNED_OUT. |
| 10 | Resolver Supabase A tetap berjalan setelah login legacy B ditolak | Ada (resolver A) | Baru (ditolak) | Rejected legacy login menaikkan legacyGeneration, BUKAN currentGeneration → resolver A tidak dibuang; identityReady = true via resolver A. |
| 11 | Login legacy lama selesai setelah SIGNED_IN Supabase baru | Baru | Lama | currentGeneration berubah (SIGNED_IN) → currentGenAtStart snapshot mendeteksi preempti → legacy lama dibuang; SIGNED_IN Supabase berlaku. |
| 12 | Register legacy lama selesai setelah auth event Supabase baru | Baru | Lama | currentGeneration berubah → register lama dibuang; auth event Supabase berlaku. |
| 13 | Logout legacy saat resolver Supabase sedang berjalan | Ada (resolver berjalan) | Ada | handleLogoutLegacy menggunakan legacyGeneration, tidak menyentuh currentGeneration → resolver Supabase tidak dibuang; identitas Supabase preserved. |
| 14 | TOKEN_REFRESHED tidak mengubah state | Ada | Tidak relevan | Generation tidak bertambah, identityReady tidak berubah, activeUserIds tidak berubah. |
| 15 | Legacy logout saat Supabase aktif (identitas Supabase preserved) | Aktif (UUID A) | Ada (A, mapping valid) | handleLogoutLegacy hanya hapus temubalik_session; pertahankan activeSupabaseUUIDRef A, sessionReady, user, identityStore Supabase A; activeUserIds hanya [uuid_A, legacyId_A]. |

---

## 3. DETAIL SKENÁRIO 1–5

### Skenario 1 — Legacy login tanpa sesi Supabase

**Kondisi awal:** Standar baseline. Tidak ada sesi Supabase, tidak ada sesi legacy.

**Simulasi state berurutan:**
1. `handleLogin(email, password)` dipanggil.
2. Guarded handler: `legacyGeneration++` → legacyGeneration = 1, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`.
3. `await login(email, password)` berhasil, mengembalikan `result.user` (legacy User dengan id = legacyId).
4. Setelah await: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (0) === currentGeneration (0)` → sama (tidak ada event Supabase).
5. `onSuccess(result)`: `activeSupabaseUUIDRef.current = null` → skip cek Konflik.
6. `setUser(result.user)` → `user` = legacy User.
7. Tulis `temubalik_session`.
8. `identityStore.setActiveIdentity(null, result.user.id)` → `uuid = null`, `legacyId = legacyId`, `activeUserIds = [legacyId]`.
9. `identityStore.setIdentityReady(true)`.

**Perubahan generation:** `legacyGeneration` 0 → 1 (`currentGeneration` tetap 0).

**Nilai user:** `result.user` (legacy User, id = legacyId).

**UUID Supabase aktif:** `null` (activeSupabaseUUIDRef = null).

**identityStore.uuid:** `null`.

**identityStore.legacyId:** `legacyId`.

**activeUserIds:** `[legacyId]`.

**sessionReady:** `false`.

**identityReady:** `true`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Login legacy berhasil, `user` diisi, sesi legacy tersimpan, identityStore legacy-only siap, `identityReady = true`, CRUD diizinkan dengan legacyId.

---

### Skenario 2 — Legacy register tanpa sesi Supabase

**Kondisi awal:** Standar baseline.

**Simulasi state berurutan:**
1. `handleRegister(nama, email, password, nomorTelepon)` dipanggil.
2. Guarded handler: `legacyGeneration++` → legacyGeneration = 1, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`.
3. `await register(...)` berhasil, mengembalikan `result.user` (legacy User baru, id = legacyIdBaru).
4. Setelah await: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (0) === currentGeneration (0)` → sama (tidak ada event Supabase).
5. `onSuccess(result)`: `activeSupabaseUUIDRef.current = null` → skip cek Konflik.
6. `setUser(result.user)` → `user` = legacy User baru.
7. Tulis `temubalik_session`.
8. `identityStore.setActiveIdentity(null, result.user.id)` → `uuid = null`, `legacyId = legacyIdBaru`, `activeUserIds = [legacyIdBaru]`.
9. `identityStore.setIdentityReady(true)`.

**Perubahan generation:** `legacyGeneration` 0 → 1 (`currentGeneration` tetap 0).

**Nilai user:** `result.user` (legacy User baru).

**UUID Supabase aktif:** `null`.

**identityStore.uuid:** `null`.

**identityStore.legacyId:** `legacyIdBaru`.

**activeUserIds:** `[legacyIdBaru]`.

**sessionReady:** `false`.

**identityReady:** `true`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Register legacy berhasil, `user` diisi, sesi legacy tersimpan, identityStore legacy-only siap, `identityReady = true`.

---

### Skenario 3 — Legacy logout tanpa sesi Supabase

**Kondisi awal:** Sesi legacy aktif (`user` = legacyUser, `identityStore` = `[legacyId]`, `identityReady = true`, generation = 0, `activeSupabaseUUIDRef.current = null`).

**Simulasi state berurutan:**
1. `handleLogoutLegacy()` dipanggil (legacy logout murni — **tidak** memanggil `logoutSupabase()`).
2. `legacyGeneration++` → legacyGeneration = 1, `genAtStart = 1` (tidak menyentuh `currentGeneration`).
3. `logout()` (sync, hapus `temubalik_session`), `setUser(null)` → `user = null`, `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []`.
4. `legacyGeneration++` → legacyGeneration = 2.
5. `sessionReady = false`, `activeSupabaseUUIDRef.current = null`, `lastResolvedEvent = null`, `lastResolvedUUID = null`, `identityStore.setIdentityReady(false)`.

**Perubahan generation:** legacyGeneration 0 → 1 → 2 (`currentGeneration` tetap 0, tidak ada Supabase resolver yang terpengaruh).

**Nilai user:** `null`.

**UUID Supabase aktif:** `null`.

**identityStore.uuid:** `null`.

**identityStore.legacyId:** `null`.

**activeUserIds:** `[]`.

**sessionReady:** `false`.

**identityReady:** `false`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Semua identitas legacy dibersihkan, generation = 2, CRUD ditolak. Tidak ada pemanggilan `logoutSupabase()`.

---

### Skenario 4 — Supabase login tanpa sesi legacy

**Kondisi awal:** Standar baseline. Tidak ada sesi legacy.

**Simulasi state berurutan:**
1. `loginSupabase(email, password)` berhasil → Supabase mengirim `SIGNED_IN` dengan `supabaseUser.id = uuid`.
2. `onAuthStateChange('SIGNED_IN', supabaseUser)` dipanggil.
3. `currentGeneration++` → generation = 1, `capturedGeneration = 1`.
4. Deduplikasi: `(lastResolvedEvent, lastResolvedUUID)` = `(null, null)` → tidak cocok dengan `('SIGNED_IN', uuid)` → lanjutkan.
5. `lastResolvedEvent = 'SIGNED_IN'`, `lastResolvedUUID = uuid`.
6. `activeSupabaseUUIDRef.current = uuid`.
7. `setUser(null)` → `user = null` (belum ada user data yang valid saat resolver belum selesai).
8. `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []`.
9. `sessionReady = true`.
10. `identityStore.setIdentityReady(false)`.
11. `queueMicrotask(() => resolveIdentity(1, uuid, email, emailConfirmedAt, createdAt))`.
12. Resolver dijalankan: Generation Guard #1 — `1 === 1` (sama), lanjutkan.
13. `await syncIdentityAfterSupabaseLogin(...)` — tidak ada legacyId (tidak ada akun legacy dengan email yang sama), mapping tidak dibuat.
14. Setelah await: Generation Guard #2 — `1 === 1` (sama).
15. `identityMap = getStoredIdentityMap()` → tidak ada entri untuk uuid → `legacyId = null`.
16. `identityStore.setActiveIdentity(uuid, null)` → `uuid = uuid`, `legacyId = null`, `activeUserIds = [uuid]`.
17. `identityStore.setIdentityReady(true)`.
18. `setUser({ id: uuid, nama, email, ... })` → `user` = Supabase user (UUID). **Wajib diisi, tidak opsional.**

**Perubahan generation:** 0 → 1.

**Nilai user:** Supabase user (UUID).

**UUID Supabase aktif:** `uuid`.

**identityStore.uuid:** `uuid`.

**identityStore.legacyId:** `null`.

**activeUserIds:** `[uuid]`.

**sessionReady:** `true`.

**identityReady:** `true`.

**Resolver yang masih berjalan/dijadwalkan:** Selesai.

**Hasil akhir:** Identitas aktif = `[uuid]`, `user` diisi dengan Supabase user, CRUD diizinkan dengan UUID sebagai userId utama.

---

### Skenario 5 — Supabase logout tanpa sesi legacy

**Kondisi awal:** Sesi Supabase aktif (`uuid` aktif, `identityStore` = `[uuid]`, `identityReady = true`, `sessionReady = true`, generation = 0, `activeSupabaseUUIDRef.current = uuid`, `user` = Supabase user).

**Simulasi state berurutan:**
1. `handleLogoutSupabase()` dipanggil.
2. `currentGeneration++` → generation = 1, `genAtStart = 1`.
3. `await logoutSupabase()` berhasil.
4. Setelah await: `genAtStart (1) === currentGeneration (1)` → sama (tidak ada event SIGNED_OUT yang tiba-tiba dalam skenario ini).
5. `setUser(null)` → `user = null`.
6. `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []`.
7. `currentGeneration++` → generation = 2.
8. `sessionReady = false`, `activeSupabaseUUIDRef.current = null`, `lastResolvedEvent = null`, `lastResolvedUUID = null`, `identityStore.setIdentityReady(false)`.
9. **Tidak** memanggil `logout()` (legacy session tidak disentuh).

**Perubahan generation:** 0 → 1 → 2.

**Nilai user:** `null`.

**UUID Supabase aktif:** `null`.

**identityStore.uuid:** `null`.

**identityStore.legacyId:** `null`.

**activeUserIds:** `[]` (dikosongkan oleh `identityStore.clearActiveIdentity()`).

**sessionReady:** `false`.

**identityReady:** `false`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Identitas Supabase dibersihkan sepenuhnya (user, uuid, legacyId, activeUserIds), generation = 2, CRUD ditolak. Legacy session tidak diubah oleh operasi ini (temubalik_session masih ada tapi tidak aktif).

---

## 4. DETAIL SKENÁRIO 6–10

### Skenario 6 — Legacy login saat Supabase aktif, akun sama dengan mapping valid (identitas gabungan)

**Kondisi awal:** Sesi Supabase aktif sebagai akun A (`uuid_A`), mapping valid ke `legacyId_A`. `identityStore` = `[uuid_A, legacyId_A]`, `identityReady = true`, `sessionReady = true`, `currentGeneration = 0`, `legacyGeneration = 0`, `activeSupabaseUUIDRef.current = uuid_A`, `user` = Supabase user A.

**Simulasi state berurutan:**
1. `handleLogin(email_A, password_A)` legacy dipanggil (akun A, sama dengan Supabase).
2. Guarded handler: `legacyGeneration++` → legacyGeneration = 1, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`.
3. `await loginValidate(email_A, password_A)` → kredensial A valid, mengembalikan `result.user` (legacy id = legacyId_A). **Tidak menulis `temubalik_session`.**
4. Setelah await: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (0) === currentGeneration (0)` → sama (tidak ada event Supabase baru).
5. `onSuccess(result)`: `activeSupabaseUUIDRef.current = uuid_A` (tidak null) → cek Konflik.
   - `findIdentityByLegacyId(result.user.id = legacyId_A)` → entry `{uuid: uuid_A, legacyId: legacyId_A, ...}`.
   - `legacyEntry.uuid === activeSupabaseUUIDRef.current` → `uuid_A === uuid_A` → TRUE.
   - `sameAccount = true` → diizinkan, lanjut ke `commitLegacySession`.
6. `commitLegacySession(result.user)`:
   - (a) Tulis `temubalik_session` — harus berhasil.
   - (b) `setUser(computeUserState(result.user))` → `user` = Supabase user A (tetap mewakili sesi Supabase aktif, tidak diubah menjadi legacy user).
   - (c) `identityStore.setActiveIdentity(uuid_A, legacyId_A)` → `uuid = uuid_A`, `legacyId = legacyId_A`, `activeUserIds = [uuid_A, legacyId_A]` (identitas gabungan, **bukan** legacy-only).
   - (d) `identityStore.setIdentityReady(true)`.
   - `activeSupabaseUUIDRef.current` **tetap** `uuid_A` (tidak diubah).

**Perubahan generation:** `legacyGeneration` 0 → 1 (`currentGeneration` tetap 0).

**Nilai user:** Supabase user A (`{ id: uuid_A, nama, email, ... }`). Tidak diubah menjadi legacy user.

**UUID Supabase aktif:** `uuid_A` (activeSupabaseUUIDRef tetap uuid_A, tidak diubah oleh handleLogin).

**identityStore.uuid:** `uuid_A` (dipertahankan, tidak di-overwrite menjadi null).

**identityStore.legacyId:** `legacyId_A`.

**activeUserIds:** `[uuid_A, legacyId_A]` (identitas gabungan: UUID Supabase di index [0], legacyId di index [1]).

**sessionReady:** `true` (tidak berubah oleh handleLogin).

**identityReady:** `true` (tidak berubah).

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Login legacy diizinkan karena mapping valid menghubungkan legacyId ke UUID Supabase yang sama. `identityStore` tetap merepresentasikan identitas gabungan `[uuid_A, legacyId_A]`, bukan legacy-only. UUID Supabase tidak dihilangkan selama sesi Supabase aktif. `user` tetap mewakili sesi Supabase aktif (Supabase user A), tidak diubah menjadi legacy user. Identitas aktif untuk CRUD adalah `activeUserIds[0]` = `uuid_A`. Jika ingin beralih ke legacy-only, harus terlebih dahulu mengakhiri sesi Supabase melalui `handleLogoutSupabase` — sesi Supabase tidak diasumsikan otomatis berakhir.

---

### Skenario 7 — Legacy login saat Supabase aktif, akun berbeda tanpa mapping (alur dua tahap)

**Kondisi awal:** Sesi Supabase aktif sebagai akun A (`uuid_A`). Tidak ada mapping ke legacyId_B. `identityStore` = `[uuid_A]`, `identityReady = true`, `sessionReady = true`, `currentGeneration = 0`, `legacyGeneration = 0`, `activeSupabaseUUIDRef.current = uuid_A`, `user` = Supabase user A. `temubalik_session` berisi sesi legacy A (jika ada).

**Simulasi state berurutan:**
1. `handleLogin(email_B, password_B)` legacy dipanggil (akun B, berbeda dari A).
2. Guarded handler: `legacyGeneration++` → legacyGeneration = 1, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`.
3. `await loginValidate(email_B, password_B)` → kredensial B valid, mengembalikan `result.user` (legacy id = legacyId_B). **Tidak menulis `temubalik_session`.**
4. Setelah await: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (0) === currentGeneration (0)` → sama.
5. `onSuccess(result)`: `activeSupabaseUUIDRef.current = uuid_A` (tidak null) → cek Konflik.
   - `findIdentityByLegacyId(result.user.id = legacyId_B)` → `null` (tidak ada mapping untuk legacyId_B).
   - `sameAccount = false`.
6. Legacy login **ditolak pada tahap konflik**. Kembalikan `{ success: false, conflict: true, sessionActivated: false }`.
   - **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama (jika ada) tetap utuh di storage.
   - Tidak ada `setUser`, tidak ada perubahan identityStore.
   - **`currentGeneration` tetap 0** — legacy login yang ditolak hanya menaikkan `legacyGeneration`, bukan `currentGeneration`. Resolver Supabase (jika ada) tidak terpengaruh.

**Perubahan generation:** `legacyGeneration` 0 → 1 (`currentGeneration` tetap 0).

**Nilai user:** Tidak berubah (tetap Supabase user A).

**UUID Supabase aktif:** `uuid_A` (tidak berubah).

**identityStore.uuid:** `uuid_A` (tidak berubah).

**identityStore.legacyId:** `null` (tidak berubah).

**activeUserIds:** `[uuid_A]` (tidak berubah).

**sessionReady:** `true` (tidak berubah).

**identityReady:** `true` (tidak berubah).

**Storage:** `temubalik_session` tetap berisi sesi legacy lama (jika ada), tidak ditimpa oleh sesi B.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Legacy login akun B ditolak saat Supabase aktif akun A. `user` React state dan identityStore tetap menunjuk ke akun A — tidak ada akun B yang menyusup. Sesi legacy lama tetap utuh, tidak diganti oleh sesi B.

---

### Skenario 8 — Legacy register saat Supabase aktif (alur dua tahap)

**Kondisi awal:** Sesi Supabase aktif sebagai akun A (`uuid_A`). `identityStore` = `[uuid_A]`, `identityReady = true`, `sessionReady = true`, `currentGeneration = 0`, `legacyGeneration = 0`, `activeSupabaseUUIDRef.current = uuid_A`, `user` = Supabase user A.

**Simulasi state berurutan:**
1. `handleRegister(nama, email_B, password, nomorTelepon)` legacy dipanggil (email_B berbeda dari email akun A).
2. Guarded handler: `legacyGeneration++` → legacyGeneration = 1, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`.
3. `await registerValidate(nama, email_B, password, nomorTelepon)` → akun legacy baru dibuat di `temubalik_users`, mengembalikan `result.user` (legacy id = legacyIdBaru). **`temubalik_session` TIDAK ditulis.**
4. Setelah await: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (0) === currentGeneration (0)` → sama.
5. `onSuccess(result)`: `activeSupabaseUUIDRef.current = uuid_A` (tidak null) → cek Konflik.
   - `findIdentityByLegacyId(result.user.id = legacyIdBaru)` → `null` (legacyIdBaru baru dibuat, belum ada mapping).
   - `sameAccount = false`.
6. Legacy register **ditolak pada tahap konflik**. Kembalikan `{ success: false, conflict: true, sessionActivated: false, accountCreated: true }`.
   - Akun legacyBaru **telah dibuat** di `temubalik_users` oleh `registerValidate` — efek samping yang tidak dapat dibatalkan oleh Generation Guard.
   - **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama tetap utuh di storage.
   - Tidak ada `setUser`, tidak ada pembaruan `identityStore`.
   - **`currentGeneration` tetap 0** — legacy register yang ditolak hanya menaikkan `legacyGeneration`, bukan `currentGeneration`.

**Perubahan generation:** `legacyGeneration` 0 → 1 (`currentGeneration` tetap 0).

**Nilai user:** Tidak berubah (tetap Supabase user A).

**UUID Supabase aktif:** `uuid_A` (tidak berubah).

**identityStore.uuid:** `uuid_A` (tidak berubah).

**identityStore.legacyId:** `null` (tidak berubah).

**activeUserIds:** `[uuid_A]` (tidak berubah).

**sessionReady:** `true` (tidak berubah).

**identityReady:** `true` (tidak berubah).

**Storage:** `temubalik_users` berisi akun legacyBaru yang baru dibuat. `temubalik_session` tidak ditimpa, sesi legacy lama tetap utuh.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Register legacy ditolak saat Supabase aktif akun berbeda. Akun legacyBaru telah dibuat di storage tetapi sesi tidak diaktivasi. Tidak ada sesi legacy baru yang bertentangan dengan sesi Supabase A. **Tidak ada rollback otomatis** untuk akun yang sudah dibuat — konsekuensi perlu dianalisis saat implementasi.

---

### Skenario 9 — Supabase logout saat legacy masih aktif

**Kondisi awal:** Dual session: Supabase aktif (`uuid_A`) + legacy tersimpan (`legacyId_A` di `temubalik_session`). `identityStore` = `[uuid_A]`, `identityReady = true`, `sessionReady = true`, generation = 0, `activeSupabaseUUIDRef.current = uuid_A`, `user` = Supabase user A.

**Simulasi state berurutan:**
1. `handleLogoutSupabase()` dipanggil (Supabase logout saja, **tidak** legacy logout).
2. `currentGeneration++` → generation = 1, `genAtStart = 1`.
3. `await logoutSupabase()` berhasil → Supabase mengirim `SIGNED_OUT`.
4. `onAuthStateChange('SIGNED_OUT', null)` dipanggil:
   - `currentGeneration++` → generation = 2.
   - `setUser(null)` → `user = null`.
   - `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []`.
   - `sessionReady = false`, `activeSupabaseUUIDRef.current = null`, `lastResolvedEvent = null`, `lastResolvedUUID = null`, `identityStore.setIdentityReady(false)`.
   - Policy A: `const legacyUser = getSession()` → legacyUser ditemukan (`legacyId_A`).
   - `setUser(legacyUser)` → `user` = legacy User A.
   - `identityStore.setActiveIdentity(null, legacyId_A)` → `uuid = null`, `legacyId = legacyId_A`, `activeUserIds = [legacyId_A]`.
   - `identityStore.setIdentityReady(true)`.
5. Kembali ke `handleLogoutSupabase` setelah await: `genAtStart (1) !== currentGeneration (2)` → Generation Guard #2 → buang hasil cleanup duplikat.
6. Kembalikan hasil (state sudah bersih oleh SIGNED_OUT handler + Policy A pemulihan legacy).

**Perubahan generation:** 0 → 1 (handleLogoutSupabase mulai) → 2 (SIGNED_OUT handler).

**Nilai user:** legacy User A (dipulihkan oleh Policy A setelah SIGNED_OUT).

**UUID Supabase aktif:** `null`.

**identityStore.uuid:** `null`.

**identityStore.legacyId:** `legacyId_A` (dipulihkan oleh Policy A).

**activeUserIds:** `[legacyId_A]`.

**sessionReady:** `false`.

**identityReady:** `true`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Identitas Supabase dibersihkan oleh SIGNED_OUT handler. Policy A memulihkan legacy session (`legacyId_A`) sebagai identitas aktif. Legacy session (`temubalik_session`) **tidak otomatis dihapus** oleh `handleLogoutSupabase` — Policy A memulihkannya sebagai identitas aktif setelah SIGNED_OUT.

---

### Skenario 10 — Resolver Supabase A tetap berjalan setelah login legacy B ditolak

**Kondisi awal:** Standar baseline. `currentGeneration = 0`, `legacyGeneration = 0`.

**Simulasi state berurutan:**
1. `onAuthStateChange('SIGNED_IN', supabaseUser_A)` → `currentGeneration = 1`, `capturedGeneration = 1`.
   - `activeSupabaseUUIDRef.current = uuid_A`.
   - `setUser(null)`, `identityStore.clearActiveIdentity()`, `sessionReady = true`, `identityStore.setIdentityReady(false)`.
   - `queueMicrotask(resolveIdentity(1, uuid_A, ...))`. Resolver Supabase_A belum selesai (await berjalan). Generation Guard #1 akan memeriksa `currentGeneration`.
2. `handleLogin(email_B, password_B)` legacy dipanggil → `legacyGeneration = 1`, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 1` (tidak menyentuh `currentGeneration`), `await loginValidate(email_B, password_B)` berjalan. **Tidak menulis `temubalik_session`.**
3. Login legacy selesai → `legacyGenAtStart (1) === legacyGeneration (1)` → sama, dan `currentGenAtStart (1) === currentGeneration (1)` → sama.
   - `onSuccess(result)`: `activeSupabaseUUIDRef.current = uuid_A` (tidak null) → cek Konflik.
   - `findIdentityByLegacyId(result.user.id = legacyId_B)` → `null` (tidak ada mapping untuk legacyId_B).
   - `sameAccount = false` → **ditolak** karena Supabase session aktif (activeSupabaseUUIDRef = uuid_A) tanpa mapping.
   - Kembalikan `{ success: false, conflict: true, sessionActivated: false }`. Tidak ada `setUser`, tidak ada penulisan `temubalik_session`, tidak ada perubahan identityStore.
   - **`currentGeneration` tetap 1** — operasi legacy yang ditolak hanya menaikkan `legacyGeneration`, bukan `currentGeneration`. Resolver Supabase_A tidak terpengaruh.
4. Resolver Supabase_A selesai → Generation Guard #1: `capturedGeneration (1) === currentGeneration (1)` → sama, lanjutkan. Setelah `await syncIdentityAfterSupabaseLogin()`: Generation Guard #2: `capturedGeneration (1) === currentGeneration (1)` → sama, tidak dibuang.
   - `identityMap = getStoredIdentityMap()` → tidak ada entri untuk uuid_A → `legacyId = null`.
   - `identityStore.setActiveIdentity(uuid_A, null)` → `uuid = uuid_A`, `legacyId = null`, `activeUserIds = [uuid_A]`.
   - `identityStore.setIdentityReady(true)`.
   - `setUser({ id: uuid_A, nama, email, ... })` → `user` = Supabase user A.

**Perubahan generation:** `currentGeneration` 0 → 1 (SIGNED_IN, tidak berubah oleh login legacy). `legacyGeneration` 0 → 1 (login legacy).

**Nilai user:** Supabase user A (`{ id: uuid_A, ... }`). Login legacy B ditolak, tidak menimpa user.

**UUID Supabase aktif:** `uuid_A` (activeSupabaseUUIDRef tetap uuid_A, resolver tidak dibuang).

**identityStore.uuid:** `uuid_A` (diatur oleh resolver A yang berhasil).

**identityStore.legacyId:** `null` (tidak ada mapping).

**activeUserIds:** `[uuid_A]`.

**sessionReady:** `true` (ditentukan oleh SIGNED_IN).

**identityReady:** `true` (resolver A selesai dan diterapkan).

**Resolver yang masih berjalan/dijadwalkan:** Resolver Supabase_A selesai dan diterapkan (tidak dibuang).

**Hasil akhir:** Login legacy B ditolak karena Supabase aktif tanpa mapping. Resolver Supabase_A **tidak dibuang** karena `currentGeneration` tidak berubah saat legacy B ditolak (hanya `legacyGeneration` yang berubah). Resolver A selesai, `identityStore A` siap (`identityReady = true`, `user` = Supabase user A). Tidak ada hasil stale yang menimpa akun aktif.

---

## 5. DETAIL SKENÁRIO 11–14

### Skenario 11 — Login legacy lama selesai setelah SIGNED_IN Supabase baru (alur dua tahap)

**Kondisi awal:** Standar baseline. `currentGeneration = 0`, `legacyGeneration = 0`.

**Simulasi state berurutan:**
1. `handleLogin(email, password)` legacy dipanggil → `legacyGeneration = 1`, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`, `await loginValidate(email, password)` berjalan (lama). **Tidak menulis `temubalik_session`.**
2. `onAuthStateChange('SIGNED_IN', supabaseUser)` → `currentGeneration = 1`, `capturedGeneration = 1`.
   - `activeSupabaseUUIDRef.current = uuid`.
   - `setUser(null)`, `identityStore.clearActiveIdentity()`, `sessionReady = true`, `identityStore.setIdentityReady(false)`.
   - `queueMicrotask(resolveIdentity(1, uuid, ...))`.
3. Resolver Supabase selesai → Generation Guard #1: `1 === 1` (sama), lanjutkan. Setelah `await`: Generation Guard #2: `1 === 1` → sama.
   - `identityStore.setActiveIdentity(uuid, legacyId)` → `uuid = uuid`, `legacyId = legacyId`, `activeUserIds = [uuid, legacyId]`.
   - `identityStore.setIdentityReady(true)`.
   - `setUser({ id: uuid, ... })` → `user` = Supabase user.
4. Login legacy lama selesai → Guarded handler: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, TETAPI `currentGenAtStart (0) !== currentGeneration (1)` → **onStale dipanggil** (event Supabase baru telah mendahului).
   - **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama (jika ada) tetap utuh di storage.
   - Tidak ada `setUser`, tidak ada perubahan identityStore.

**Perubahan generation:** `currentGeneration` 0 → 1 (SIGNED_IN Supabase). `legacyGeneration` 0 → 1 (login legacy).

**Nilai user:** Tidak di-overwrite oleh login legacy lama. `user` = Supabase user (dari resolver).

**UUID Supabase aktif:** `uuid`.

**identityStore.uuid:** `uuid`.

**identityStore.legacyId:** `legacyId` (dari mapping resolver Supabase).

**activeUserIds:** `[uuid, legacyId]`.

**sessionReady:** `true`.

**identityReady:** `true`.

**Storage:** `temubalik_session` tidak ditulis oleh login legacy lama (stale). Sesi legacy lama tetap utuh (jika ada).

**Resolver yang masih berjalan/dijadwalkan:** Selesai.

**Hasil akhir:** Login legacy lama dibuang karena event Supabase baru (`currentGeneration` berubah dari 0 ke 1 selama legacy login masih pending) — `currentGenAtStart` snapshot mendeteksi preempti. SIGNED_IN Supabase baru tetap berlaku dengan identitas yang benar. `user` dan identityStore selaras ke Supabase (uuid). Sesi legacy lama tetap utuh, tidak diganti.

---

### Skenario 12 — Register legacy lama selesai setelah auth event Supabase baru (alur dua tahap)

**Kondisi awal:** Standar baseline. `currentGeneration = 0`, `legacyGeneration = 0`.

**Simulasi state berurutan:**
1. `handleRegister(...)` legacy dipanggil → `legacyGeneration = 1`, `legacyGenAtStart = 1`, `currentGenAtStart = currentGeneration = 0`, `await registerValidate(...)` berjalan (lama). **Akun legacy dibuat di `temubalik_users`, `temubalik_session` TIDAK ditulis.**
2. `onAuthStateChange('SIGNED_IN', supabaseUser)` → `currentGeneration = 1`, `capturedGeneration = 1`.
   - `activeSupabaseUUIDRef.current = uuid`.
   - Resolver dijadwalkan.
3. Resolver Supabase selesai → Generation Guard #1: `1 === 1` (sama), lanjutkan. Setelah `await`: Generation Guard #2: `1 === 1` → sama.
   - `identityStore.setActiveIdentity(uuid, legacyId)`, `identityStore.setIdentityReady(true)`, `activeUserIds = [uuid, legacyId]`, `setUser({ id: uuid, ... })`.
4. Register legacy lama selesai → Guarded handler: `legacyGenAtStart (1) === legacyGeneration (1)` → sama, TETAPI `currentGenAtStart (0) !== currentGeneration (1)` → **onStale dipanggil** (event Supabase baru telah mendahului).
   - Akun legacy **telah dibuat** di `temubalik_users` oleh `registerValidate` — efek samping yang tidak dapat dibatalkan.
   - **Tidak ada penulisan `temubalik_session`.** Sesi tidak diaktivasi.
   - Tidak ada `setUser`, tidak ada pembaruan `identityStore`.

**Perubahan generation:** `currentGeneration` 0 → 1 (SIGNED_IN Supabase). `legacyGeneration` 0 → 1 (register legacy).

**Nilai user:** Tidak di-overwrite oleh register legacy lama. `user` = Supabase user.

**UUID Supabase aktif:** `uuid`.

**identityStore.uuid:** `uuid`.

**identityStore.legacyId:** `legacyId` (dari mapping resolver Supabase).

**activeUserIds:** `[uuid, legacyId]`.

**sessionReady:** `true`.

**identityReady:** `true`.

**Storage:** `temubalik_users` berisi akun legacy lama yang baru dibuat. `temubalik_session` tidak ditulis oleh register lama (stale).

**Resolver yang masih berjalan/dijadwalkan:** Selesai.

**Hasil akhir:** Register legacy lama dibuang karena event Supabase baru. Akun telah dibuat di storage tetapi sesi tidak diaktivasi. Auth event Supabase baru tetap berlaku. **Tidak ada rollback otomatis** untuk akun yang sudah dibuat.

---

### Skenario 13 — Logout legacy saat resolver Supabase sedang berjalan (resolver TIDAK dibatalkan)

**Kondisi awal:** Standar baseline. `currentGeneration = 0`, `legacyGeneration = 0`.

**Simulasi state berurutan:**
1. `onAuthStateChange('SIGNED_IN', supabaseUser)` → `currentGeneration = 1`, `capturedGeneration = 1`.
   - `activeSupabaseUUIDRef.current = uuid`.
   - `setUser(null)`, `identityStore.clearActiveIdentity()`, `sessionReady = true`, `identityStore.setIdentityReady(false)`.
   - `queueMicrotask(resolveIdentity(1, uuid, ...))`. Resolver Supabase berjalan (await syncIdentityAfterSupabaseLogin).
2. `handleLogoutLegacy()` dipanggil → `legacyGeneration = 1` (tidak menyentuh `currentGeneration`).
   - Karena `activeSupabaseUUIDRef.current = uuid` (Supabase aktif), `handleLogoutLegacy` **hanya** `logout()` (hapus `temubalik_session`; dalam skenario ini tidak ada sesi legacy, jadi no-op) dan **tidak** menyentuh `user`, `sessionReady`, `activeSupabaseUUIDRef`, atau `identityStore` Supabase.
3. Resolver Supabase selesai → Generation Guard #1: `capturedGeneration (1) === currentGeneration (1)` → sama, lanjutkan. Setelah `await`: Generation Guard #2: `1 === 1` → sama, tidak dibuang.
   - `identityStore.setActiveIdentity(uuid, legacyId)` → `uuid = uuid`, `legacyId = legacyId`, `activeUserIds = [uuid, legacyId]`.
   - `identityStore.setIdentityReady(true)`.
   - `setUser({ id: uuid, ... })` → `user` = Supabase user.

**Perubahan generation:** `currentGeneration` 0 → 1 (SIGNED_IN, tidak berubah oleh legacy logout). `legacyGeneration` 0 → 1 (logout legacy).

**Nilai user:** Supabase user (`{ id: uuid, ... }`). Legacy logout tidak mengosongkan user Supabase.

**UUID Supabase aktif:** `uuid` (activeSupabaseUUIDRef tetap uuid, tidak dibersihkan oleh legacy logout).

**identityStore.uuid:** `uuid` (diatur oleh resolver yang berhasil).

**identityStore.legacyId:** `legacyId` (dari mapping resolver Supabase).

**activeUserIds:** `[uuid, legacyId]`.

**sessionReady:** `true` (tidak berubah oleh legacy logout).

**identityReady:** `true` (resolver selesai dan diterapkan).

**Resolver yang masih berjalan/dijadwalkan:** Resolver Supabase selesai dan diterapkan (tidak dibuang karena `currentGeneration` tidak berubah).

**Hasil akhir:** Logout legacy saat Supabase aktif **tidak membatalkan** resolver Supabase yang sedang berjalan dan **tidak menghapus** identitas Supabase. `activeSupabaseUUIDRef`, `sessionReady`, `user`, dan `identityStore` Supabase tetap utuh. Hanya `temubalik_session` yang dihapus oleh `logout()`.

---

### Skenario 14 — TOKEN_REFRESHED tidak mengubah state

**Kondisi awal:** Sesi Supabase aktif (`uuid` aktif, `identityStore` = `[uuid]`, `identityReady = true`, `sessionReady = true`, generation = 0, `activeSupabaseUUIDRef.current = uuid`, `user` = Supabase user).

**Simulasi state berurutan:**
1. Supabase mengirim `TOKEN_REFRESHED` (token diakses diperbarui, UUID tidak berubah).
2. `onAuthStateChange('TOKEN_REFRESHED', supabaseUser)` dipanggil.
3. `TOKEN_REFRESHED` tidak ada dalam `ALLOWED_EVENTS` → **return segera**. Tidak menaikkan `currentGeneration`, tidak mengosongkan identitas, tidak mengubah `identityReady`, tidak menjadwalkan resolver.

**Perubahan generation:** 0 (tidak berubah).

**Nilai user:** Tidak berubah (Supabase user).

**UUID Supabase aktif:** `uuid` (tidak berubah).

**identityStore.uuid:** `uuid` (tidak berubah).

**identityStore.legacyId:** Tidak berubah.

**activeUserIds:** `[uuid]` (tidak berubah).

**sessionReady:** `true` (tidak berubah).

**identityReady:** `true` (tidak berubah).

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Tidak ada perubahan state apa pun. Token refresh tidak memicu resolusi ulang identitas.

---

### Skenario 15 — Legacy logout saat Supabase aktif (identitas Supabase preserved)

**Kondisi awal:** Dual session: Supabase aktif sebagai akun A (`uuid_A`) + legacy session tersimpan sebagai akun yang sama (`legacyId_A` di `temubalik_session`, dengan mapping valid ke `uuid_A`). `identityStore` = `[uuid_A, legacyId_A]`, `identityReady = true`, `sessionReady = true`, `currentGeneration = 0`, `legacyGeneration = 0`, `activeSupabaseUUIDRef.current = uuid_A`, `user` = Supabase user A.

**Catatan konsistensi:** `legacyId_A` (bukan `legacyId_B`) digunakan karena kebijakan konflik akun melarang mempertahankan legacyId milik akun berbeda tanpa mapping valid dalam `identityStore` saat Supabase A aktif. Jika legacy session sebenarnya milik akun B berbeda, `legacyId_B` tidak boleh ada dalam `identityStore` saat ini — hanya `temubalik_session` yang mungkin menyimpan referensi ke B, tetapi bukan sebagai identitas aktif.

**Simulasi state berurutan:**
1. `handleLogoutLegacy()` dipanggil (legacy logout murni — **tidak** memanggil `logoutSupabase()`).
2. `legacyGeneration = 1` (tidak menyentuh `currentGeneration`).
3. `logout()` (sync, hapus `temubalik_session`) → sesi legacy dihapus dari storage.
4. Karena `activeSupabaseUUIDRef.current = uuid_A` (tidak null, Supabase aktif):
   - `user` **dipertahankan** = Supabase user A (tidak dipanggil `setUser(null)`).
   - `sessionReady` **dipertahankan** = `true`.
   - `activeSupabaseUUIDRef.current` **dipertahankan** = `uuid_A` (tidak di-set null).
   - `identityStore.uuid` **dipertahankan** = `uuid_A` (tidak dipanggil `clearActiveIdentity()`).
   - `identityStore.legacyId` **dipertahankan** = `legacyId_A` (identitas Supabase A tidak rusak).
   - `identityReady` **dipertahankan** = `true`.
5. `legacyGeneration = 2`.

**Perubahan generation:** `currentGeneration` tetap 0 (tidak ada event Supabase). `legacyGeneration` 0 → 1 → 2.

**Nilai user:** Supabase user A (tidak dikosongkan).

**UUID Supabase aktif:** `uuid_A`.

**identityStore.uuid:** `uuid_A`.

**identityStore.legacyId:** `legacyId_A`.

**activeUserIds:** `[uuid_A, legacyId_A]` (tidak berubah — hanya identitas yang terverifikasi untuk akun aktif A).

**sessionReady:** `true`.

**identityReady:** `true`.

**Resolver yang masih berjalan/dijadwalkan:** Tidak ada.

**Hasil akhir:** Legacy logout hanya menghapus `temubalik_session`. Identitas Supabase A utuh — `activeSupabaseUUIDRef`, `sessionReady`, `user`, dan `identityStore` Supabase tidak diubah. `activeUserIds` hanya berisi `[uuid_A, legacyId_A]` (identitas yang sah untuk akun aktif A), tidak mempertahankan ID akun berbeda atau tidak terverifikasi.

---

## 6. SILANG PEMERIKSAAN (CROSS-CHECK) PSEUDOCODE ↔ SKENÁRIO

| Skenario | Generation capture sebelum await? | Cek generation setelah await? | Jika generation berubah → buang hasil? | `user` dan identityStore selaras? | `identityReady` tidak tertahan false tanpa pemulihan? |
|----------|-----------------------------------|-------------------------------|----------------------------------------|-----------------------------------|------------------------------------------------------|
| 1 | Ya (legacyGen 1) | Ya (1 === 1) | N/A | Ya (legacy-only) | Ya (true) |
| 2 | Ya (legacyGen 1) | Ya (1 === 1) | N/A | Ya (legacy-only) | Ya (true) |
| 3 | Ya (legacyGen 1) | N/A (sinkron) | N/A | Ya (kosong) | Ya (false, setelah cleanup) |
| 4 | Ya (currentGen 1) | Ya (1 === 1) | N/A | Ya (Supabase) | Ya (true) |
| 5 | Ya (currentGen 1) | Ya (1 === 1) | N/A | Ya (kosong) | Ya (false) |
| 6 | Ya (legacyGen 1) | Ya (1 === 1) | N/A | Ya (gabungan [uuid_A, legacyId_A], mapping valid) | Ya (true) |
| 7 | Ya (legacyGen 1) | Ya (1 === 1) | N/A | Ya (ditolak, tetap A) | Ya (true, tidak berubah) |
| 8 | Ya (legacyGen 1) | Ya (1 === 1) | N/A | Ya (ditolak, tetap A) | Ya (true, tidak berubah) |
| 9 | Ya (currentGen 1) | Ya (1 !== 2 → stale) | Ya (SIGNED_OUT + Policy A membersihkan dulu) | Ya (Policy A: legacy dipulihkan) | Ya (Policy A: true jika legacy valid) |
| 10 | currentGen 1 (SIGNED_IN) / legacyGen 1 (login ditolak) | Ya (1 === 1 currentGen) | Tidak (resolver 1 === 1, tidak dibuang) | Ya (Supabase A siap) | Ya (true, resolver A selesai) |
| 11 | legacyGen 1 (login lama) / currentGen 1 (SIGNED_IN) | currentGen: 0 !== 1 → onStale | Ya (login lama buang via currentGen preempti) | Ya (Supabase) | Ya (true) |
| 12 | legacyGen 1 (register lama) / currentGen 1 (SIGNED_IN) | currentGen: 0 !== 1 → onStale | Ya (register lama buang via currentGen preempti) | Ya (Supabase) | Ya (true) |
| 13 | currentGen 1 (SIGNED_IN) / legacyGen 1 (logout legacy) | Ya (1 === 1 currentGen) | Tidak (resolver 1 === 1, tidak dibuang) | Ya (Supabase preserved) | Ya (true) |
| 14 | N/A (tidak ada operasi async) | N/A | N/A | Ya (tidak berubah) | Ya (true, tidak berubah) |
| 15 | currentGen 0 (tidak berubah) / legacyGen 1 (logout legacy) | N/A (sinkron) | N/A | Ya (Supabase A preserved, legacyId_A terverifikasi) | Ya (true) |

**Kesimpulan silang pemeriksaan:** Tidak ada skenario yang menghasilkan `user` berbeda akun dengan `identityStore` yang menunjuk ke akun lain. Semua operasi asynchronous dilindungi Generation Guard. Logout konsisten menurut ketiga jenis (legacy / Supabase / seluruh sesi). `identityReady` tidak tertahan `false` secara permanen tanpa jalur pemulihan. Operasi legacy yang ditolak (konflik) menaikkan `legacyGeneration` tetapi **tidak** `currentGeneration`, sehingga resolver Supabase yang masih valid tidak dibuang (skenario 10). Event Supabase yang lebih baru mendahului operasi legacy yang masih pending melalui snapshot `currentGenAtStart` (skenario 11, 12).

**Catatan efek samping penyimpanan (alur dua tahap):**
- Skenario 7: login akun B ditolak pada tahap konflik. **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama tetap utuh di storage.
- Skenario 8: register akun berbeda ditolak pada tahap konflik. Akun telah dibuat di `temubalik_users` oleh `registerValidate`, tetapi **tidak ada penulisan `temubalik_session`** dan tidak ada pembaruan `identityStore`.
- Skenario 11: login legacy lama stale. **Tidak ada penulisan `temubalik_session`.** Sesi legacy lama tetap utuh di storage.
- Skenario 12: register legacy lama stale. Akun telah dibuat di `temubalik_users`, tetapi **tidak ada penulisan `temubalik_session`** dan tidak ada pembaruan `identityStore`.
- Efek samping penyimpanan dari `login()`/`register()` asli (menulis sebelum pemeriksaan konflik) tetap merupakan risiko desain (lihat risiko 8 dan 9 di pseudocode Section 17). Alur dua tahap dengan `loginValidate`/`registerValidate` adalah solusi yang diusulkan, belum diimplementasikan.

**Kepatuhan terhadap batasan revisi 3:**
- Skenario 3 tidak menjalankan `logoutSupabase()` (legacy logout murni).
- Skenario 5 memanggil `identityStore.clearActiveIdentity()` → `uuid = null`, `legacyId = null`, `activeUserIds = []`.
- Skenario 6 mengizinkan akun sama dengan mapping valid; identityStore tetap gabungan `[uuid_A, legacyId_A]` (bukan legacy-only), activeSupabaseUUIDRef tetap `uuid_A`.
- Skenario 7 menolak akun berbeda pada tahap konflik, tidak menulis `temubalik_session`, sesi legacy lama tetap utuh.
- Skenario 9 sesuai kebijakan logout (Policy A): handleLogoutSupabase tidak memanggil logout(), SIGNED_OUT handler memulihkan legacy session via getSession().
- Skenario 10: rejected legacy login tidak membatalkan resolver Supabase A (generasi terpisah). Resolver A selesai, identityReady = true.
- Skenario 11, 12: event Supabase baru mendahului legacy/register lama via `currentGenAtStart` snapshot. Sesi tidak diaktivasi ketika stale.
- Skenario 13: legacy logout saat resolver berjalan tidak membatalkan resolver (legacyGeneration terpisah).
- Skenario 15: legacy logout saat Supabase aktif hanya hapus `temubalik_session`; pertahankan `activeSupabaseUUIDRef`, `sessionReady`, `user`, `identityStore` Supabase; `activeUserIds` hanya `[uuid_A, legacyId_A]` (identitas terverifikasi, bukan ID akun berbeda).
- `activeSupabaseUUIDRef` digunakan untuk pemeriksaan konflik, bukan `identityStore.uuid` saat resolver pending.
- `user` diisi secara eksplisit untuk Supabase user (skenario 4, 11, 12, 13, 15).
- `USER_UPDATED` tidak di-deduplikasi.
- Tidak ada hasil yang ditulis yang tidak dapat dihasilkan oleh pseudocode dua tahap.

Audit skenario selesai.
