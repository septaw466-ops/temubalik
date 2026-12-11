"use client";

import { Suspense, useState, useEffect } from "react";
import ActionButton from "./Actionbutton";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReportImage from "@/components/ReportImage";
import { useAuth } from "@/components/AuthProvider";
import {
  getReportById,
  ReportItem,
  deleteReport,
  DUMMY_REPORTS,
  saveClaim,
  canClaimReport,
  getClaimsByReportId,
  ClaimStatus,
} from "@/lib/data";
import { getUserById, User } from "@/lib/auth";

export default function DetailLaporanWrapper() {
  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <Link
              href="/laporan"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </Link>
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
  const [ownerContact, setOwnerContact] = useState<User | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!id) return;
    const found = getReportById(id);
    setReport(found ?? null);

    if (found && found.userId) {
      const owner = getUserById(found.userId);
      setOwnerContact(owner ?? null);
    } else {
      setOwnerContact(null);
    }
  }, [id]);

  useEffect(() => {
    if (!id || !user) return;
    const claims = getClaimsByReportId(id);
    const userClaim = claims.find((c) => c.claimerId === user.id);
    if (userClaim) {
      setExistingClaim(userClaim.status);
    } else {
      setExistingClaim(null);
    }
  }, [id, user]);

  if (!report) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <Link
              href="/laporan"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
            >
              ← Kembali ke Daftar Laporan
            </Link>
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Laporan Tidak Ditemukan</h1>
              <p className="text-[#6B7280] mb-6">
                Laporan yang Anda cari tidak tersedia atau sudah dihapus.
              </p>
              <Link
                href="/laporan"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline"
              >
                Kembali ke Daftar Laporan
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isLost = report.status === "hilang";
  const isDummyReport = DUMMY_REPORTS.some((r) => r.id === report.id);
  // Hanya pemilik laporan (yang memiliki userId yang cocok) yang boleh mengedit/menghapus.
  const isOwner = Boolean(user && report.userId && report.userId === user.id);
  // Laporan dummy bawaan dan laporan lama tanpa userId tidak dapat diedit/dihapus.
  const canEdit = isOwner && !isDummyReport && Boolean(report.userId);
  const canDelete = isOwner && !isDummyReport && Boolean(report.userId);
  const canClaim = Boolean(
    user &&
    !isOwner &&
    !isDummyReport &&
    Boolean(report.userId) &&
    !report.completed &&
    !existingClaim
  );

  const canContact = Boolean(
    user &&
    !isOwner &&
    !isDummyReport &&
    Boolean(report.userId) &&
    !report.completed
  );

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const success = await deleteReport(report.id);
      if (success) {
        router.push("/laporan");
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
        user.nama,
        user.email,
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

          <Link
            href="/laporan"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline mb-8"
          >
            ← Kembali ke daftar laporan
          </Link>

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
                    {report.pelapor}
                    {isOwner && user && report.userId === user.id && (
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

                {canContact && ownerContact ? (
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

                <Link
                  href="/laporan"
                  className="block text-center px-6 py-3 border border-[#13527D] text-[#13527D] rounded-xl font-semibold hover:bg-blue-50 transition-colors"
                >
                  Kembali ke laporan
                </Link>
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
                  {user?.nama ?? ""}
                </p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#111827] mb-1">
                  Email Anda
                </label>
                <p className="text-sm text-[#6B7280] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                  {user?.email ?? ""}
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

      {showContactDialog && ownerContact && (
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
                <p className="text-sm text-[#6B7280] font-semibold">Nama</p>
                <p className="text-sm text-[#111827] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                  {ownerContact.nama}
                </p>
              </div>
              <div>
                <p className="text-sm text-[#6B7280] font-semibold">Email</p>
                <p className="text-sm text-[#111827] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                  {ownerContact.email}
                </p>
              </div>
              {ownerContact.nomorTelepon && (
                <div>
                  <p className="text-sm text-[#6B7280] font-semibold">Nomor Telepon</p>
                  <p className="text-sm text-[#111827] bg-[#F3F4F6] px-3 py-2 rounded border border-[#E5E7EB]">
                    {ownerContact.nomorTelepon}
                  </p>
                </div>
              )}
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
