"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReportImage from "@/components/ReportImage";
import { useAuth } from "@/components/AuthProvider";
import {
  getAllReports,
  getReportById,
  ReportItem,
  ReportStatus,
  deleteReport,
  reportSortTime,
  isSameUser,
} from "@/lib/data";
import { getAllReportsDb, deleteReportDb, getReportByIdDb } from "@/lib/supabase/reports";

const statusConfig: Record<
  ReportStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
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

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      router.replace("/masuk");
      return;
    }
    let cancelled = false;

    const load = async () => {
      // Ambil laporan dari Supabase DB
      let dbReports: ReportItem[] = [];
      try {
        dbReports = await getAllReportsDb();
      } catch {
        dbReports = [];
      }

      // Ambil laporan legacy dari localStorage
      const localReports = getAllReports();

      // Gabungkan: prioritaskan Supabase DB, deduplikasi berdasarkan id
      const dbIds = new Set(dbReports.map((r) => r.id));
      const merged = [
        ...dbReports,
        ...localReports.filter((r) => !dbIds.has(r.id)),
      ];

      // Urutkan terbaru ke terlama setelah digabungkan
      merged.sort((a, b) => reportSortTime(b) - reportSortTime(a));

      // Filter hanya laporan milik pengguna yang login
      const own = merged.filter(
        (r) => isSameUser(r.userId ?? '', user.id)
      );

      if (!cancelled) {
        setReports(own);
        setIsLoading(false);
      }
    };

    load();

    const handleStorage = () => load();
    window.addEventListener("storage", handleStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", handleStorage);
    };
  }, [user, router]);

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  const handleDelete = async (id: string) => {
    setIsDeleting(id);
    try {
      // Tentukan sumber laporan sebelum menghapus
      let inDb = false;
      let dbCheckError = false;
      try {
        const dbReport = await getReportByIdDb(id);
        inDb = dbReport !== null;
      } catch {
        dbCheckError = true;
      }

      if (dbCheckError) {
        alert("Gagal memeriksa sumber laporan. Coba lagi.");
        return;
      }

      const inLocal = !!getReportById(id);

      let dbSuccess = true;  // default: tidak ada di Supabase, tidak perlu dihapus dari sana
      let localSuccess = true; // default: tidak ada di localStorage, tidak perlu dihapus dari sana

      if (inDb) {
        try {
          dbSuccess = await deleteReportDb(id);
        } catch {
          dbSuccess = false;
        }
      }

      if (inLocal) {
        try {
          localSuccess = await deleteReport(id);
        } catch {
          localSuccess = false;
        }
      }

      if (dbSuccess && localSuccess) {
        setReports((prev) => prev.filter((r) => r.id !== id));
      } else {
        alert("Gagal menghapus laporan. Coba lagi.");
      }
    } catch {
      alert("Gagal menghapus laporan. Coba lagi.");
    } finally {
      setIsDeleting(null);
    }
  };

  const total = reports.length;
  const hilang = reports.filter((r) => r.status === "hilang").length;
  const ditemukan = reports.filter((r) => r.status === "ditemukan").length;

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-[#6B7280]">Memuat...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
            <div>
              <h1 className="text-2xl font-bold text-[#111827] tracking-tight">
                Dashboard
              </h1>
              <p className="text-[#6B7280] text-sm mt-1">
                Kelola laporan barang yang Anda buat.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/laporan/baru"
                className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors"
              >
                Buat Laporan Baru
              </Link>
              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
              >
                Keluar
              </button>
            </div>
          </div>

          {/* Statistik ringkas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-10">
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
              <p className="text-[#6B7280] text-sm font-medium">Total Laporan</p>
              <p className="text-2xl font-bold text-[#111827] mt-1">{total}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
              <p className="text-[#6B7280] text-sm font-medium">Barang Hilang</p>
              <p className="text-2xl font-bold text-[#C2410C] mt-1">{hilang}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
              <p className="text-[#6B7280] text-sm font-medium">Barang Ditemukan</p>
              <p className="text-2xl font-bold text-[#166534] mt-1">{ditemukan}</p>
            </div>
          </div>

          {/* Daftar laporan milik pengguna */}
          <div>
            <h2 className="text-lg font-bold text-[#111827] mb-6">
              Laporan Anda
            </h2>

            {reports.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-lg p-12 text-center">
                <div className="mx-auto mb-4">
                  <svg
                    className="w-12 h-12 text-[#E5E7EB]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <h3 className="text-base font-semibold text-[#111827] mb-2">
                  Belum ada laporan
                </h3>
                <p className="text-[#6B7280] text-sm max-w-xs mx-auto">
                  Anda belum membuat laporan barang. Buat laporan pertama untuk memulai.
                </p>
                <Link
                  href="/laporan/baru"
                  className="mt-6 inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-[#13527D] border border-[#13527D] rounded-lg hover:bg-[#13527D] hover:text-white transition-colors"
                >
                  Buat Laporan Pertama
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((report) => (
                  <div
                    key={report.id}
                    className="bg-white border border-[#E5E7EB] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                      <div className="relative flex-shrink-0">
                        <ReportImage
                          report={report}
                          className="w-16 h-16 object-cover rounded-lg border border-[#E5E7EB]"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-base font-semibold text-[#111827] leading-tight">
                          {report.judul}
                        </h3>
                        <p className="text-[#6B7280] text-sm mt-0.5 line-clamp-1">
                          {report.lokasi}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${statusConfig[report.status].bg} ${statusConfig[report.status].text} border ${statusConfig[report.status].border}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${statusConfig[report.status].dot}`}
                              aria-hidden="true"
                            />
                            {statusConfig[report.status].label}
                          </span>
                          <span className="text-[#6B7280] text-xs">
                            {report.tanggal}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/laporan/${report.id}?from=/dashboard`}
                        className="px-4 py-2 text-sm font-semibold text-[#13527D] border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                      >
                        Lihat Detail
                      </Link>
                      <button
                        onClick={() => handleDelete(report.id)}
                        disabled={isDeleting === report.id}
                        className="px-4 py-2 text-sm font-semibold text-[#6B7280] border border-[#E5E7EB] rounded-lg hover:bg-[#FEF3F2] hover:text-[#C2410C] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isDeleting === report.id ? "Menghapus..." : "Hapus"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}