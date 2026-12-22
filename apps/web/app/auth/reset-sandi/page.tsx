"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/client";

export default function ResetSandiPage() {
  const [type, setType] = useState<string | null>(null);
  const [passwordBaru, setPasswordBaru] = useState("");
  const [konfirmasiPassword, setKonfirmasiPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Ref untuk mencegah pemrosesan ganda dalam React Strict Mode.
  const processedRef = useRef(false);
  const sessionCheckedRef = useRef(false);

  // --- 1. Baca dan validasi parameter URL saat halaman dimuat ---
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const typeParam = params.get("type");

    // Hanya terima type=recovery (dari resetPasswordForEmail melalui PKCE).
    // type=recovery bukan bukti autentikasi — hanya penanda bahwa pengguna
    // datang melalui tautan email. Sesi masih harus diverifikasi via getUser().
    if (typeParam === "recovery") {
      setType(typeParam);
      periksaSesi();
    } else if (typeParam) {
      setError("Tautan reset password tidak valid atau sudah kedaluwarsa.");
    }
  }, []);

  const periksaSesi = async () => {
    if (sessionCheckedRef.current) return;
    sessionCheckedRef.current = true;
    setIsCheckingSession(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.getUser();

      if (error || !data?.user) {
        setError(
          "Sesi tidak tersedia. Silakan buka tautan reset password dari email Anda lagi.",
        );
        setIsCheckingSession(false);
        return;
      }

      // Sesi tersedia melalui cookie SSR: lanjutkan ke formulir password baru.
      setSessionReady(true);
    } catch {
      setError("Terjadi kesalahan memeriksa sesi. Silakan coba lagi.");
      setIsCheckingSession(false);
    } finally {
      setIsCheckingSession(false);
    }
  };

  const verifikasiDanUbahPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    // Cegah pemrosesan ganda dalam React Strict Mode.
    if (processedRef.current) return;
    processedRef.current = true;

    // type=recovery bukan bukti autentikasi. Harus ada session yang valid.
    if (!type || type !== "recovery") {
      setError("Tautan reset password tidak valid.");
      processedRef.current = false;
      return;
    }
    if (!sessionReady) {
      setError("Sesi tidak tersedia. Silakan buka tautan reset password lagi.");
      processedRef.current = false;
      return;
    }
    if (!passwordBaru || passwordBaru.length < 6) {
      setError("Password baru minimal 6 karakter.");
      processedRef.current = false;
      return;
    }
    if (passwordBaru !== konfirmasiPassword) {
      setError("Konfirmasi password tidak cocok.");
      processedRef.current = false;
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();

      // Periksa kembali session sebelum updateUser().
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data?.user) {
        setError(
          "Sesi tidak valid atau sudah kedaluwarsa. Silakan buka tautan reset password lagi.",
        );
        processedRef.current = false;
        return;
      }

      // Panggil updateUser hanya setelah session terverifikasi.
      const { error: updateError } = await supabase.auth.updateUser({
        password: passwordBaru,
      });

      if (updateError) {
        setError(updateError.message || "Gagal mengubah password.");
        processedRef.current = false;
        return;
      }

      // Password berhasil diubah: bersihkan parameter rahasia dari URL.
      if (typeof window !== "undefined") {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      setSuccess(true);
    } catch {
      setError(
        "Terjadi kesalahan. Silakan coba lagi atau meminta tautan reset password baru.",
      );
      processedRef.current = false;
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1">
          <div className="max-w-md mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <div className="mb-6 p-4 rounded-xl bg-[#F0FDF4] text-[#166534] border border-[#86EFAC] text-sm flex items-start gap-3">
                <svg
                  className="w-5 h-5 mt-0.5 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                <div>
                  <h3 className="text-sm font-semibold text-[#166534]">
                    Password berhasil diubah
                  </h3>
                  <p className="text-[11px] text-[#166534]/80 mt-0.5">
                    Password akun Anda telah diperbarui. Silakan masuk dengan
                    password baru.
                  </p>
                </div>
              </div>
              <Link
                href="/masuk"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline"
              >
                Masuk
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1">
        <div className="max-w-md mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            <h1 className="text-2xl font-bold text-[#111827] text-center mb-2">
              Ubah Password
            </h1>
            <p className="text-[#6B7280] text-center mb-8">
              Masukkan password baru untuk akun Anda.
            </p>

            {error && (
              <div
                className="mb-6 p-4 rounded-xl bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5] text-sm"
                role="alert"
              >
                {error}
              </div>
            )}

            {!sessionReady && (
              <div className="mb-6 p-4 rounded-xl bg-[#FFF7ED] text-[#9C4221] border border-[#FDBA74] text-sm">
                {isCheckingSession
                  ? "Memeriksa sesi recovery…"
                  : "Sesi recovery sedang diverifikasi."}
              </div>
            )}

            {sessionReady && (
              <form onSubmit={verifikasiDanUbahPassword} className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-[#111827]">
                    Password Baru <span className="text-[#C2410C]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={passwordBaru}
                      onChange={(e) => setPasswordBaru(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full pl-4 py-3.5 pr-12 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                        error ? "border-[#C2410C]" : "border-[#E5E7EB]"
                      }`}
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3.5 text-sm text-[#6B7280] hover:text-[#13527D] transition-colors"
                    >
                      {showPassword ? "Sembunyikan" : "Tampilkan"}
                    </button>
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    Minimal 6 karakter.
                  </p>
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
                      minLength={6}
                      value={konfirmasiPassword}
                      onChange={(e) => setKonfirmasiPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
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
                    isSubmitting ||
                    !sessionReady ||
                    !passwordBaru ||
                    !konfirmasiPassword ||
                    passwordBaru.length < 6 ||
                    passwordBaru !== konfirmasiPassword
                  }
                  className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Mengubah..." : "Ubah Password"}
                </button>
              </form>
            )}
            <p className="mt-6 text-center text-sm text-[#6B7280]">
              Sudah ingat password?{" "}
              <Link
                href="/masuk"
                className="font-medium text-[#13527D] hover:underline transition-colors"
              >
                Masuk sekarang
              </Link>
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
