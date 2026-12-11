"use client";

import Link from "next/link";

export default function Hero() {
  return (
    <section className="relative pt-20 pb-24 lg:pt-32 lg:pb-32 overflow-hidden">
      {/* Decorative background circles */}
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-[#13527D]/10 blur-[120px]"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] rounded-full bg-[#2879A7]/10 blur-[120px]"></div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="text-center lg:text-left space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#13527D]/20 text-[#13527D] text-sm font-semibold shadow-sm">
              🔍 Temukan Barang Hilang Anda
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-[#111827] leading-tight tracking-tight">
              Kembalikan barang hilang<br />
              <span className="text-[#13527D]">bersama komunitas TEMUBALIK</span>
            </h1>
            <p className="text-lg sm:text-xl text-[#4B5563] max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Platform komunitas untuk melaporkan barang hilang atau ditemukan.
              Temukan barang Anda kembali dengan cepat dan mudah bersama ribuan anggota komunitas.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <a
                href="#lapor"
                className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white bg-[#13527D] rounded-lg shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 cursor-not-allowed opacity-90"
              >
                Lapor Barang Hilang
                <svg
                  className="ml-2 w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </a>
              <Link
                href="/laporan"
                className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-[#13527D] bg-white border border-[#E5E7EB] rounded-lg shadow-sm hover:border-[#13527D] hover:bg-[#13527D]/5 transition-colors"
              >
                Lihat Laporan
              </Link>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-[#13527D]/90 to-[#2879A7]/90 rounded-2xl shadow-2xl"></div>
              <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&h=600&fit=crop')] bg-cover bg-center opacity-30 rounded-2xl mix-blend-multiply"></div>
              <div className="relative flex items-end p-8">
                <div className="bg-white/90 backdrop-blur p-4 rounded-xl shadow-lg max-w-sm border border-white/30">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="h-8 w-8 rounded-full bg-[#13527D] flex items-center justify-center text-white font-bold text-xs">
                      T
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">TEMUBALIK</p>
                      <p className="text-xs text-[#6B7280]">Terdaftar sejak 2024</p>
                    </div>
                  </div>
                  <p className="text-sm text-[#4B5563]">
                    &ldquo;Saya kehilangan dompet saya di kampus, dan dalam 2 jam dompet itu dikembalikan melalui TEMUBALIK. Sangat membantu!&rdquo;
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[#13527D]">— Andi, Mahasiswa Teknik Informatika <span className="text-[#6B7280] text-xs ml-1">(contoh)</span></p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
