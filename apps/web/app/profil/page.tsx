"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/components/AuthProvider";
import {
  updateProfileNama,
  updateProfileUsername,
  updateProfileEmail,
  updateProfileNomorTelepon,
  updateProfileAvatar,
  deleteProfileAvatar,
} from "@/lib/supabase/auth";

export default function ProfilPage() {
  const {
    user,
    isLoading,
    sessionReady,
    identityReady,
    isSupabaseUser,
    updateUserNama,
    updateUserUsername,
    updateUserAvatar,
  } = useAuth();
  const router = useRouter();

  const [nama, setNama] = useState("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [namaError, setNamaError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [dirtyNama, setDirtyNama] = useState(false);
  const [dirtyUsername, setDirtyUsername] = useState(false);
  // 'new' = ada foto baru yang dipilih, 'delete' = ditandai untuk dihapus, false = tidak ada perubahan
  const [dirtyAvatar, setDirtyAvatar] = useState<'new' | 'delete' | false>(false);
  const [backRoute, setBackRoute] = useState("/dashboard");

  // Tunggu sessionReady dan identityReady sebelum menampilkan konten
  useEffect(() => {
    if (!sessionReady || !identityReady) return;
    if (!isSupabaseUser || !user) return;

    setNama(user.nama);
    setUsername(user.username ?? "");
    setAvatarUrl(user.avatarUrl);
  }, [sessionReady, identityReady, isSupabaseUser, user]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const from = sessionStorage.getItem("from_profil");
      if (from) {
        // Validasi: pathname internal valid (satu leading slash, tidak protocol-relative),
        // bukan /profil atau turunannya
        if (
          /^\/([^/].*|$)/.test(from) &&
          !/^\/profil(?:\/|$)/.test(from)
        ) {
          setBackRoute(from);
        }
      }
    }
  }, []);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setAvatarFile(file);
    setAvatarError("");

    if (file) {
      // Validasi ukuran file: maksimal 2 MB
      const MAX_SIZE = 2097152;
      if (file.size > MAX_SIZE) {
        setAvatarError("Ukuran file terlalu besar. Maksimal 2 MB.");
        setAvatarFile(null);
        return;
      }

      // Validasi MIME type
      const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!allowedMimeTypes.includes(file.type)) {
        setAvatarError("Format file tidak didukung. Gunakan JPEG, PNG, atau WebP.");
        setAvatarFile(null);
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        setAvatarPreview(ev.target?.result as string | null);
      };
      reader.readAsDataURL(file);
      setDirtyAvatar("new");
    } else {
      setAvatarPreview(null);
      setDirtyAvatar(false);
    }
  };

  const handleDeleteAvatar = () => {
    setAvatarError("");

    if (!avatarUrl) {
      setAvatarError("Tidak ada foto profil yang dapat dihapus.");
      return;
    }

    // Tandai untuk dihapus saat Simpan perubahan ditekan. Jangan panggil
    // deleteProfileAvatar() di sini.
    setDirtyAvatar("delete");
    setAvatarPreview(null);
  };

  const handleCancelAvatarChange = () => {
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarError("");
    setDirtyAvatar(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError("");
    setSaveSuccess(false);

    const hasChanges = dirtyNama || dirtyUsername || dirtyAvatar || !!avatarFile;
    if (!hasChanges) {
      setSaveError("Tidak ada perubahan yang disimpan.");
      return;
    }

    setIsSaving(true);

    try {
      // Simpan nama jika berubah
      if (dirtyNama) {
        const trimmed = nama.trim();
        if (!trimmed) {
          setSaveError("Nama lengkap wajib diisi.");
          setIsSaving(false);
          return;
        }
        const result = await updateProfileNama(trimmed);
        if (!result.success) {
          setSaveError(result.error || "Gagal menyimpan nama lengkap.");
          setIsSaving(false);
          return;
        }
        updateUserNama(trimmed);
        setDirtyNama(false);
      }

      // Simpan username jika berubah
      if (dirtyUsername) {
        const normalized = username.trim().toLowerCase();
        if (!normalized) {
          setSaveError("Username wajib diisi.");
          setIsSaving(false);
          return;
        }
        if (normalized.length < 3 || normalized.length > 30) {
          setSaveError("Username harus 3–30 karakter.");
          setIsSaving(false);
          return;
        }
        const usernameRegex = /^[a-z0-9_-]+$/;
        if (!usernameRegex.test(normalized)) {
          setSaveError("Username hanya boleh huruf kecil, angka, underscore (_), dan strip (-).");
          setIsSaving(false);
          return;
        }
        const result = await updateProfileUsername(normalized);
        if (!result.success) {
          setSaveError(result.error || "Gagal menyimpan username.");
          setIsSaving(false);
          return;
        }
        updateUserUsername(normalized);
        setDirtyUsername(false);
      }

      // Simpan avatar jika ada perubahan foto
      if (dirtyAvatar === "new" && avatarFile) {
        const result = await updateProfileAvatar(avatarFile);
        if (!result.success || !result.avatarUrl) {
          // Jika upload gagal, JANGAN hapus foto lama. Tampilkan error saja.
          setSaveError(result.error || "Gagal mengunggah foto profil.");
          setIsSaving(false);
          return;
        }
        setAvatarUrl(result.avatarUrl);
        updateUserAvatar(result.avatarUrl);
        setAvatarFile(null);
        setAvatarPreview(null);
        setDirtyAvatar(false);
      } else if (dirtyAvatar === "delete") {
        const result = await deleteProfileAvatar();
        if (!result.success) {
          // Jika penghapusan gagal, foto lama tetap ada. Tampilkan error saja.
          setSaveError(result.error || "Gagal menghapus foto profil.");
          setIsSaving(false);
          return;
        }
        setAvatarUrl(undefined);
        updateUserAvatar(undefined);
        setDirtyAvatar(false);
      }

      setSaveSuccess(true);
    } catch {
      setSaveError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!sessionReady || !identityReady) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
            <p className="text-[#6B7280]">Memuat profil...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!isSupabaseUser || !user) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
            <h1 className="text-2xl font-bold text-[#111827] mb-2">Akses Ditolak</h1>
            <p className="text-[#6B7280] mb-6">
              Halaman profil hanya tersedia untuk pengguna yang login dengan Akun Supabase.
            </p>
            <Link
              href="/masuk"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline"
            >
              Masuk <span aria-hidden="true">→</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1 py-12">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <div className="flex flex-wrap gap-4 mb-4">
              <button
                onClick={() => {
                  if (typeof window !== "undefined") {
                    sessionStorage.removeItem("from_profil");
                  }
                  router.push(backRoute);
                }}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors"
              >
                ← Kembali
              </button>
              <Link
                href="/pengaturan"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors"
              >
                Pengaturan Email & Nomor Telepon →
              </Link>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Profil Saya
            </h1>
            {user.username && (
              <p className="text-lg font-semibold text-[#13527D] mt-1">
                @{user.username}
              </p>
            )}
            <p className="text-[#6B7280] mt-2">
              Kelola nama lengkap dan username akun Anda.
            </p>
          </div>

          {/* Foto Profil */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm mb-8">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Foto Profil</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Unggah foto profil Anda. Maksimal 2 MB, format JPEG, PNG, atau WebP.
              Foto disimpan di folder milik Anda sendiri.
            </p>

            {/* Preview dan aksi foto */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-6 mb-4">
              <div className="flex flex-col items-center gap-4">
                <div className="relative w-32 h-32 rounded-full overflow-hidden border border-[#E5E7EB] bg-[#F3F4F6]">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Preview foto profil"
                      className="w-full h-full object-cover"
                    />
                  ) : avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Foto profil"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#9CA3AF] text-sm">
                      Belum ada foto
                    </div>
                  )}
                </div>
                {avatarFile && dirtyAvatar === "new" ? (
                  <div className="mt-3 flex items-center gap-2 text-sm text-[#6B7280]">
                    <span className="text-[#166534]">●</span>
                    Foto akan disimpan saat klik "Simpan perubahan"
                    <button
                      type="button"
                      onClick={handleCancelAvatarChange}
                      className="ml-2 text-xs text-[#C2410C] hover:underline"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <>
                    <label
                      htmlFor="avatarFileInput"
                      className="mt-3 px-4 py-2 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors cursor-pointer"
                    >
                      Pilih Foto
                    </label>
                    <input
                      id="avatarFileInput"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                      disabled={isSaving}
                    />
                  </>
                )}
                {isSaving && dirtyAvatar && (
                  <div className="mt-3 flex items-center gap-2 text-sm text-[#6B7280]">
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#13527D]"></span>
                    Menyimpan...
                  </div>
                )}
                {avatarError && (
                  <p className="mt-3 text-xs text-[#C2410C]">{avatarError}</p>
                )}
              </div>

              <div className="flex flex-col items-start gap-3 sm:flex-1">
                {avatarUrl && (
                  <>
                    <div className="flex items-center gap-2 text-sm text-[#6B7280]">
                      <span className="text-[#E5E7EB]">URL:</span>
                      <span className="text-[#13527D] text-xs truncate max-w-[200px]">
                        {avatarUrl}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDeleteAvatar}
                      disabled={isSaving || dirtyAvatar === "delete"}
                      className="px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9B2226] transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {dirtyAvatar === "delete"
                        ? "Ditandai untuk dihapus"
                        : "Hapus Foto"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Nama Lengkap */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm mb-8">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Nama Lengkap</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Nama lengkap bersifat privat dan hanya terlihat oleh Anda.
            </p>
            <form className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Nama Lengkap <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  value={nama}
                  onChange={(e) => {
                    setNama(e.target.value);
                    setDirtyNama(e.target.value.trim() !== user?.nama.trim());
                  }}
                  placeholder="Contoh: Andi Pratama"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    namaError ? "border-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                  disabled={isSaving}
                />
                {namaError && (
                  <p className="text-xs text-[#C2410C]">{namaError}</p>
                )}
              </div>
            </form>
          </div>

          {/* Username */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Username</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Username adalah identitas publik Anda. Hanya bisa berisi huruf
              kecil, angka, underscore (_), dan strip (-).
            </p>
            <form className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Username <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => {
                    const v = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "");
                    setUsername(v);
                    setDirtyUsername(v !== (user?.username ?? ""));
                  }}
                  placeholder="contoh: erlangga27"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    usernameError ? "border-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                  disabled={isSaving}
                />
                <p className="text-xs text-[#6B7280]">
                  3–30 karakter, huruf kecil, angka, underscore (_), dan strip
                  (-)
                </p>
                {usernameError && (
                  <p className="text-xs text-[#C2410C]">{usernameError}</p>
                )}
              </div>
            </form>
          </div>

          {/* Tombol Simpan Perubahan Tunggal */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            {saveError && (
              <p className="text-xs text-[#C2410C] mb-4">{saveError}</p>
            )}
            {saveSuccess && (
              <p className="text-xs text-[#166534] mb-4">Profil berhasil diperbarui.</p>
            )}
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={isSaving}
              className="w-full py-4 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isSaving ? (
                <>
                  <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Menyimpan...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Simpan perubahan
                </>
              )}
            </button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
