"use client";

import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/components/AuthProvider";

function MasukContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const verified = searchParams.get("verified");
  const { login, isLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const result = await login(email, password);
      if (result.success) {
        const next = pathname === "/daftar" ? "/laporan" : "/";
        router.push(next);
      } else {
        setError(result.error ?? "Gagal masuk. Coba lagi.");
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
              Masuk ke TEMUBALIK
            </h1>
            <p className="text-[#6B7280] text-center mb-8">
              Selamat datang kembali. Masuk untuk melanjutkan.
            </p>

            {verified === "1" && (
              <div
                className="mb-6 p-4 rounded-xl bg-[#F0FDF4] text-[#166534] border border-[#86EFAC] text-sm flex items-start gap-3"
                role="status"
              >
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
                    Email berhasil diverifikasi!
                  </h3>
                  <p className="text-[11px] text-[#166534]/80 mt-0.5">
                    Silakan masuk dengan email dan password Anda.
                  </p>
                </div>
              </div>
            )}
            {error && (
              <div
                className="mb-6 p-4 rounded-xl bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5] text-sm"
                role="alert"
              >
                {error}
              </div>
            )}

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

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Password <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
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
                {isSubmitting ? "Masuk..." : "Masuk"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[#6B7280]">
              Belum punya akun?{" "}
              <Link
                href="/daftar"
                className="font-medium text-[#13527D] hover:underline transition-colors"
              >
                Daftar sekarang
              </Link>
            </p>
            <p className="mt-2 text-center text-sm text-[#6B7280]">
              Lupa password?{" "}
              <Link
                href="/auth/lupa-sandi"
                className="font-medium text-[#13527D] hover:underline transition-colors"
              >
                Atur ulang password
              </Link>
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function MasukPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
            <p className="text-[#6B7280]">Memuat sesi...</p>
          </div>
        </main>
        <Footer />
      </div>
    }>
      <MasukContent />
    </Suspense>
  );
}
