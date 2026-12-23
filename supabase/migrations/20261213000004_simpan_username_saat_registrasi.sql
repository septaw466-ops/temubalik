-- ============================================================================
-- Migration 4A-DB: Simpan username saat registrasi melalui trigger handle_new_user()
-- Deskripsi: Memperbarui public.handle_new_user() untuk membaca username
--            dari raw_user_meta_data dan menyimpannya ke public.profiles.username.
--            Tidak mengubah constraint, unique index, RLS, privilege, atau trigger lain.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Perbarui fungsi handle_new_user() untuk menyimpan username
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nama text;
  v_email text;
  v_username text;
begin
  -- Tangani email kosong (metode autentikasi selain email, mis. phone)
  if new.email is null or trim(new.email) = '' then
    v_email := new.id::text || '@temubalik.placeholder';
  else
    v_email := new.email;
  end if;

  -- Tangani metadata nama yang kosong atau hanya spasi
  v_nama := coalesce(
    nullif(trim(new.raw_user_meta_data->>'nama', ''), ''),
    v_email
  );

  -- Tangani metadata username (tidak dibuat otomatis dari nama lengkap)
  v_username := lower(nullif(trim(new.raw_user_meta_data->>'username', ''), ''));

  insert into public.profiles (
    id,
    nama,
    email,
    nomor_telepon,
    avatar_url,
    username,
    created_at,
    updated_at
  ) values (
    new.id,
    v_nama,
    v_email,
    new.raw_user_meta_data->>'nomor_telepon',
    null,
    v_username,
    now(),
    now()
  );
  return new;
end;
$$;

-- ============================================================================
-- Akhir migration 4A-DB
-- ============================================================================
