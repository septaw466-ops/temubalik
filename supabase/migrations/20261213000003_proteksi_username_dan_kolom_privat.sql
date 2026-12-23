-- ============================================================================
-- Migration 2A dan 2B: Proteksi username dan kolom privat (Tahap 3A)
-- Deskripsi: Fungsi akses username, perlindungan kolom privat claims dan
--            reports, serta cabut hak akses fungsi kontak lama.
--            Tidak mengubah migration lama, tidak menghapus data, tidak
--            mengubah RLS, dan tidak menambahkan migration username ulang.
-- ============================================================================

-- ============================================================================
-- Bagian A: Fungsi identitas (Migrasi 2A)
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Fungsi get_report_owner_username(uuid)
--    Hanya mengembalikan username pemilik laporan.
--    Dapat dipanggil oleh anon dan authenticated.
-- ------------------------------------------------------------
create or replace function public.get_report_owner_username(
  p_report_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_username text;
begin
  select user_id into v_owner_id
  from public.reports
  where id = p_report_id;

  if not found then
    return null;
  end if;

  select username into v_username
  from public.profiles
  where id = v_owner_id
    and username is not null
    and trim(username) <> '';

  return v_username;
end;
$$;

revoke all on function public.get_report_owner_username(uuid) from public;
revoke all on function public.get_report_owner_username(uuid) from anon;
revoke all on function public.get_report_owner_username(uuid) from authenticated;
grant execute on function public.get_report_owner_username(uuid) to anon;
grant execute on function public.get_report_owner_username(uuid) to authenticated;

-- ------------------------------------------------------------
-- 2. Fungsi get_claimer_username(uuid)
--    Hanya mengembalikan username pengklaim.
--    Hanya dapat dipanggil oleh authenticated.
--    Memverifikasi pemanggil adalah claimer atau pemilik laporan.
-- ------------------------------------------------------------
create or replace function public.get_claimer_username(
  p_claim_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimer_id uuid;
  v_report_id uuid;
  v_report_owner_id uuid;
  v_caller_id uuid := auth.uid();
  v_username text;
begin
  if v_caller_id is null then
    return null;
  end if;

  select claimer_id, report_id into v_claimer_id, v_report_id
  from public.claims
  where id = p_claim_id;

  if not found then
    return null;
  end if;

  select user_id into v_report_owner_id
  from public.reports
  where id = v_report_id;

  if not found then
    return null;
  end if;

  if v_caller_id <> v_claimer_id and v_caller_id <> v_report_owner_id then
    return null;
  end if;

  select username into v_username
  from public.profiles
  where id = v_claimer_id
    and username is not null
    and trim(username) <> '';

  return v_username;
end;
$$;

revoke all on function public.get_claimer_username(uuid) from public;
revoke all on function public.get_claimer_username(uuid) from anon;
revoke all on function public.get_claimer_username(uuid) from authenticated;
grant execute on function public.get_claimer_username(uuid) to authenticated;

-- ------------------------------------------------------------
-- 3. Cabut seluruh hak EXECITE get_report_owner_contact(uuid)
--    Fungsi tidak diubah, tidak di-drop.
-- ------------------------------------------------------------
revoke all on function public.get_report_owner_contact(uuid) from public;
revoke all on function public.get_report_owner_contact(uuid) from anon;
revoke all on function public.get_report_owner_contact(uuid) from authenticated;

-- ============================================================================
-- Bagian B: Perlindungan kolom privat (Migrasi 2B)
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Jadikan claimer_name dan claimer_email nullable
--    Data lama tetap tersimpan, tidak dihapus.
-- ------------------------------------------------------------
alter table public.claims
  alter column claimer_name drop not null;

alter table public.claims
  alter column claimer_email drop not null;

-- ------------------------------------------------------------
-- 2. Batasi SELECT pada claims
--    Cabut SELECT tabel, grant column-level hanya kolom aman.
-- ------------------------------------------------------------
revoke select on public.claims from public;
revoke select on public.claims from anon;
revoke select on public.claims from authenticated;

grant select (
  id,
  report_id,
  claimer_id,
  message,
  status,
  created_at,
  responded_at,
  response_message
) on public.claims to authenticated;

-- ------------------------------------------------------------
-- 3. Batasi INSERT pada claims
--    Cabut INSERT untuk claimer_name dan claimer_email.
--    INSERT untuk report_id, claimer_id, dan message tetap tersedia.
-- ------------------------------------------------------------
revoke insert (claimer_name, claimer_email) on public.claims from authenticated;

-- ------------------------------------------------------------
-- 4. Berikan hak UPDATE username pada profiles
--    RLS tetap dipertahankan.
-- ------------------------------------------------------------
grant update (username) on public.profiles to authenticated;

-- ------------------------------------------------------------
-- 5. Lindungi kolom reports.pelapor
--    Cabut SELECT tabel, grant column-level hanya kolom aman.
--    Hak INSERT dan UPDATE pada pelapor tetap dipertahankan.
-- ------------------------------------------------------------
revoke select on public.reports from public;
revoke select on public.reports from anon;
revoke select on public.reports from authenticated;

grant select (
  id,
  user_id,
  judul,
  deskripsi,
  lokasi,
  tanggal,
  status,
  kategori,
  foto_url,
  completed,
  created_at,
  updated_at
) on public.reports to anon;

grant select (
  id,
  user_id,
  judul,
  deskripsi,
  lokasi,
  tanggal,
  status,
  kategori,
  foto_url,
  completed,
  created_at,
  updated_at
) on public.reports to authenticated;

-- ============================================================================
-- Akhir migration 2A dan 2B
-- ============================================================================
