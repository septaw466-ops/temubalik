"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import ReportImage from "@/components/ReportImage";
import {
  ReportItem,
  getAllReports,
  reportSortTime,
} from "@/lib/data";
import { getAllReportsDb } from "@/lib/supabase/reports";

const statusConfig: Record<string, { label: string; bg: string; text: string; border: string }> = {
  hilang: {
    label: "Hilang",
    bg: "bg-[#FEF3F2]",
    text: "text-[#C2410C]",
    border: "border-[#FCA5A5]",
  },
  ditemukan: {
    label: "Ditemukan",
    bg: "bg-[#F0FDF4]",
    text: "text-[#166534]",
    border: "border-[#86EFAC]",
  },
};

export default function ReportList() {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<Error | null>(null);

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
      const merged = [...dbReports, ...localReports.filter((r) => !dbIds.has(r.id))];

      // Urutkan terbaru ke terlama
      merged.sort((a, b) => reportSortTime(b) - reportSortTime(a));

      if (!cancelled) {
        setReports(merged);
        setDbLoading(false);
      }
    }

    loadReports();

    const handleStorage = () => loadReports();
    window.addEventListener("storage", handleStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Urutkan terbaru ke terlama menggunakan reportSortTime (createdAt atau
  // fallback ID numerik untuk laporan lama). Konsisten dengan /laporan.
  const sortedReports = [...reports].sort((a, b) => {
    return reportSortTime(b) - reportSortTime(a);
  });
  const latestReports = sortedReports.slice(0, 6);

  return (
    <section id="laporan" className="py-16 bg-[#F7F9FC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-10 gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] mb-1">
              Laporan Terbaru
            </h2>
            <p className="text-[#6B7280]">
              {latestReports.length} laporan aktif dari komunitas TEMUBALIK
            </p>
          </div>
          <Link
            href="/laporan"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#13527D] hover:underline transition-colors"
          >
            Lihat semua laporan
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {latestReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ReportCard({ report }: { report: ReportItem }) {
  const status = statusConfig[report.status];

  return (
    <Link
      href={`/laporan/${report.id}?from=/laporan`}
      className="group block bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden hover:shadow-xl hover:border-[#13527D]/30 transition-all hover:-translate-y-1 cursor-pointer"
    >
      <div className="relative h-48 overflow-hidden">
        <ReportImage
          report={report}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full {status.bg} {status.border} {status.text} text-xs font-semibold shadow-sm">
          <span
            className={`w-2 h-2 rounded-full ${
              status.text === "text-[#C2410C]" ? "bg-[#C2410C]" : "bg-[#166534]"
            }`}
            aria-hidden="true"
          ></span>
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
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V8m0 8l-4-4m4 4l4-4" />
          </svg>
        </div>
      </div>
    </Link>
  );
}
