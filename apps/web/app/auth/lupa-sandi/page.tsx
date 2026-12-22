"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/client";

export default function LupaSandiPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "invalid_link") {
      setError(
        "Link reset password sudah tidak valid, sudah digunakan, atau kedaluwarsa. Silakan minta link reset password yang baru.",
      );
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (!email || !email.trim()) {
      setError("Email wajib diisi.");
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError("Format email tidak valid.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/confirm?type=recovery`,
      });

      if (error) {
        // Jangan membocorkan apakah email terdaftar atau tidak
        setError("Gagal mengirim permintaan reset password. Coba lagi nanti.");
      } else {
        setSuccess(true);
      }
    } catch {
      setError("Terjadi kesalahan. Coba lagi nanti.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1">
        <div className="max-w-md mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            {success ? (
              <>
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
                      Permintaan dikirim
                    </h3>
                    <p className="text-[11px] text-[#166534]/80 mt-0.5">
                      Jika email Anda terdaftar, tautan reset password akan
                      dikirim ke inbox Anda.
                    </p>
                  </div>
                </div>
                <Link
                  href="/masuk"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline"
                >
                  Kembali ke masuk <span aria-hidden="true">→</span>
                </Link>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-bold text-[#111827] text-center mb-2">
                  Lupa Password
                </h1>
                <p className="text-[#6B7280] text-center mb-8">
                  Masukkan email akun Anda untuk menerima tautan reset password.
                </p>
                {error && (
                  <div
                    className="mb-6 p-4 rounded-xl bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5] text-sm"
                    role="alert"
                  >
                    {error}
                  </div>
                )}
                <p className="mb-6 text-center text-sm text-[#6B7280]">
                  Buka tautan setelah email diterima. Gunakan browser atau
                  perangkat yang sama dengan saat meminta reset password. Jika
                  tautan tidak valid, silakan minta tautan baru di bawah ini.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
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
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? "Mengirim..." : "Kirim Tautan Reset"}
                  </button>
                </form>
                <p className="mt-6 text-center text-sm text-[#6B7280]">
                  Sudah ingat password?{" "}
                  <Link
                    href="/masuk"
                    className="font-medium text-[#13527D] hover:underline transition-colors"
                  >
                    Masuk sekarang
                  </Link>
                </p>
                <p className="mt-2 text-center text-sm text-[#6B7280]">
                  Belum punya akun?{" "}
                  <Link
                    href="/daftar"
                    className="font-medium text-[#13527D] hover:underline transition-colors"
                  >
                    Daftar sekarang
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}