"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import ActionButton from "./Actionbutton";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReportImage from "@/components/ReportImage";
import { useAuth } from "@/components/AuthProvider";
import {
  getReportById,
  isSameUser,
  ReportItem,
  deleteReport,
  saveClaim,
  canClaimReport,
  getClaimsByReportId,
  ClaimStatus,
} from "@/lib/data";
import { getReportOwnerUsername } from "@/lib/supabase/auth";
import { getReportByIdDb, deleteReportDb } from "@/lib/supabase/reports";

export default function DetailLaporanWrapper() {
  const router = useRouter();

  const handleBack = useCallback(() => {
    router.push("/laporan");
  }, [router]);

  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <button
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </button>
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Memuat Laporan</h1>
              <p className="text-[#6B7280] mb-6">
                Laporan yang Anda cari sedang dimuat.
              </p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    }
  >
    <DetailLaporanContent />
  </Suspense>
  );
}

function DetailLaporanContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [report, setReport] = useState<ReportItem | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showClaimDialog, setShowClaimDialog] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [existingClaim, setExistingClaim] = useState<ClaimStatus | null>(null);
  const [showContactDialog, setShowContactDialog] = useState(false);
  const [ownerUsername, setOwnerUsername] = useState<string | null>(null);
  const [isDbReport, setIsDbReport] = useState<boolean | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  // Rute internal yang diizinkan sebagai sumber navigasi kembali.
  // Hanya path yang dimiliki aplikasi, mencegah open redirect.
  const ALLOWED_BACK_ROUTES = ["/", "/dashboard", "/laporan", "/laporan/baru"];

  const fromParam = searchParams.get("from");
  const backRoute =
    fromParam && ALLOWED_BACK_ROUTES.includes(fromParam)
      ? fromParam
      : "/laporan";

  const handleBack = useCallback(() => {
    router.push(backRoute);
  }, [router, backRoute]);

  useEffect(() => {
    if (!id) {
      setReport(null);
      setIsLoadingReport(false);
      setReportError(null);
      return;
    }

    let cancelled = false;

    async function fetchReport() {
      setIsLoadingReport(true);
      setReportError(null);

      // 1. Cari di Supabase terlebih dahulu (data asli prioritas)
      try {
        const dbFound = await getReportByIdDb(id);
        if (!cancelled && dbFound) {
          setReport(dbFound);
          setIsDbReport(true);
          setIsLoadingReport(false);
          return;
        }
      } catch (err) {
        // Jika Supabase gagal, lanjutkan ke fallback localStorage
        if (!cancelled) {
          setReportError(
            err instanceof Error ? err.message : "Gagal memuat laporan dari server."
          );
        }
      }

      // 2. Fallback ke localStorage untuk laporan legacy
      const localFound = getReportById(id);
      if (!cancelled && localFound) {
        setReport(localFound);
        setIsDbReport(false);
        setIsLoadingReport(false);
        return;
      }

      if (!cancelled) {
        setReport(null);
        setIsLoadingReport(false);
      }
    }

    fetchReport();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Ambil username pemilik laporan via RPC (identitas publik)
  useEffect(() => {
    if (!id) return;
    getReportOwnerUsername(id).then((username) => {
      setOwnerUsername(username);
    });
  }, [id]);

  useEffect(() => {
    if (!id || !user) return;
    const claims = getClaimsByReportId(id);
    const userClaim = claims.find((c) => isSameUser(c.claimerId, user.id));
    if (userClaim) {
      setExistingClaim(userClaim.status);
    } else {
      setExistingClaim(null);
    }
  }, [id, user]);

  if (isLoadingReport) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <button
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </button>
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Memuat Laporan</h1>
              <p className="text-[#6B7280] mb-6">
                Mohon tunggu sebentar...
              </p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (reportError) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <button
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </button>
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Gagal Memuat Laporan</h1>
              <p className="text-[#6B7280] mb-6">{reportError}</p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <button
              onClick={handleBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </button>
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Laporan Tidak Ditemukan</h1>
              <p className="text-[#6B7280] mb-6">
                Laporan yang Anda cari tidak tersedia atau sudah dihapus.
              </p>
              <button
                onClick={handleBack}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline"
              >
                Kembali ke Daftar Laporan
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isLost = report.status === "hilang";
  // Hanya pemilik laporan (yang memiliki userId yang cocok melalui identity mapping) yang boleh mengedit/menghapus.
  const isOwner = Boolean(
    user && report.userId && isSameUser(report.userId ?? '', user.id)
  );
  // Laporan lama tanpa userId tidak dapat diedit/dihapus.
  const canEdit = isOwner && Boolean(report.userId);
  const canDelete = isOwner && Boolean(report.userId);
  const canClaim = Boolean(
    user &&
    !isOwner &&
    Boolean(report.userId) &&
    !report.completed &&
    !existingClaim
  );

  const canContact = Boolean(
    user &&
    !isOwner &&
    Boolean(report.userId) &&
    !report.completed &&
    Boolean(ownerUsername)
  );

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      // Gunakan fungsi delete yang sesuai dengan sumber laporan
      let success = false;
      if (isDbReport) {
        success = await deleteReportDb(report.id);
      } else {
        success = await deleteReport(report.id);
      }
      if (success) {
        handleBack();
      } else {
        setIsDeleting(false);
        setShowDeleteDialog(false);
        alert("Gagal menghapus laporan. Coba lagi.");
      }
    } catch {
      setIsDeleting(false);
      setShowDeleteDialog(false);
      alert("Gagal menghapus laporan. Coba lagi.");
    }
  };

  const handleOpenClaimDialog = () => {
    if (!user) {
      router.replace("/masuk");
      return;
    }
    const can = canClaimReport(id, user.id);
    if (!can.allowed) {
      alert(can.reason ?? "Tidak dapat mengajukan klaim.");
      return;
    }
    setShowClaimDialog(true);
  };

  const handleCloseClaimDialog = () => {
    setShowClaimDialog(false);
    setClaimMessage("");
  };

  const handleSubmitClaim = async () => {
    if (!user) return;
    if (!claimMessage.trim()) return;

    setIsSubmitting(true);

    try {
      const claim = saveClaim(
        id,
        user.id,
        user.username ?? "",
        "",
        claimMessage.trim()
      );

      if (!claim) {
        alert("Gagal mengajukan klaim. Coba lagi.");
        setIsSubmitting(false);
        return;
      }

      setExistingClaim("pending");
      setShowClaimDialog(false);
      setClaimMessage("");
    } catch {
      alert("Gagal mengajukan klaim. Coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />

      <main className="flex-1 py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

          <button
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
          >
            ← Kembali ke daftar laporan
          </button>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

            <div className="overflow-hidden rounded-2xl">
              <ReportImage
                report={report}
                className="w-full h-80 object-cover"
              />
            </div>

            <div>
              <span
                className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${
                  isLost
                    ? "bg-red-100 text-red-700"
                    : "bg-green-100 text-green-700"
                }`}
              >
                {isLost ? "Hilang" : "Ditemukan"}
              </span>

              <h1 className="text-3xl font-bold text-[#111827] mt-4 mb-4">
                {report.judul}
              </h1>

              <p className="text-[#4B5563] leading-relaxed mb-6">
                {report.deskripsi}
              </p>

              <div className="space-y-4 border-t border-gray-200 pt-6">
                <div>
                  <p className="text-sm text-gray-500">Kategori</p>
                  <p className="font-semibold">
                    {report.kategori}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-gray-500">Lokasi</p>
                  <p className="font-semibold">
                    {report.lokasi}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-gray-500">Tanggal laporan</p>
                  <p className="font-semibold">
                    {report.tanggal}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-gray-500">Dilaporkan oleh</p>
                  <p className="font-semibold">
                    {ownerUsername ?? "Pengguna TEMUBALIK"}
                    {isOwner && user && isSameUser(report.userId ?? '', user.id) && (
                      <span className="ml-2 text-xs font-normal text-[#13527D] bg-[#13527D]/10 px-2 py-0.5 rounded-full border border-[#13527D]/20">
                        Anda (pemilik)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-8 space-y-3">
                {existingClaim ? (
                  <div className="flex flex-col gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded text-[11px] font-semibold ${
                        existingClaim === "pending"
                          ? "bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5]"
                          : existingClaim === "approved"
                          ? "bg-[#F0FDF4] text-[#166534] border border-[#86EFAC]"
                          : "bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          existingClaim === "pending"
                            ? "bg-[#C2410C]"
                            : existingClaim === "approved"
                            ? "bg-[#166534]"
                            : "bg-[#6B7280]"
                        }`}
                        aria-hidden="true"
                      />
                      {existingClaim === "pending"
                        ? "Klaim Anda menunggu persetujuan"
                        : existingClaim === "approved"
                        ? "Klaim Anda disetujui"
                        : "Klaim Anda ditolak"}
                    </span>
                  </div>
                ) : canClaim ? (
                  <ActionButton
                    isLost={isLost}
                    onClick={handleOpenClaimDialog}
                    disabled={isSubmitting}
                    loading={isSubmitting}
                  />
                ) : null}

                {canContact && ownerUsername ? (
                  <button
                    type="button"
                    onClick={() => setShowContactDialog(true)}
                    className="block w-full text-center px-6 py-3 border border-[#13527D] text-[#13527D] rounded-xl font-semibold hover:bg-[#13527D]/5 transition-colors"
                  >
                    Hubungi Pelapor
                  </button>
                ) : null}

                {canEdit ? (
                  <Link
                    href={`/laporan/${id}/edit`}
                    className="block text-center px-6 py-3 border border-[#13527D] text-[#13527D] rounded-xl font-semibold hover:bg-[#13527D]/5 transition-colors"
                  >
                    Edit Laporan
                  </Link>
                ) : null}

                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteDialog(true)}
                    className="block w-full text-center px-6 py-3 border border-[#13527D] text-[#13527D] rounded-xl font-semibold hover:bg-[#13527D]/5 transition-colors"
                  >
                    Hapus Laporan
                  </button>
                ) : null}

                <button
                  onClick={handleBack}
                  className="block text-center px-6 py-3 border border-[#13527D] text-[#13527D] rounded-xl font-semibold hover:bg-blue-50 transition-colors"
                >
                  Kembali ke laporan
                </button>
              </div>
            </div>

          </div>
        </div>
      </main>

      <Footer />

      {showDeleteDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-[#111827] mb-2">
              Hapus Laporan
            </h2>
            <p className="text-[#6B7280] mb-6">
              Apakah Anda yakin ingin menghapus laporan
              <span className="font-semibold">{`"${report.judul}"`}</span>?
              Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteDialog(false)}
                className="flex-1 py-3 text-sm font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F3F4F6] transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex-1 py-3 text-sm font-medium text-white bg-[#13527D] rounded-xl hover:bg-[#0E4164] transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isDeleting ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClaimDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-[#111827] mb-2">
              Ajukan Klaim
            </h2>
            <p className="text-[#6B7280] mb-6">
              Berikan pesan kepada pemilik laporan mengenai barang
              <span className="font-semibold">{`"${report.judul}"`}</span>.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitClaim();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-semibold text-[#111827] mb-1">
                  Nama Anda
                </label>
                <p className="text-sm text-[#6B7280] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                  {user?.username ?? ""}
                </p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#111827] mb-1">
                  Pesan untuk Pemilik
                </label>
                <textarea
                  value={claimMessage}
                  onChange={(e) => setClaimMessage(e.target.value)}
                  rows={4}
                  placeholder="Tuliskan pesan Anda kepada pemilik laporan..."
                  className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-lg focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCloseClaimDialog}
                  disabled={isSubmitting}
                  className="flex-1 py-3 text-sm font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !claimMessage.trim()}
                  className="flex-1 py-3 text-sm font-semibold text-white bg-[#13527D] rounded-lg hover:bg-[#0e3f62] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Mengajukan..." : "Ajukan Klaim"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showContactDialog && ownerUsername && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-[#111827] mb-2">
              Kontak Pemilik Laporan
            </h2>
            <p className="text-[#6B7280] mb-6">
              Informasi kontak pemilik laporan
              <span className="font-semibold">{`"${report.judul}"`}</span>.
            </p>
            <div className="space-y-3">
              <div>
                <p className="text-sm text-[#6B7280] font-semibold">Username</p>
                <p className="text-sm text-[#111827] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                  {ownerUsername}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowContactDialog(false)}
              className="w-full py-3 text-sm font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F3F4F6] transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
