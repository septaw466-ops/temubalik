-- ============================================================================
-- Migration: Tambah sistem username ke tabel profiles (Tahap 1A)
-- Deskripsi: Menambahkan kolom username nullable, unique index
--            case-insensitive, dan CHECK constraint untuk format.
--            handle_new_user() tidak diubah.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Tambah kolom username (nullable)
-- ------------------------------------------------------------
alter table public.profiles
  add column username text;

-- ------------------------------------------------------------
-- 2. Unique index case-insensitive pada username
--    Hanya berlaku untuk baris yang username-nya sudah diisi
--    dan bukan hanya spasi.
-- ------------------------------------------------------------
create unique index idx_profiles_username_unique
  on public.profiles (lower(username))
  where username is not null and trim(username) <> '';

-- ------------------------------------------------------------
-- 3. CHECK constraint untuk format dan normalisasi username
--    - NULL diperbolehkan (akun lama dan akun belum terverifikasi)
--    - Jika diisi: lowercase, tanpa spasi awal/akhir,
--      panjang 3–30 karakter, hanya [a-z0-9_-]
-- ------------------------------------------------------------
alter table public.profiles
  add constraint chk_username_format
  check (
    username is null
    or (
      username = lower(username)
      and username = trim(username)
      and username ~ '^[a-z0-9_-]{3,30}$'
    )
  );
