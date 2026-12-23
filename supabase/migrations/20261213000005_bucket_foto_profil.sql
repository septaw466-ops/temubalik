-- ============================================================================
-- Migration: Bucket Storage untuk Foto Profil
-- Deskripsi: Membuat bucket public profile-photos untuk menyimpan foto profil
--            pengguna. Pengguna hanya bisa mengelola file di folder miliknya
--            sendiri. Tidak mengubah bucket report-photos maupun kebijakan
--            Storage yang sudah ada.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Buat atau verifikasi bucket profile-photos sebagai public
--    file_size_limit: 2 MB (2097152 bytes)
--    allowed_mime_types: image/jpeg, image/png, image/webp
-- ------------------------------------------------------------
do $$
declare
  v_bucket record;
begin
  select id, name, public, file_size_limit, allowed_mime_types into v_bucket
  from storage.buckets
  where id = 'profile-photos';

  if not found then
    -- Bucket belum ada, buat baru
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'profile-photos',
      'profile-photos',
      true,
      2097152,
      ARRAY['image/jpeg', 'image/png', 'image/webp']
    );
  else
    -- Bucket sudah ada, verifikasi konfigurasi secara lengkap
    if v_bucket.name <> 'profile-photos' then
      raise exception 'Bucket dengan id profile-photos memiliki nama yang berbeda: %. Harap perbaiki sebelum migration diterapkan.', v_bucket.name;
    end if;

    if v_bucket.public is not true then
      raise exception 'Bucket profile-photos sudah ada tetapi public=false (id=%, name=%). Harap perbarui menjadi public=true.', v_bucket.id, v_bucket.name;
    end if;

    if v_bucket.file_size_limit <> 2097152 then
      raise exception 'Bucket profile-photos sudah ada tetapi file_size_limit=% (harus 2097152 / 2 MB).', v_bucket.file_size_limit;
    end if;

    if v_bucket.allowed_mime_types is null then
      raise exception 'Bucket profile-photos sudah ada tetapi allowed_mime_types=NULL (harus mencakup image/jpeg, image/png, image/webp).';
    end if;

    if not (
      v_bucket.allowed_mime_types @> ARRAY['image/jpeg', 'image/png', 'image/webp']
      and array_length(v_bucket.allowed_mime_types, 1) = 3
    ) then
      raise exception 'Bucket profile-photos sudah ada tetapi allowed_mime_types=% (harus tepat berisi image/jpeg, image/png, image/webp tanpa tipe tambahan atau yang hilang).', v_bucket.allowed_mime_types;
    end if;
  end if;
end $$;

-- ------------------------------------------------------------
-- 2. Kebijakan SELECT: siapa saja boleh melihat foto profil
--    Bucket publik, tidak membutuhkan autentikasi untuk membaca.
--    CREATE POLICY secara default menghasilkan PERMISSIVE, jadi
--    permissive = true adalah benar untuk SELECT publik.
-- ------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  select * into v_policy
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname = 'Foto profil dapat dilihat oleh siapa saja';

  if found then
    raise exception 'Policy "Foto profil dapat dilihat oleh siapa saja" sudah ada sebelum migration. Harap tinjau secara manual apakah definisinya aman sebelum melanjutkan.';
  end if;

  create policy "Foto profil dapat dilihat oleh siapa saja"
    on storage.objects
    for select
    using (bucket_id = 'profile-photos');
end $$;

-- ------------------------------------------------------------
-- 3. Kebijakan INSERT: hanya pengguna terautentikasi, hanya ke
--    folder miliknya sendiri (folder pertama harus UUID pengguna)
--    CREATE POLICY secara default menghasilkan PERMISSIVE, jadi
--    permissive = true adalah benar. Akses dibatasi melalui WITH CHECK.
-- ------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  select * into v_policy
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname = 'Pengguna hanya bisa unggah foto profil ke folder miliknya sendiri';

  if found then
    raise exception 'Policy "Pengguna hanya bisa unggah foto profil ke folder miliknya sendiri" sudah ada sebelum migration. Harap tinjau secara manual apakah definisinya aman sebelum melanjutkan.';
  end if;

  create policy "Pengguna hanya bisa unggah foto profil ke folder miliknya sendiri"
    on storage.objects
    for insert
    to authenticated
    with check (
      bucket_id = 'profile-photos'
      and auth.uid() is not null
      and owner_id = auth.uid()::text
      and split_part(name, '/', 1) = auth.uid()::text
    );
end $$;

-- ------------------------------------------------------------
-- 4. Kebijakan UPDATE: hanya pemilik file lama, dan folder tujuan
--    juga harus miliknya. Mencegah pemindahan file orang lain
--    atau penggantian file milik orang lain.
--    CREATE POLICY secara default menghasilkan PERMISSIVE, jadi
--    permissive = true adalah benar. Akses dibatasi melalui USING dan WITH CHECK.
-- ------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  select * into v_policy
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname = 'Pengguna hanya bisa mengubah foto profil di folder miliknya sendiri';

  if found then
    raise exception 'Policy "Pengguna hanya bisa mengubah foto profil di folder miliknya sendiri" sudah ada sebelum migration. Harap tinjau secara manual apakah definisinya aman sebelum melanjutkan.';
  end if;

  create policy "Pengguna hanya bisa mengubah foto profil di folder miliknya sendiri"
    on storage.objects
    for update
    to authenticated
    using (
      bucket_id = 'profile-photos'
      and auth.uid() is not null
      and owner_id = auth.uid()::text
      and split_part(name, '/', 1) = auth.uid()::text
    )
    with check (
      bucket_id = 'profile-photos'
      and auth.uid() is not null
      and owner_id = auth.uid()::text
      and split_part(name, '/', 1) = auth.uid()::text
    );
end $$;

-- ------------------------------------------------------------
-- 5. Kebijakan DELETE: hanya pemilik file di folder miliknya
--    CREATE POLICY secara default menghasilkan PERMISSIVE, jadi
--    permissive = true adalah benar. Akses dibatasi melalui USING.
-- ------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  select * into v_policy
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname = 'Pengguna hanya bisa menghapus foto profil di folder miliknya sendiri';

  if found then
    raise exception 'Policy "Pengguna hanya bisa menghapus foto profil di folder miliknya sendiri" sudah ada sebelum migration. Harap tinjau secara manual apakah definisinya aman sebelum melanjutkan.';
  end if;

  create policy "Pengguna hanya bisa menghapus foto profil di folder miliknya sendiri"
    on storage.objects
    for delete
    to authenticated
    using (
      bucket_id = 'profile-photos'
      and auth.uid() is not null
      and owner_id = auth.uid()::text
      and split_part(name, '/', 1) = auth.uid()::text
    );
end $$;

-- ------------------------------------------------------------
-- 6. Audit: Periksa apakah ada policy INSERT/UPDATE/DELETE lain
--    pada storage.objects yang memberikan izin luas (permissive)
--    atau berlaku untuk semua role (authenticated dan anon)
--    yang TERDAPATI bucket profile-photos (bukan report-photos).
--    Jika ditemukan, hentikan migration dan laporkan sebagai blocker.
-- ------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  -- Audit semua policy INSERT/UPDATE/DELETE pada storage.objects.
  -- Section 6 dijalankan setelah Sections 3, 4, dan 5.
  -- Tiga policy yang dilewati adalah policy INSERT, UPDATE, dan DELETE
  -- yang dibuat oleh migration foto profil pada section-section tersebut.
  --
  -- Tiga policy report-photos berikut juga dilewati karena definisinya
  -- telah diperiksa pada migration lokal
  -- supabase/migrations/20261206000001_ini_sistem_database_awal.sql dan
  -- terbukti hanya membatasi akses pada bucket report-photos dengan
  -- auth.uid() serta pemeriksaan folder/path.
  --
  -- Pengecualian berdasarkan nama mengasumsikan definisi policy yang sudah
  -- ada di database masih sesuai dengan migration lokal. Jika ada perubahan
  -- manual atau schema drift, pemeriksaan database tetap diperlukan.
  --
  -- Setiap policy selain enam itu — termasuk policy lain yang belum diketahui —
  -- dianggap belum terverifikasi dan menjadi blocker. Pemeriksaan substring
  -- pada pg_policies.qual/with_check tidak dapat membuktikan keamanan.
  --
  -- Jika migration berhenti di tengah proses dan dijalankan ulang,
  -- perlu pemeriksaan manual terhadap kondisi policy yang sudah terbentuk.
  for v_policy in
    select *
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and cmd in ('INSERT', 'UPDATE', 'DELETE')
  loop
    -- Lewati tiga policy INSERT/UPDATE/DELETE foto profil yang dibuat oleh
    -- migration ini, dan tiga policy report-photos lama yang sudah diverifikasi.
    if v_policy.policyname in (
      'Pengguna hanya bisa unggah foto profil ke folder miliknya sendiri',
      'Pengguna hanya bisa mengubah foto profil di folder miliknya sendiri',
      'Pengguna hanya bisa menghapus foto profil di folder miliknya sendiri',
      'Pengguna hanya bisa unggah ke folder miliknya sendiri',
      'Pengguna hanya bisa mengubah file di folder miliknya sendiri',
      'Pengguna hanya bisa menghapus file di folder miliknya sendiri'
    ) then
      continue;
    end if;

    raise exception 'Ditemukan policy INSERT/UPDATE/DELETE pada storage.objects selain kebijakan foto profil milik migration ini: nama=%, cmd=%. Keamanan ekspresi tidak dapat dibuktikan dengan pemeriksaan katalog. Harap tinjau secara manual.', v_policy.policyname, v_policy.cmd;
  end loop;
end $$;