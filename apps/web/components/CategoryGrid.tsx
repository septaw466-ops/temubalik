"use client";

import Link from "next/link";

import { CATEGORIES } from "@/lib/data";

export default function CategoryGrid() {
  return (
    <section id="kategori" className="py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] mb-3">
            Kategori Barang
          </h2>
          <p className="text-[#6B7280]">
            Pilih jenis barang yang hilang atau ditemukan untuk memudahkan pencarian.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              href={`/laporan?kategori=${cat.id}`}
              className="group relative flex flex-col items-center justify-center px-4 py-6 rounded-2xl border border-transparent bg-white transition-all hover:border-[#E5E7EB] hover:shadow-md hover:-translate-y-1 cursor-pointer"
            >
              <div className="mb-3 h-12 w-12 rounded-xl flex items-center justify-center text-2xl bg-[#F7F9FC] group-hover:bg-[#13527D]/5 transition-colors">
                <span>{cat.icon}</span>
              </div>
              <h3 className="text-sm font-semibold text-[#111827] group-hover:text-[#13527D] transition-colors leading-none">
                {cat.label}
              </h3>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
