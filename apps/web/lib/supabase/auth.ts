"use client";

import { createClient } from "./client";
import type { User } from "@/lib/auth";
import {
  addIdentityMapping,
  findIdentityByUuid,
  findIdentityByLegacyId,
  getStoredIdentityMap,
} from "@/lib/data";
import { getLegacyUsersByEmail } from "@/lib/auth";

/**
 * Sesi Supabase yang disederhanakan untuk helper autentikasi.
 * Tidak menampilkan secret atau token mentah ke luar modul ini lebih dari
 * yang diperlukan untuk manajemen sesi klien.
 */
export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  token_type: string;
}

export interface SupabaseAuthResult {
  success: boolean;
  user?: User;
  session?: SupabaseSession | null;
  error?: string;
}

/**
 * Menormalisasi email: hapus spasi di awal/akhir dan ubah ke lowercase.
 */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Memetakan objek User Supabase Auth ke antarmuka User aplikasi.
 *
 * Nama dan nomor telepon diambil dari user_metadata (yang dikirim saat
 * signUp melalui options.data dan ditulis ke public.profiles oleh trigger
 * handle_new_user()).
 */
function mapSupabaseUserToUser(supabaseUser: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  created_at: string;
  user_metadata?: Record<string, unknown> | null;
}): User {
  const metadata = supabaseUser.user_metadata ?? {};
  const email = supabaseUser.email ?? "";
  return {
    id: supabaseUser.id,
    nama:
      typeof metadata.nama === "string" && metadata.nama.trim() !== ""
        ? metadata.nama.trim()
        : email,
    email,
    nomorTelepon:
      typeof metadata.nomor_telepon === "string" &&
      metadata.nomor_telepon.trim() !== ""
        ? metadata.nomor_telepon.trim()
        : undefined,
    createdAt: supabaseUser.created_at,
    emailConfirmedAt: supabaseUser.email_confirmed_at ?? undefined,
  };
}

/**
 * Memetakan objek Session Supabase ke antarmuka session yang disederhanakan.
 */
function mapSupabaseSession(session: {
  access_token: string;
  refresh_token: string;
  expires_at?: number | null;
  expires_in: number;
  token_type: string;
}): SupabaseSession {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at ?? 0,
    expires_in: session.expires_in,
    token_type: session.token_type,
  };
}

/**
 * Menyinkronkan identity mapping setelah login Supabase berhasil.
 *
 * Membuat pemetaan antara UUID Supabase Auth dan legacy user ID jika:
 * - Email Supabase sudah terverifikasi (email_confirmed_at terisi)
 * - Ditemukan tepat satu akun legacy dengan email yang sama (normalisasi)
 * - Tidak ada konflik mapping yang sudah ada
 *
 * Kegagalan sinkronisasi tidak membatalkan login Supabase.
 */
export async function syncIdentityAfterSupabaseLogin(
  supabaseUser: {
    id: string;
    email?: string | null;
    email_confirmed_at?: string | null;
    created_at: string;
  }
): Promise<void> {
  // 1. Pastikan UUID valid
  if (!supabaseUser.id || supabaseUser.id.trim() === '') return;

  // 2. Pastikan email tersedia dan email_confirmed_at sudah terisi (terverifikasi)
  if (!supabaseUser.email_confirmed_at) return;
  const email = supabaseUser.email;
  if (!email || email.trim() === '') return;

  // 3. Normalisasi email Supabase
  const normalizedEmail = normalizeEmail(email);

  // 4. Cari akun legacy berdasarkan email
  const legacyUsers = getLegacyUsersByEmail(normalizedEmail);

  // 5. Jika tidak ditemukan atau lebih dari satu akun, jangan membuat mapping
  if (legacyUsers.length !== 1) return;

  const legacyUser = legacyUsers[0];

  // 6. Deteksi mapping ganda: lebih dari satu entri untuk UUID atau legacyId
  //    yang sama dianggap tidak konsisten. Hentikan tanpa mengubah mapping.
  const fullMap = getStoredIdentityMap();
  const uuid = supabaseUser.id.trim();
  const legacyId = legacyUser.id;
  const uuidOccurrences = fullMap.filter((e) => e.uuid === uuid).length;
  const legacyOccurrences = fullMap.filter((e) => e.legacyId === legacyId).length;
  if (uuidOccurrences > 1 || legacyOccurrences > 1) return;

  // 7. Periksa mapping yang sudah ada
  const existingByUuid = findIdentityByUuid(uuid);
  const existingByLegacy = findIdentityByLegacyId(legacyId);

  // 8. Jika kedua pencarian menemukan entri, pastikan keduanya benar-benar
  //    merepresentasikan pasangan mapping yang sama.
  if (existingByUuid && existingByLegacy) {
    const samePair =
      existingByUuid.uuid === existingByLegacy.uuid &&
      existingByUuid.legacyId === existingByLegacy.legacyId;
    if (!samePair) {
      // Mapping ganda atau tidak konsisten — hentikan tanpa mengubah mapping.
      return;
    }
    // Pasangan sudah sama dan sesuai — sinkronisasi sudah selesai.
    return;
  }

  // 9. Jika UUID sudah dipetakan ke legacyId berbeda, tolak (jangan timpa)
  if (existingByUuid && existingByUuid.legacyId !== legacyId) return;

  // 10. Jika legacyId sudah dipetakan ke UUID berbeda, tolak (jangan timpa)
  if (existingByLegacy && existingByLegacy.uuid !== uuid) return;

  // 11. Jika belum ada konflik, gunakan addIdentityMapping() untuk menyimpan
  addIdentityMapping(uuid, legacyId, normalizedEmail, supabaseUser.created_at);
}

/**
 * Mendaftarkan pengguna baru ke Supabase Auth.
 *
 * Menggunakan supabase.auth.signUp(). Nama dikirim melalui options.data
 * sehingga trigger handle_new_user() dapat membuat profil otomatis di
 * tabel public.profiles. Nomor telepon TIDAK dikirim ke metadata signUp
 * karena belum diverifikasi — profil baru akan memiliki nomor_telepon
 * kosong/null sampai OTP SMS diverifikasi pada fitur pengaturan profil nanti.
 *
 * options.emailRedirectTo diarahkan ke /auth/confirm (PKCE) setelah
 * pengguna mengklik tautan konfirmasi email dari template bawaan Supabase.
 * URL ini harus sudah diizinkan di Supabase Dashboard (redirect URLs).
 *
 * Catatan: jika email confirmation aktif di Supabase Cloud, signUp akan
 * berhasil tetapi data.session akan null (belum ada sesi). Panggil harus
 * mengecek session sebelum mengarahkan ke halaman yang terautentikasi.
 */
export async function registerSupabase(
  nama: string,
  username: string,
  email: string,
  password: string,
  nomorTelepon?: string
): Promise<SupabaseAuthResult> {
  // Validasi input dasar
  if (!nama || !nama.trim()) {
    return { success: false, error: "Nama wajib diisi." };
  }
  if (!username || !username.trim()) {
    return { success: false, error: "Username wajib diisi." };
  }
  // Normalisasi username: trim, lowercase
  const normalizedUsername = username.trim().toLowerCase();
  if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
    return {
      success: false,
      error: "Username harus 3–30 karakter.",
    };
  }
  const usernameRegex = /^[a-z0-9_-]+$/;
  if (!usernameRegex.test(normalizedUsername)) {
    return {
      success: false,
      error:
        "Username hanya boleh huruf kecil, angka, underscore (_), dan strip (-).",
    };
  }
  if (!email || !email.trim()) {
    return { success: false, error: "Email wajib diisi." };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return { success: false, error: "Format email tidak valid." };
  }
  if (!password) {
    return { success: false, error: "Password wajib diisi." };
  }
  if (password.length < 6) {
    return { success: false, error: "Password minimal 6 karakter." };
  }

  const supabase = createClient();
  const normalizedEmail = normalizeEmail(email);

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      data: {
        nama: nama.trim(),
        username: normalizedUsername,
      },
      emailRedirectTo: `${window.location.origin}/auth/confirm`,
    },
  });

  if (error) {
    const message = (error.message || "").toLowerCase();
    if (
      message.includes("already registered") ||
      message.includes("user already registered") ||
      message.includes("duplicate")
    ) {
      return { success: false, error: "Email sudah terdaftar. Silakan masuk." };
    }
    if (
      message.includes("username") ||
      message.includes("unique") ||
      message.includes("23505")
    ) {
      return {
        success: false,
        error: "Username sudah digunakan. Silakan pilih username lain.",
      };
    }
    return { success: false, error: error.message || "Gagal mendaftar. Coba lagi." };
  }

  const user = data.user ? mapSupabaseUserToUser(data.user) : undefined;
  const session = data.session ? mapSupabaseSession(data.session) : null;

  return {
    success: true,
    user,
    session,
    // session === null artinya email confirmation diperlukan
    // (jika aktif di Supabase Cloud), atau signUp masih memproses.
  };
}

/**
 * Masuk dengan email dan password menggunakan Supabase Auth.
 *
 * Menggunakan supabase.auth.signInWithPassword(). Mengembalikan user dan
 * session jika berhasil. Jika email atau password salah, mengembalikan error.
 */
export async function loginSupabase(
  email: string,
  password: string
): Promise<SupabaseAuthResult> {
  if (!email || !email.trim()) {
    return { success: false, error: "Email wajib diisi." };
  }
  if (!password) {
    return { success: false, error: "Password wajib diisi." };
  }

  const supabase = createClient();
  const normalizedEmail = normalizeEmail(email);

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    const message = (error.message || "").toLowerCase();
    if (
      message.includes("invalid login") ||
      message.includes("email not confirmed") ||
      message.includes("wrong password")
    ) {
      return {
        success: false,
        error: "Email atau password salah.",
      };
    }
    return { success: false, error: error.message || "Gagal masuk. Coba lagi." };
  }

  const user = data.user ? mapSupabaseUserToUser(data.user) : undefined;
  const session = data.session ? mapSupabaseSession(data.session) : null;

  // Sinkronisasi identity mapping setelah login Supabase berhasil.
  // Hanya berjalan jika user dan session sama-sama tersedia. Semua identitas
  // (UUID, email, email_confirmed_at) berasal dari data.user Supabase, bukan localStorage.
  // Kegagalan sinkronisasi tidak membatalkan status login yang sudah berhasil.
  if (data.user && data.session) {
    try {
      await syncIdentityAfterSupabaseLogin({
        id: data.user.id,
        email: data.user.email,
        email_confirmed_at: data.user.email_confirmed_at,
        created_at: data.user.created_at,
      });
    } catch {
      // Sinkronisasi gagal — login Supabase tetap berhasil.
    }
  }

  return {
    success: true,
    user,
    session,
  };
}

/**
 * Keluar dari sesi Supabase Auth.
 *
 * Menggunakan supabase.auth.signOut(). Menangani error dengan benar.
 */
export async function logoutSupabase(): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    return { success: false, error: error.message || "Gagal keluar. Coba lagi." };
  }

  return { success: true };
}

/**
 * Mengambil user aktif dari Supabase Auth.
 *
 * Tidak mengambil identitas user dari localStorage lama.
 */
export async function getSupabaseUser(): Promise<User | null> {
  const supabase = createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return mapSupabaseUserToUser(user);
}

/**
 * Mengubah nama lengkap pengguna di public.profiles.
 *
 * Mengambil UUID pengguna dari sesi Supabase Auth yang aktif (bukan dari parameter
 * yang dikirim halaman) sehingga identitas otorisasi selalu berasal dari sesi
 * yang terverifikasi. Nama lengkap bersifat privat dan hanya bisa diubah oleh
 * pemilik profilnya sendiri karena RLS membatasi UPDATE pada auth.uid() = id.
 */
export async function updateProfileNama(nama: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  const trimmedNama = nama.trim();
  if (!trimmedNama) {
    return { success: false, error: "Nama lengkap wajib diisi." };
  }

  const { error } = await supabase
    .from('profiles')
    .update({ nama: trimmedNama })
    .eq('id', user.id);

  if (error) {
    return { success: false, error: error.message || "Gagal mengubah nama lengkap." };
  }

  return { success: true };
}

/**
 * Mengubah username pengguna di public.profiles.
 *
 * Mengambil UUID pengguna dari sesi Supabase Auth yang aktif. Username harus
 * lowercase, 3–30 karakter, hanya [a-z0-9_-], dan unik case-insensitive.
 * Unique index database menjadi pengaman utama terhadap duplikasi.
 */
export async function updateProfileUsername(username: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername) {
    return { success: false, error: "Username wajib diisi." };
  }
  if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
    return { success: false, error: "Username harus 3–30 karakter." };
  }
  const usernameRegex = /^[a-z0-9_-]+$/;
  if (!usernameRegex.test(normalizedUsername)) {
    return {
      success: false,
      error: "Username hanya boleh huruf kecil, angka, underscore (_), dan strip (-).",
    };
  }

  const { error } = await supabase
    .from('profiles')
    .update({ username: normalizedUsername })
    .eq('id', user.id);

  if (error) {
    if (error.code === '23505') {
      return {
        success: false,
        error: "Username sudah digunakan. Silakan pilih username lain.",
      };
    }
    return { success: false, error: error.message || "Gagal mengubah username." };
  }

  return { success: true };
}

/**
 * Mengubah alamat email pengguna melalui Supabase Auth.
 *
 * Mengambil UUID dari sesi Supabase Auth yang aktif (bukan dari parameter
 * halaman) sehingga identitas otorisasi selalu berasal dari sesi yang
 * terverifikasi. Memanggil supabase.auth.updateUser({ email }) yang akan
 * memicu alur konfirmasi email bawaan Supabase. Email baru tidak aktif
 * sampai dikonfirmasi melalui tautan konfirmasi.
 *
 * Tidak mengubah kolom profiles.email secara langsung.
 */
export async function updateProfileEmail(emailBaru: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  const normalizedEmail = emailBaru.trim().toLowerCase();
  if (!normalizedEmail) {
    return { success: false, error: "Email wajib diisi." };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalizedEmail)) {
    return { success: false, error: "Format email tidak valid." };
  }

  const { error } = await supabase.auth.updateUser({
    email: normalizedEmail,
  });

  if (error) {
    return { success: false, error: error.message || "Gagal mengubah email." };
  }

  return { success: true };
}

/**
 * Mengubah password pengguna melalui Supabase Auth.
 *
 * Mengambil UUID pengguna dari sesi Supabase Auth yang aktif (bukan dari parameter
 * yang dikirim halaman) sehingga identitas otorisasi selalu berasal dari sesi
 * yang terverifikasi. Memanggil supabase.auth.updateUser({ password }) yang akan
 * memicu alur konfirmasi atau validasi bawaan Supabase sesuai konfigurasi proyek.
 *
 * Password baru TIDAK disimpan ke localStorage, database aplikasi, atau log.
 * Fungsi ini TIDAK memverifikasi password lama — verifikasi password lama
 * harus ditangani oleh Supabase Auth jika diaktifkan di konfigurasi proyek.
 */
export async function updateProfilePassword(passwordBaru: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  if (!passwordBaru || passwordBaru.length < 6) {
    return {
      success: false,
      error: "Password baru minimal 6 karakter.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: passwordBaru,
  });

  if (error) {
    return {
      success: false,
      error: error.message || "Gagal mengubah password.",
    };
  }

  return { success: true };
}

/**
 * Mengubah nomor telepon pengguna di public.profiles.
 *
 * Mengambil UUID dari sesi Supabase Auth yang aktif (bukan dari parameter
 * halaman) sehingga identitas otorisasi selalu berasal dari sesi yang
 * terverifikasi. Hanya memperbarui kolom nomor_telepon pada profil milik
 * pengguna itu sendiri karena RLS membatasi UPDATE pada auth.uid() = id.
 *
 * Nomor telepon disimpan sebagai data mentah dan TIDAK ditandai sebagai
 * terverifikasi karena belum ada mekanisme OTP SMS.
 */
export async function updateProfileNomorTelepon(nomor: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  const trimmedNomor = nomor.trim();
  if (!trimmedNomor) {
    return { success: false, error: "Nomor telepon wajib diisi." };
  }

  // Validasi sederhana: hanya angka, plus, spasi, strip, dan kurung
  const nomorRegex = /^[\d\s\+\-()]+$/;
  if (!nomorRegex.test(trimmedNomor)) {
    return {
      success: false,
      error: "Nomor telepon hanya boleh berisi angka, spasi, strip (-), kurung, dan plus (+).",
    };
  }

  // Hitung jumlah digit (hanya karakter 0-9)
  const digitCount = trimmedNomor.replace(/\D/g, '').length;
  if (digitCount < 8 || digitCount > 15) {
    return {
      success: false,
      error: "Nomor telepon harus berisi 8–15 digit.",
    };
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ nomor_telepon: trimmedNomor })
    .eq('id', user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { success: false, error: error.message || "Gagal mengubah nomor telepon." };
  }

  if (!data) {
    return { success: false, error: "Profil tidak ditemukan. Tidak dapat mengubah nomor telepon." };
  }

  return { success: true };
}

/**
 * Mengunggah foto profil ke bucket Storage profile-photos dan menyimpan
 * URL publik ke kolom profiles.avatar_url.
 *
 * File diunggah ke path {userId}/{fileName} dalam bucket profile-photos.
 * Maksimal ukuran file: 2 MB (2097152 bytes).
 * MIME yang diizinkan: image/jpeg, image/png, image/webp.
 * Hanya pengguna terautentikasi yang dapat mengunggah karena RLS
 * membatasi operasi tulis pada auth.uid().
 */
export async function updateProfileAvatar(file: File): Promise<{
  success: boolean;
  avatarUrl?: string;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  // Validasi ukuran file: maksimal 2 MB
  const MAX_SIZE = 2097152;
  if (file.size > MAX_SIZE) {
    return {
      success: false,
      error: "Ukuran file terlalu besar. Maksimal 2 MB.",
    };
  }

  // Validasi MIME type
  const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedMimeTypes.includes(file.type)) {
    return {
      success: false,
      error: "Format file tidak didukung. Gunakan JPEG, PNG, atau WebP.",
    };
  }

  const fileExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const fileName = `${user.id}/${Date.now()}.${fileExt}`;

  // Unggah ke Storage bucket profile-photos
  const { error: uploadError } = await supabase.storage
    .from("profile-photos")
    .upload(fileName, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      error: uploadError.message || "Gagal mengunggah foto profil.",
    };
  }

  // Dapatkan URL publik
  const { data: urlData } = supabase.storage
    .from("profile-photos")
    .getPublicUrl(fileName);

  const avatarUrl = urlData.publicUrl;

  // Ambil avatar_url lama sebelum diperbarui, untuk dapat dihapus setelah berhasil
  const { data: oldProfile } = await supabase
    .from("profiles")
    .select("avatar_url")
    .eq("id", user.id)
    .single();

  // Simpan URL ke profiles.avatar_url
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_url: avatarUrl })
    .eq("id", user.id);

  if (updateError) {
    // Jika gagal menyimpan ke database, coba hapus file yang sudah diunggah
    await supabase.storage.from("profile-photos").remove([fileName]);
    return {
      success: false,
      error: updateError.message || "Gagal menyimpan URL foto profil.",
    };
  }

  // Hapus file avatar lama setelah URL baru berhasil disimpan ke database.
  // Hanya hapus jika path-nya berada di folder milik user yang sedang login.
  if (oldProfile && oldProfile.avatar_url) {
    const oldUrlParts = oldProfile.avatar_url.split("/profile-photos/");
    if (oldUrlParts.length === 2) {
      const oldFileName = oldUrlParts[1];
      // Pastikan path file lama adalah {userId}/{fileName}, bukan folder pengguna lain
      const oldFileParts = oldFileName.split("/");
      if (oldFileParts.length >= 2 && oldFileParts[0] === user.id) {
        const { error: removeError } = await supabase.storage
          .from("profile-photos")
          .remove([oldFileName]);
        if (removeError) {
          // Log tetapi jangan gagalkan upload baru yang sudah tersimpan
          console.warn(
            "[updateProfileAvatar] Gagal menghapus file avatar lama:",
            removeError.message,
          );
        }
      }
    }
  }

  return { success: true, avatarUrl };
}

/**
 * Menghapus foto profil pengguna dari Storage dan database.
 *
 * Menghapus file dari bucket profile-photos dan mengatur
 * profiles.avatar_url menjadi NULL.
 */
export async function deleteProfileAvatar(): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Sesi tidak valid. Silakan login kembali." };
  }

  // Ambil avatar_url saat ini untuk mengetahui nama file yang harus dihapus
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("avatar_url")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return {
      success: false,
      error: profileError?.message || "Gagal mengambil data profil.",
    };
  }

  const avatarUrl = profile.avatar_url ?? null;

  // Jika tidak ada avatar_url, tidak ada yang perlu dihapus dari Storage
  if (!avatarUrl) {
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", user.id);

    if (updateError) {
      return {
        success: false,
        error: updateError.message || "Gagal menghapus foto profil.",
      };
    }

    return { success: true };
  }

  // Ekstrak nama file dari URL publik
  // URL format: {supabaseUrl}/storage/v1/object/public/profile-photos/{userId}/{fileName}
  const urlParts = avatarUrl.split("/profile-photos/");
  if (urlParts.length !== 2) {
    // URL tidak berasal dari bucket profile-photos, tidak dapat dihapus secara aman
    return {
      success: false,
      error: "URL foto profil tidak valid atau bukan dari bucket profile-photos.",
    };
  }

  const fileName = urlParts[1];

  // Kosongkan profiles.avatar_url terlebih dahulu di database
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", user.id);

  if (updateError) {
    // Jika update database gagal, jangan hapus file Storage
    return {
      success: false,
      error: updateError.message || "Gagal menyimpan perubahan profil.",
    };
  }

  // Hapus file dari Storage setelah database berhasil diperbarui
  const { error: removeError } = await supabase.storage
    .from("profile-photos")
    .remove([fileName]);

  if (removeError) {
    // File yatim lebih aman daripada URL gambar rusak yang menunjuk ke file yang sudah hilang
    console.warn(
      "[deleteProfileAvatar] Gagal menghapus file dari Storage, tetapi avatar_url sudah dikosongkan di database:",
      removeError.message,
    );
  }

  return { success: true };
}

/**
 * Mengambil session aktif dari Supabase Auth.
 *
 * Tidak mengambil identitas user dari localStorage lama.
 */
export async function getSupabaseSession(): Promise<SupabaseSession | null> {
  const supabase = createClient();
  const { data: { session }, error } = await supabase.auth.getSession();

  if (error || !session) {
    return null;
  }

  return mapSupabaseSession(session);
}

/**
 * Mengambil username dari public.profiles berdasarkan userId.
 *
 * Hanya dapat membaca profil milik sendiri karena RLS profiles
 * membatasi SELECT pada auth.uid() = id.
 * Username adalah identitas publik, nama dan email tetap privat.
 */
export async function getProfileUsername(userId: string): Promise<string | null> {
  if (!userId || userId.trim() === '') return null;

  const supabase = createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', userId)
    .single();

  if (error || !data) return null;
  return data.username ?? null;
}

/**
 * Mengambil username pemilik laporan melalui RPC get_report_owner_username().
 *
 * Hanya mengembalikan username, tidak expose nama lengkap, email, atau telepon.
 * Dapat dipanggil oleh siapa saja (termasuk anon) untuk laporan yang publik.
 */
export async function getReportOwnerUsername(reportId: string): Promise<string | null> {
  if (!reportId || reportId.trim() === '') return null;

  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_report_owner_username', {
    p_report_id: reportId,
  });

  if (error || !data) return null;
  return data ?? null;
}

/**
 * Mengambil username pengklaim melalui RPC get_claimer_username().
 *
 * Hanya dapat dipanggil oleh pengklaim atau pemilik laporan.
 * Mengembalikan null jika pemanggil tidak berwenang.
 */
export async function getClaimerUsername(claimId: string): Promise<string | null> {
  if (!claimId || claimId.trim() === '') return null;

  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_claimer_username', {
    p_claim_id: claimId,
  });

  if (error || !data) return null;
  return data ?? null;
}
