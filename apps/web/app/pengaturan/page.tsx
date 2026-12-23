"use client";

import { useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/components/AuthProvider";
import {
  updateProfileEmail,
  updateProfileNomorTelepon,
  updateProfilePassword,
} from "@/lib/supabase/auth";

export default function PengaturanPage() {
  const {
    user,
    isLoading,
    sessionReady,
    identityReady,
    isSupabaseUser,
  } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [emailBaru, setEmailBaru] = useState("");
  const [nomorBaru, setNomorBaru] = useState("");
  const [emailError, setEmailError] = useState("");
  const [nomorError, setNomorError] = useState("");
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [nomorSuccess, setNomorSuccess] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isSavingNomor, setIsSavingNomor] = useState(false);
  const [emailPending, setEmailPending] = useState(false);
  const [emailSaatIni, setEmailSaatIni] = useState("");
  const [nomorSaatIni, setNomorSaatIni] = useState("");
  const [passwordBaru, setPasswordBaru] = useState("");
  const [konfirmasiPassword, setKonfirmasiPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Tunggu sessionReady dan identityReady sebelum menampilkan konten
  useEffect(() => {
    if (!sessionReady || !identityReady) return;
    if (!isSupabaseUser || !user) return;

    setEmailSaatIni(user.email ?? "");
    setNomorSaatIni(user.nomorTelepon ?? "");

    // Periksa apakah permintaan perubahan email sebelumnya sudah dikonfirmasi
    const pendingFlag = localStorage.getItem('temubalik_email_change_pending');
    const pendingTarget = localStorage.getItem('temubalik_email_change_target');
    if (pendingFlag === 'true' && pendingTarget) {
      if (user.email === pendingTarget) {
        // Email sudah dikonfirmasi oleh Supabase
        localStorage.removeItem('temubalik_email_change_pending');
        localStorage.removeItem('temubalik_email_change_target');
        setEmailSuccess(true);
        setEmailSaatIni(user.email);
      } else {
        // Masih menunggu konfirmasi email
        setEmailPending(true);
      }
    }
  }, [sessionReady, identityReady, isSupabaseUser, user]);

  const handleUbahEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError("");
    setEmailSuccess(false);

    const normalized = emailBaru.trim().toLowerCase();
    if (!normalized) {
      setEmailError("Email wajib diisi.");
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalized)) {
      setEmailError("Format email tidak valid.");
      return;
    }

    setIsSavingEmail(true);
    try {
      const result = await updateProfileEmail(normalized);
      if (result.success) {
        setEmailSuccess(true);
        setEmailPending(true);
        setEmailBaru("");
        localStorage.setItem('temubalik_email_change_pending', 'true');
        localStorage.setItem('temubalik_email_change_target', normalized);
      } else {
        setEmailError(result.error || "Gagal mengajukan perubahan email.");
      }
    } catch {
      setEmailError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleUbahNomor = async (e: React.FormEvent) => {
    e.preventDefault();
    setNomorError("");
    setNomorSuccess(false);

    const trimmed = nomorBaru.trim();
    if (!trimmed) {
      setNomorError("Nomor telepon wajib diisi.");
      return;
    }
    const nomorRegex = /^[\d\s\+\-()]+$/;
    if (!nomorRegex.test(trimmed)) {
      setNomorError("Nomor telepon hanya boleh berisi angka, spasi, strip (-), kurung, dan plus (+).");
      return;
    }

    setIsSavingNomor(true);
    try {
      const result = await updateProfileNomorTelepon(trimmed);
      if (result.success) {
        setNomorSuccess(true);
        setNomorSaatIni(trimmed);
        setNomorBaru("");
      } else {
        setNomorError(result.error || "Gagal mengubah nomor telepon.");
      }
    } catch {
      setNomorError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSavingNomor(false);
    }
  };

  const handleUbahPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess(false);

    if (!passwordBaru || passwordBaru.length < 6) {
      setPasswordError("Password baru minimal 6 karakter.");
      return;
    }
    if (passwordBaru !== konfirmasiPassword) {
      setPasswordError("Konfirmasi password tidak cocok.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const result = await updateProfilePassword(passwordBaru);
      if (result.success) {
        setPasswordSuccess(true);
        setPasswordBaru("");
        setKonfirmasiPassword("");
      } else {
        setPasswordError(result.error || "Gagal mengubah password.");
      }
    } catch {
      setPasswordError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSavingPassword(false);
    }
  };

  if (!sessionReady || !identityReady) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
            <p className="text-[#6B7280]">Memuat pengaturan...</p>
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
              Halaman pengaturan hanya tersedia untuk pengguna yang login dengan Akun Supabase.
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
            <Link
              href="/profil"
              onClick={() => {
                if (typeof window !== "undefined") {
                  const existingFrom = sessionStorage.getItem("from_profil");
                  if (!existingFrom) {
                    sessionStorage.setItem("from_profil", "/pengaturan");
                  }
                }
              }}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors mb-4"
            >
              ← Kembali ke Profil Saya
            </Link>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] tracking-tight mb-4">
              Pengaturan Akun
            </h1>
            <p className="text-[#6B7280] mt-2">
              Kelola email dan nomor telepon akun Anda.
            </p>
          </div>

          {/* Email */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm mb-8">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Email</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Email saat ini: <span className="font-medium">{emailSaatIni}</span>
            </p>
            {emailPending && (
              <div className="mb-4 p-4 rounded-xl bg-[#F0FDF4] text-[#166534] border border-[#86EFAC] text-sm flex items-start gap-3">
                <span className="text-sm text-[#166534]">Tautan konfirmasi telah dikirim ke email baru.</span>
              </div>
            )}
            <form onSubmit={handleUbahEmail} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Email Baru <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={emailBaru}
                  onChange={(e) => setEmailBaru(e.target.value)}
                  placeholder="nama@contoh.com"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    emailError ? "border-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                  disabled={isSavingEmail}
                />
                {emailError && (
                  <p className="text-xs text-[#C2410C]">{emailError}</p>
                )}
                {emailSuccess && (
                  <p className="text-xs text-[#166534]">Permintaan konfirmasi email berhasil dikirim.</p>
                )}
              </div>
              <button
                type="submit"
                disabled={isSavingEmail || !emailBaru.trim()}
                className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSavingEmail ? "Mengirim Konfirmasi..." : "Ajukan Perubahan Email"}
              </button>
              <p className="text-xs text-[#6B7280] mt-2">
                Perubahan email akan aktif setelah Anda mengklik tautan konfirmasi yang dikirim ke email baru.
              </p>
            </form>
          </div>

          {/* Nomor Telepon */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm mb-8">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Nomor Telepon</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Nomor telepon saat ini:
              <span className="font-medium">{nomorSaatIni || "Belum ada nomor telepon"}</span>
            </p>
            <p className="text-xs text-[#6B7280] mb-4">
              Nomor telepon belum diverifikasi (belum ada mekanisme OTP SMS).
            </p>
            <form onSubmit={handleUbahNomor} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Nomor Telepon Baru <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  required
                  value={nomorBaru}
                  onChange={(e) => setNomorBaru(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    nomorError ? "border-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                  disabled={isSavingNomor}
                />
                <p className="text-xs text-[#6B7280]">
                  Hanya angka, spasi, strip (-), kurung, dan plus (+).
                </p>
                {nomorError && (
                  <p className="text-xs text-[#C2410C]">{nomorError}</p>
                )}
                {nomorSuccess && (
                  <p className="text-xs text-[#166534]">Nomor telepon berhasil diperbarui.</p>
                )}
              </div>
              <button
                type="submit"
                disabled={isSavingNomor || !nomorBaru.trim()}
                className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSavingNomor ? "Menyimpan..." : "Simpan Nomor Telepon"}
              </button>
            </form>
          </div>

          {/* Ubah Password */}
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            <h2 className="text-lg font-bold text-[#111827] mb-6">Ubah Password</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              Ubah password akun Anda. Password baru minimal 6 karakter.
            </p>
            <form onSubmit={handleUbahPassword} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Password Baru <span className="text-[#C2410C]">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={passwordBaru}
                    onChange={(e) => setPasswordBaru(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full pl-4 py-3.5 pr-12 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                      passwordError ? "border-[#C2410C]" : "border-[#E5E7EB]"
                    }`}
                    disabled={isSavingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-sm text-[#6B7280] hover:text-[#13527D] transition-colors"
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-xs text-[#C2410C]">{passwordError}</p>
                )}
                {passwordSuccess && (
                  <p className="text-xs text-[#166534]">Password berhasil diperbarui.</p>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Konfirmasi Password Baru <span className="text-[#C2410C]">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={konfirmasiPassword}
                    onChange={(e) => setKonfirmasiPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                    disabled={isSavingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-sm text-[#6B7280] hover:text-[#13527D] transition-colors"
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={
                  isSavingPassword ||
                  !passwordBaru ||
                  !konfirmasiPassword ||
                  passwordBaru.length < 6 ||
                  passwordBaru !== konfirmasiPassword
                }
                className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSavingPassword ? "Mengubah..." : "Ubah Password"}
              </button>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
