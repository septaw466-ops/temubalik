"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/components/AuthProvider";

export default function DaftarPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { register, registerSupabase, isLoading } = useAuth();
  const [nama, setNama] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [nomorTelepon, setNomorTelepon] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [useSupabase, setUseSupabase] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      if (useSupabase) {
        const result = await registerSupabase(
          nama,
          username,
          email,
          password,
          nomorTelepon
        );
        if (result.success) {
          if (result.requiresVerification) {
            setShowVerificationModal(true);
            return;
          }
          const next = pathname === "/masuk" ? "/" : "/laporan";
          router.push(next);
        } else {
          setError(result.error ?? "Gagal mendaftar. Coba lagi.");
        }
      } else {
        const result = await register(
          nama,
          username,
          email,
          password,
          nomorTelepon
        );
        if (result.success) {
          if (result.requiresVerification) {
            setShowVerificationModal(true);
            return;
          }
          const next = pathname === "/masuk" ? "/" : "/laporan";
          router.push(next);
        } else {
          setError(result.error ?? "Gagal mendaftar. Coba lagi.");
        }
      }
    } catch {
      setError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
            <p className="text-[#6B7280]">Memuat sesi...</p>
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
              Daftar Akun TEMUBALIK
            </h1>
            <p className="text-[#6B7280] text-center mb-8">
              Buat akun baru untuk melapor dan mengelola barang Anda.
            </p>

            {error && (
              <div
                className="mb-6 p-4 rounded-xl bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5] text-sm"
                role="alert"
              >
                {error}
              </div>
            )}

            <div className="flex items-center gap-2 mb-6">
              <button
                type="button"
                onClick={() => setUseSupabase(false)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  !useSupabase
                    ? "text-white bg-[#13527D] shadow-sm"
                    : "text-[#6B7280] bg-[#F3F4F6] hover:bg-[#E5E7EB]"
                }`}
              >
                Akun TEMUBALIK (legacy)
              </button>
              <button
                type="button"
                onClick={() => setUseSupabase(true)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  useSupabase
                    ? "text-white bg-[#13527D] shadow-sm"
                    : "text-[#6B7280] bg-[#F3F4F6] hover:bg-[#E5E7EB]"
                }`}
              >
                Akun Supabase (UUID)
              </button>
            </div>

            {showVerificationModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center border border-[#E5E7EB]">
                  <div className="mx-auto mb-5">
                    <svg
                      className="w-14 h-14 text-[#13527D] animate-pulse"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                      />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-[#111827] mb-2">
                    Cek email kamu!
                  </h2>
                  <p className="text-[#6B7280] text-sm mb-3">
                    Tautan verifikasi sudah dikirim ke
                  </p>
                  <p className="font-semibold text-[#13527D] text-sm mb-5">
                    {email}
                  </p>
                  <p className="text-[#6B7280] text-sm mb-4">
                    Buka inbox email kamu dan klik tautan verifikasi untuk
                    mengaktifkan akun TEMUBALIK.
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mb-6">
                    Jika email tidak ditemukan, silakan periksa folder Spam atau
                    Promosi.
                  </p>
                  <button
                    onClick={() => setShowVerificationModal(false)}
                    className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5"
                  >
                    Saya Mengerti
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Nama Lengkap <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Andi Pratama"
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
              </div>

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
                    const v = e.target.value.toLowerCase().replace(
                      /[^a-z0-9_-]/g,
                      ""
                    );
                    setUsername(v);
                  }}
                  placeholder="contoh: erlangga27"
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
                <p className="text-xs text-[#6B7280]">
                  3–30 karakter, huruf kecil, angka, underscore (_), dan strip
                  (-)
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Email <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@contoh.com"
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Nomor Telepon
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={nomorTelepon}
                  onChange={(e) => setNomorTelepon(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Password <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <svg
                      className="w-4 h-4 mr-2 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    Memproses...
                  </>
                ) : (
                  "Daftar"
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[#6B7280]">
              Sudah punya akun?{" "}
              <Link
                href="/masuk"
                className="font-medium text-[#13527D] hover:underline transition-colors"
              >
                Masuk di sini
              </Link>
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
