"use client";

import { useState } from "react";

export default function SearchBar() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("semua");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // Fungsi pencarian akan dihubungkan ke halaman laporan di tahap selanjutnya
    console.log("Mencari:", query, "Kategori:", category);
  };

  return (
    <section
      id="search"
      className="py-16 bg-[#F7F9FC] border-y border-[#E5E7EB]"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] mb-3">
            Cari barang hilang atau ditemukan
          </h2>
          <p className="text-[#6B7280]">
            Masukkan nama barang dan pilih kategori untuk mulai mencari.
          </p>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-3 relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Misal: dompet, kunci, laptop, KTM..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3.5 text-sm text-[#111827] bg-white border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all shadow-sm placeholder-[#9CA3AF]"
              />
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-5 5A1 1 0 0112 17a1 1 0 01-.707-.293l-5-5A1 1 0 013 12.586V4z" />
                </svg>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full pl-10 pr-10 py-3.5 text-sm text-[#111827] bg-white border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all shadow-sm appearance-none cursor-pointer"
              >
                <option value="semua">Semua Kategori</option>
                <option value="elektronik">Elektronik</option>
                <option value="dompet">Dompet & Kartu</option>
                <option value="kunci">Kunci</option>
                <option value="dokumen">Dokumen</option>
                <option value="tas">Tas & Ransel</option>
                <option value="sepatu">Sepatu & Sandal</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5"
          >
            Cari Sekarang
          </button>
        </form>
      </div>
    </section>
  );
}
