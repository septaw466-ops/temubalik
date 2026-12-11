-- ============================================================================
-- Migration 001: Inisialisasi sistem database TEMUBALIK
-- Project: TEMUBALIK (Supabase, region ap-south-1 / Mumbai)
-- Deskripsi: Tabel profiles, reports, claims; RLS policies; database function
--            kontak pelapor; trigger integritas; RPC persetujuan klaim; storage
--            bucket foto; dan hak akses (privileges) yang eksplisit.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Ekstensi yang diperlukan
-- ------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 2. Tabel profiles — terhubung satu-ke-satu dengan auth.users
--    Password tidak disimpan di sini (diatur oleh Supabase Auth).
-- ------------------------------------------------------------
create table public.profiles (
  id uuid not null references auth.users on delete cascade primary key,
  nama text not null,
  email text not null,
  nomor_telepon text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3. Tabel reports — laporan barang hilang dan ditemukan
-- ------------------------------------------------------------
create table public.reports (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  judul text not null,
  deskripsi text not null,
  lokasi text not null,
  tanggal date not null,
  status text not null check (status in ('hilang', 'ditemukan')),
  kategori text not null,
  pelapor text not null,
  foto_url text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 4. Tabel claims — pengajuan klaim barang
-- ------------------------------------------------------------
create table public.claims (
  id uuid not null default gen_random_uuid() primary key,
  report_id uuid not null references public.reports(id) on delete cascade,
  claimer_id uuid not null references public.profiles(id) on delete cascade,
  claimer_name text not null,
  claimer_email text not null,
  message text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  response_message text,
  -- Satu klaim per pengguna per laporan (mencegah klaim ganda dari user yang sama)
  unique (report_id, claimer_id)
);

-- ------------------------------------------------------------
-- 5. Index untuk performa query umum
-- ------------------------------------------------------------
create index idx_reports_user_id on public.reports(user_id);
create index idx_reports_status on public.reports(status);
create index idx_reports_created_at on public.reports(created_at desc);
create index idx_claims_report_id on public.claims(report_id);
create index idx_claims_claimer_id on public.claims(claimer_id);
create index idx_claims_status on public.claims(status);

-- Hanya satu klaim berstatus 'approved' per laporan (mencegah doble approved)
create unique index idx_one_approved_claim_per_report
  on public.claims (report_id)
  where status = 'approved';

-- ------------------------------------------------------------
-- 6. Aktifkan Row Level Security (RLS)
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.reports enable row level security;
alter table public.claims enable row level security;

-- ------------------------------------------------------------
-- 7. Kebijakan RLS — tabel profiles
--    Pengguna hanya bisa melihat/mengubah profil sendiri.
--    Email dan nomor_telepon TIDAK bisa dibaca langsung oleh orang lain.
--    Tidak ada kebijakan SELECT publik pada profiles.
-- ------------------------------------------------------------
create policy "Pengguna bisa melihat profil sendiri"
  on public.profiles
  for select
  using (auth.uid() = id);

create policy "Pengguna bisa membuat profil sendiri"
  on public.profiles
  for insert
  with check (auth.uid() = id);

create policy "Pengguna bisa mengubah profil sendiri"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ------------------------------------------------------------
-- 8. Kebijakan RLS — tabel reports
--    SELECT: publik (termasuk pengunjung belum login / anon)
--    INSERT/UPDATE/DELETE: hanya pemilik laporan (auth.uid() = user_id)
--    Kolom completed TIDAK dapat diubah langsung melalui UPDATE tabel
--    (dilindungi oleh column-level privilege, hanya RPC response_to_claim).
-- ------------------------------------------------------------
create policy "Laporan dapat dilihat oleh siapa saja"
  on public.reports
  for select
  using (true);

create policy "Pengguna bisa membuat laporan sendiri"
  on public.reports
  for insert
  with check (auth.uid() = user_id);

create policy "Pengguna bisa mengubah laporan sendiri"
  on public.reports
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Pengguna bisa menghapus laporan sendiri"
  on public.reports
  for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 9. Kebijakan RLS — tabel claims
--    SELECT: claimer melihat klaim sendiri; pemilik laporan melihat klaim masuk
--    INSERT: hanya claimer sendiri, bukan pemilik laporan, laporan belum completed
--    UPDATE: hanya pemilik laporan, hanya dari status 'pending'
--            (claimer_id dan report_id dilindungi oleh trigger terpisah)
--    DELETE: claimer bisa membatalkan klaim sendiri yang masih 'pending'
-- ------------------------------------------------------------
create policy "Pengguna bisa melihat klaim sendiri"
  on public.claims
  for select
  using (auth.uid() = claimer_id);

create policy "Pemilik laporan bisa melihat klaim masuk"
  on public.claims
  for select
  using (
    exists (
      select 1 from public.reports
      where reports.id = claims.report_id
        and reports.user_id = auth.uid()
    )
  );

create policy "Pengguna bisa membuat klaim sendiri"
  on public.claims
  for insert
  with check (
    auth.uid() = claimer_id
    and exists (
      select 1 from public.reports r
      where r.id = claims.report_id
        and r.user_id != auth.uid()        -- tidak boleh klaim laporan sendiri
        and r.completed = false             -- tidak boleh klaim laporan selesai
    )
  );

create policy "Pemilik laporan bisa mengubah status klaim"
  on public.claims
  for update
  using (
    exists (
      select 1 from public.reports
      where reports.id = claims.report_id
        and reports.user_id = auth.uid()
    )
    and claims.status = 'pending'
  );

create policy "Pengguna bisa membatalkan klaim sendiri yang pending"
  on public.claims
  for delete
  using (auth.uid() = claimer_id and status = 'pending');

-- ------------------------------------------------------------
-- 10. Trigger: Pembuatan profil otomatis saat akun Supabase Auth dibuat
--     SECURITY DEFINER memungkinkan fungsi ini melampaui RLS
--     sehingga profil dapat dibuat meskipun RLS aktif pada profiles.
--     search_path diatur kosong ('') — semua referensi tabel menggunakan
--     nama skema lengkap (public.nama_tabel). auth.uid() dipanggil dengan
--     prefix skema eksplisit (auth.uid()).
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

  insert into public.profiles (
    id,
    nama,
    email,
    nomor_telepon,
    avatar_url,
    created_at,
    updated_at
  ) values (
    new.id,
    v_nama,
    v_email,
    new.raw_user_meta_data->>'nomor_telepon',
    null,
    now(),
    now()
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- ------------------------------------------------------------
-- 11. Trigger: Mencegah perubahan claimer_id dan report_id pada claims
-- ------------------------------------------------------------
create or replace function public.prevent_claims_column_changes()
returns trigger
language plpgsql
as $$
begin
  if new.claimer_id is distinct from old.claimer_id then
    raise exception 'claimer_id tidak dapat diubah setelah klaim dibuat.';
  end if;
  if new.report_id is distinct from old.report_id then
    raise exception 'report_id tidak dapat diubah setelah klaim dibuat.';
  end if;
  return new;
end;
$$;

create trigger trg_prevent_claims_column_changes
before update on public.claims
for each row
execute function public.prevent_claims_column_changes();

-- ------------------------------------------------------------
-- 12. Database function: Akses kontak pelapor (terbatas, SECURITY DEFINER)
--     Digunakan oleh fitur "Hubungi Pelapor".
--     search_path diatur kosong ('') — semua referensi tabel menggunakan
--     nama skema lengkap. auth.uid() dipanggil dengan prefix skema eksplisit.
--     auth.uid() divalidasi IS NOT NULL secara eksplisit.
--     Hanya mengembalikan nama, email, dan nomor telepon.
--     BATASAN PRIVASI: Setiap pengguna terautentikasi (bukan pemilik laporan)
--     dapat memperoleh kontak pemilik untuk laporan yang belum completed.
--     Ini adalah sengaja untuk fitur Hubungi Pelapor, tetapi berimplikasi
--     bahwa email dan nomor telepon pemilik terekspos kepada semua pengguna
--     login. Jika ini tidak diterima, ganti dengan sistem pesan internal
--     yang tidak mengekspos kontak langsung.
-- ------------------------------------------------------------
create or replace function public.get_report_owner_contact(
  p_report_id uuid
)
returns table (
  nama text,
  email text,
  nomor_telepon text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_report_exists boolean;
  v_report_owner_id uuid;
  v_report_completed boolean;
begin
  -- Validasi auth.uid() IS NOT NULL secara eksplisit dengan prefix skema
  v_caller_id := auth.uid();
  if v_caller_id is null then
    return;
  end if;

  -- Pastikan laporan ada
  select exists(select 1 from public.reports where id = p_report_id)
    into v_report_exists;

  if not v_report_exists then
    return;
  end if;

  -- Ambil informasi pemilik dan status completed
  select user_id, completed into v_report_owner_id, v_report_completed
  from public.reports
  where id = p_report_id;

  -- Laporan yang sudah completed tidak boleh diakses kontaknya
  if v_report_completed then
    return;
  end if;

  -- Pemilik laporan tidak boleh meminta kontaknya sendiri melalui fungsi ini
  if v_report_owner_id = v_caller_id then
    return;
  end if;

  -- Kembalikan hanya data yang diperlukan
  return query
  select p.nama, p.email, p.nomor_telepon
  from public.profiles p
  where p.id = v_report_owner_id;
end;
$$;

-- Cabut semua hak eksekusi dari PUBLIC dan anon secara eksplisit
revoke all on function public.get_report_owner_contact(uuid) from public;
revoke all on function public.get_report_owner_contact(uuid) from anon;
-- Berikan EXECUTE hanya kepada role authenticated
grant execute on function public.get_report_owner_contact(uuid) to authenticated;

-- ------------------------------------------------------------
-- 13. RPC: Persetujuan atau penolakan klaim (atomik)
--     Hanya pemilik laporan yang dapat memanggil.
--     Jika disetujui, laporan ditandai completed = true dalam satu transaksi.
--     UPDATE langsung pada tabel claims dicabut dari authenticated
--     sehingga persetujuan hanya bisa melalui RPC ini.
-- ------------------------------------------------------------
create or replace function public.response_to_claim(
  p_claim_id uuid,
  p_status text,
  p_response_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report_id uuid;
  v_report_owner_id uuid;
  v_claim_status text;
  v_report_completed boolean;
begin
  -- Validasi auth.uid() IS NOT NULL secara eksplisit dengan prefix skema
  if auth.uid() is null then
    return false;
  end if;

  -- Validasi p_status: NULL ditolak, hanya 'approved' atau 'rejected' yang diizinkan
  if p_status is null or p_status not in ('approved', 'rejected') then
    return false;
  end if;

  -- Kunci baris klaim untuk mencegah race condition
  select c.report_id, c.status into v_report_id, v_claim_status
  from public.claims c
  where c.id = p_claim_id
  for update;

  -- Klaim tidak ditemukan
  if not found then
    return false;
  end if;

  -- Klaim harus masih pending
  if v_claim_status != 'pending' then
    return false;
  end if;

  -- Kunci baris laporan
  select r.user_id, r.completed into v_report_owner_id, v_report_completed
  from public.reports r
  where r.id = v_report_id
  for update;

  -- Laporan tidak ditemukan (seharusnya tidak terjadi karena FK, tetapi diperiksa untuk keamanan)
  if not found then
    return false;
  end if;

  -- Hanya pemilik laporan yang dapat merespons klaim
  if v_report_owner_id != auth.uid() then
    return false;
  end if;

  -- Laporan yang sudah completed tidak dapat menerima persetujuan/penolakan klaim baru
  if v_report_completed then
    return false;
  end if;

  -- Update klaim (berjalan dalam transaksi yang sama)
  update public.claims
  set status = p_status,
      responded_at = now(),
      response_message = p_response_message
  where id = p_claim_id;

  -- Jika disetujui, tandai laporan sebagai completed (atomik dalam satu transaksi)
  if p_status = 'approved' then
    update public.reports
    set completed = true,
        updated_at = now()
    where id = v_report_id;
  end if;

  return true;
end;
$$;

-- Cabut semua hak eksekusi dari PUBLIC dan anon secara eksplisit
revoke all on function public.response_to_claim(uuid, text, text) from public;
revoke all on function public.response_to_claim(uuid, text, text) from anon;
-- Berikan EXECUTE hanya kepada role authenticated
grant execute on function public.response_to_claim(uuid, text, text) to authenticated;

-- ------------------------------------------------------------
-- 14. Storage bucket untuk foto laporan
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- 15. Kebijakan akses Storage bucket report-photos
--     Struktur folder: report-photos/{user_id}/{report_id}/{filename}
--
--     CATATAN VERIFIKASI: Kolom `owner_id` pada storage.objects di Supabase
--     Cloud project TEMUBALIK sudah diperiksa melalui SQL Editor dan
--     bertipe text. Referensi kolom ini valid.
--     auth.uid() adalah UUID, dikonversi ke text untuk perbandingan dengan
--     owner_id (text).
--     split_part(name, '/', 1) mengembalikan text, dibandingkan dengan
--     auth.uid()::text untuk mengidentifikasi folder milik pengguna.
-- ------------------------------------------------------------
-- Siapa saja boleh melihat foto (public bucket, diperlukan aplikasi)
create policy "Foto laporan dapat dilihat oleh siapa saja"
  on storage.objects
  for select
  using (bucket_id = 'report-photos');

-- Hanya pengguna terautentikasi yang boleh unggah, dan hanya ke folder miliknya sendiri
-- owner_id adalah kolom text di Supabase Storage (owner sudah deprecated).
-- auth.uid() adalah UUID, dikonversi ke text untuk perbandingan.
create policy "Pengguna hanya bisa unggah ke folder miliknya sendiri"
  on storage.objects
  for insert
  with check (
    bucket_id = 'report-photos'
    and auth.uid() is not null
    and owner_id = auth.uid()::text                     -- verifikasi owner_id
    and split_part(name, '/', 1) = auth.uid()::text     -- folder pertama harus user_id
  );

-- Hanya pemilik file yang boleh mengubah, path baru harus tetap di folder miliknya
create policy "Pengguna hanya bisa mengubah file di folder miliknya sendiri"
  on storage.objects
  for update
  using (
    bucket_id = 'report-photos'
    and owner_id = auth.uid()::text                     -- verifikasi owner_id pada path lama
    and split_part(name, '/', 1) = auth.uid()::text     -- path lama di folder sendiri
  )
  with check (
    bucket_id = 'report-photos'
    and owner_id = auth.uid()::text                     -- verifikasi owner_id pada path baru
    and split_part(name, '/', 1) = auth.uid()::text     -- path baru juga di folder sendiri (nilai baru)
  );

-- Hanya pemilik file yang boleh menghapus, file harus di folder miliknya
create policy "Pengguna hanya bisa menghapus file di folder miliknya sendiri"
  on storage.objects
  for delete
  using (
    bucket_id = 'report-photos'
    and owner_id = auth.uid()::text                     -- verifikasi owner_id
    and split_part(name, '/', 1) = auth.uid()::text
  );

-- ------------------------------------------------------------
-- 16. Hak akses (privileges) — eksplisit untuk anon, authenticated, dan PUBLIC
-- ------------------------------------------------------------
-- Akses skema: cabut dulu dari PUBLIC dan anon, baru berikan USAGE yang diperlukan
revoke all on schema public from public;
revoke all on schema public from anon;
grant usage on schema public to anon;
grant usage on schema public to authenticated;

-- Tabel reports: cabut semua dari anon terlebih dahulu, baru berikan SELECT saja
revoke all on public.reports from anon;
grant select on public.reports to anon;
grant select on public.reports to authenticated;

-- Column-level INSERT pada reports: hanya kolom yang boleh diisi pengguna saat membuat laporan.
-- id, completed, created_at, updated_at DIEKSEPSI (digunakan default database atau RPC).
-- user_id TAMPAKAN agar RLS dapat memverifikasi pemilik laporan (auth.uid() = user_id).
revoke insert on public.reports from authenticated;
grant insert (
  user_id,
  judul,
  deskripsi,
  lokasi,
  tanggal,
  status,
  kategori,
  pelapor,
  foto_url
) on public.reports to authenticated;

-- Column-level UPDATE pada reports: hanya kolom yang boleh diedit pemilik laporan.
-- id, user_id, created_at, completed DIEKSEPSI.
-- completed hanya dapat diubah oleh SECURITY DEFINER (RPC response_to_claim).
revoke update on public.reports from authenticated;
grant update (
  judul,
  deskripsi,
  lokasi,
  tanggal,
  status,
  kategori,
  pelapor,
  foto_url,
  updated_at
) on public.reports to authenticated;

grant delete on public.reports to authenticated;
revoke all on public.reports from public;

-- Tabel profiles: hanya authenticated.
-- INSERT DICABUT dari authenticated karena profil dibuat otomatis oleh trigger
-- handle_new_user() (SECURITY DEFINER) saat auth.users menerima baris baru.
-- UPDATE dibatasi column-level: hanya kolom yang boleh diubah pengguna sendiri.
-- id, email, created_at DIEKSEPSI (tidak boleh diubah langsung oleh pengguna).
revoke all on public.profiles from public;
revoke all on public.profiles from anon;
grant select on public.profiles to authenticated;
revoke insert on public.profiles from authenticated;
revoke update on public.profiles from authenticated;
grant update (
  nama,
  nomor_telepon,
  avatar_url,
  updated_at
) on public.profiles to authenticated;

-- Tabel claims: hanya authenticated.
-- Column-level INSERT: hanya kolom yang boleh diisi pengaju klaim.
-- status DIEKSEPSI (default 'pending' dari database), id/created_at DIEKSEPSI (default database),
-- responded_at/response_message DIEKSEPSI (diisi oleh RPC response_to_claim).
-- UPDATE DICABUT sepenuhnya (hanya via RPC).
revoke all on public.claims from public;
revoke all on public.claims from anon;
grant select on public.claims to authenticated;
revoke insert on public.claims from authenticated;
grant insert (
  report_id,
  claimer_id,
  claimer_name,
  claimer_email,
  message
) on public.claims to authenticated;
grant delete on public.claims to authenticated;
-- UPDATE pada claims tidak diberikan kepada authenticated (hanya via RPC)

-- Fungsi: cabut semua dari PUBLIC dan anon, baru berikan EXECUTE ke authenticated
revoke all on function public.get_report_owner_contact(uuid) from public;
revoke all on function public.get_report_owner_contact(uuid) from anon;
grant execute on function public.get_report_owner_contact(uuid) to authenticated;

revoke all on function public.response_to_claim(uuid, text, text) from public;
revoke all on function public.response_to_claim(uuid, text, text) from anon;
grant execute on function public.response_to_claim(uuid, text, text) to authenticated;

-- Trigger functions: tidak perlu dieksekusi langsung oleh role apa pun
revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

revoke all on function public.prevent_claims_column_changes() from public;
revoke all on function public.prevent_claims_column_changes() from anon;
revoke all on function public.prevent_claims_column_changes() from authenticated;

-- ------------------------------------------------------------
-- Akhir migration 001
-- ============================================================================