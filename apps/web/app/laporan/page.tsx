"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, useMemo, useEffect, useCallback } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReportImage from "@/components/ReportImage";
import {
  CATEGORIES,
  ReportItem,
  ReportStatus,
  getAllReports,
  reportSortTime,
} from "@/lib/data";
import { getAllReportsDb } from "@/lib/supabase/reports";

const STATUS_FILTERS: { value: ReportStatus | "semua"; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "hilang", label: "Hilang" },
  { value: "ditemukan", label: "Ditemukan" },
];

const statusConfig: Record<string, { label: string; bg: string; text: string; border: string; dot: string }> = {
  hilang: {
    label: "Hilang",
    bg: "bg-[#FEF3F2]",
    text: "text-[#C2410C]",
    border: "border-[#FCA5A5]",
    dot: "bg-[#C2410C]",
  },
  ditemukan: {
    label: "Ditemukan",
    bg: "bg-[#F0FDF4]",
    text: "text-[#166534]",
    border: "border-[#86EFAC]",
    dot: "bg-[#166534]",
  },
};

export default function LaporanPage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Memuat Laporan</h1>
              <p className="text-[#6B7280]">Mohon tunggu sebentar...</p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    }>
      <LaporanPageContent />
    </Suspense>
  );
}

function LaporanPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlCategory = searchParams.get("kategori") ?? "semua";
  const urlStatus = (searchParams.get("status") as ReportStatus | "semua") ?? "semua";
  const urlSearch = searchParams.get("q") ?? "";

  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [categoryFilter, setCategoryFilter] = useState(urlCategory);
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "semua">(urlStatus);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<Error | null>(null);

  const hasActiveFilters =
    searchQuery !== "" || categoryFilter !== "semua" || statusFilter !== "semua";

  const resetFilters = () => {
    setSearchQuery("");
    setCategoryFilter("semua");
    setStatusFilter("semua");
    const params = new URLSearchParams();
    params.set("kategori", "semua");
    params.set("status", "semua");
    params.set("q", "");
    router.replace(`/laporan?${params.toString()}`);
  };

  useEffect(() => {
    let cancelled = false;

    async function loadReports() {
      setDbLoading(true);
      setDbError(null);

      // Ambil laporan dari Supabase DB
      let dbReports: ReportItem[] = [];
      try {
        dbReports = await getAllReportsDb();
      } catch (err) {
        setDbError(err instanceof Error ? err : new Error("Gagal memuat laporan dari server."));
        dbReports = [];
      }

      // Ambil laporan legacy dari localStorage
      const localReports = getAllReports();

      // Gabungkan: prioritaskan Supabase DB, deduplikasi berdasarkan id
      const dbIds = new Set(dbReports.map((r) => r.id));
      let merged = [...dbReports, ...localReports.filter((r) => !dbIds.has(r.id))];

      // Urutkan seluruh hasil berdasarkan waktu pembuatan terbaru (descending)
      merged.sort((a, b) => reportSortTime(b) - reportSortTime(a));

      if (!cancelled) {
        setAllReports(merged);
        setDbLoading(false);
      }
    }

    loadReports();

    return () => {
      cancelled = true;
    };
  }, []);

  // URL adalah sumber utama state kategori. Sinkronisasi nilai kategori dari
  // parameter URL ke state agar tombol kategori aktif dan daftar laporan tetap
  // sinkron saat navigasi sisi klien mengubah parameter kategori.
  useEffect(() => {
    setCategoryFilter(urlCategory);
  }, [urlCategory]);

  const updateUrlParams = useCallback(
    (category: string, status: ReportStatus | "semua", query: string) => {
      const params = new URLSearchParams();
      if (category === "semua") {
        params.delete("kategori");
      } else {
        params.set("kategori", category);
      }
      if (status === "semua") {
        params.delete("status");
      } else {
        params.set("status", status);
      }
      if (query === "") {
        params.delete("q");
      } else {
        params.set("q", query);
      }
      router.replace(`/laporan?${params.toString()}`);
    },
    [router]
  );

  const filteredReports = useMemo(() => {
    return allReports.filter((report) => {
      const matchesSearch = report.judul.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = categoryFilter === "semua" || report.kategori === categoryFilter;
      const matchesStatus = statusFilter === "semua" || report.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [allReports, searchQuery, categoryFilter, statusFilter]);

  const handleCategoryChange = useCallback(
    (category: string) => {
      setCategoryFilter(category);
      updateUrlParams(category, statusFilter, searchQuery);
    },
    [statusFilter, searchQuery, updateUrlParams]
  );

  const handleStatusChange = useCallback(
    (status: ReportStatus | "semua") => {
      setStatusFilter(status);
      updateUrlParams(categoryFilter, status, searchQuery);
    },
    [categoryFilter, searchQuery, updateUrlParams]
  );

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setSearchQuery(value);
      updateUrlParams(categoryFilter, statusFilter, value);
    },
    [categoryFilter, statusFilter, updateUrlParams]
  );

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors mb-4"
              >
                ← Kembali ke Beranda
              </Link>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] mt-2 tracking-tight">
                Daftar Laporan
              </h1>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-sm p-6 mb-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Search */}
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
                <input
                  type="text"
                  placeholder="Cari nama barang..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  className="w-full pl-10 pr-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all placeholder-[#9CA3AF]"
                />
              </div>

              {/* Category Filter */}
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-5 5A1 1 0 0112 17a1 1 0 01-.707-.293l-5-5A1 1 0 013 12.586V4z"
                    />
                  </svg>
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full pl-10 pr-10 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all shadow-sm appearance-none cursor-pointer"
                >
                  <option value="semua">Semua Kategori</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    />
                  </svg>
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => handleStatusChange(e.target.value as ReportStatus | "semua")}
                  className="w-full pl-10 pr-10 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all shadow-sm appearance-none cursor-pointer"
                >
                  {STATUS_FILTERS.map((filter) => (
                    <option key={filter.value} value={filter.value}>{filter.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Results Header */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-[#111827]">
              {filteredReports.length} laporan ditemukan
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors"
              >
                Reset Filter
              </button>
            )}
          </div>

          {/* Report Grid */}
          {filteredReports.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-full bg-[#F7F9FC] flex items-center justify-center text-4xl mx-auto mb-4">
                🔍
              </div>
              <h3 className="text-xl font-bold text-[#111827] mb-2">
                Barang tidak ditemukan
              </h3>
              <p className="text-[#6B7280] max-w-md mx-auto">
                Coba ubah kata kunci pencarian atau pilih filter yang berbeda.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredReports.map((report) => (
                <ReportCard key={report.id} report={report} />
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function ReportCard({ report }: { report: ReportItem }) {
  const status = statusConfig[report.status];

  return (
    <Link
      href={`/laporan/${report.id}?from=/laporan`}
      className="group block bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden hover:shadow-xl hover:border-[#13527D]/30 transition-all hover:-translate-y-1"
    >
      <div className="relative h-48 overflow-hidden">
        <ReportImage
          report={report}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full {status.bg} {status.border} {status.text} text-xs font-semibold shadow-sm">
          <span className={`w-2 h-2 rounded-full ${status.dot}`} aria-hidden="true"></span>
          {status.label}
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-[#6B7280] uppercase tracking-wider">
            {report.kategori.replace("_", " ").toUpperCase()}
          </span>
          <span className="text-xs font-medium text-[#13527D]">{report.tanggal}</span>
        </div>
        <h3 className="text-lg font-bold text-[#111827] mb-2 leading-tight group-hover:text-[#13527D] transition-colors">
          {report.judul}
        </h3>
        <p className="text-sm text-[#4B5563] line-clamp-2 mb-4">
          {report.deskripsi}
        </p>
        <div className="flex items-center justify-between pt-4 border-t border-[#F3F4F6]">
          <span className="text-xs font-semibold text-[#111827]">{report.lokasi}</span>
          <svg
            className="w-4 h-4 text-[#13527D]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 17h8m0 0V8m0 8l-4-4m4 4l4-4"
            />
          </svg>
        </div>
      </div>
    </Link>
  );
}
