"use client";

import { Suspense, useState, useCallback, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReportImage from "@/components/ReportImage";
import { useAuth } from "@/components/AuthProvider";
import {
  CATEGORIES,
  ReportItem,
  ReportStatus,
  getReportById,
  isSameUser,
  updateReport,
} from "@/lib/data";
import { getReportByIdDb, updateReportDb } from "@/lib/supabase/reports";
import { save as savePhoto, get as getPhoto, delete as deletePhoto } from "@/lib/photoStore";

const today = new Date().toISOString().split("T")[0];

type FormErrors = Partial<Record<keyof ReportItem, string>>;

export default function EditPageWrapper() {
  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Memuat Laporan</h1>
              <p className="text-[#6B7280]">
                Mohon tunggu sebentar...
              </p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    }
  >
    <EditPageContent />
  </Suspense>
  );
}

function EditPageContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  const [form, setForm] = useState<Omit<ReportItem, "id">>({
    judul: "",
    deskripsi: "",
    lokasi: "",
    tanggal: today,
    status: "hilang",
    gambar: "",
    kategori: "",
    pelapor: "",
  });

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stagingId, setStagingId] = useState<string | null>(null);
  const [originalReport, setOriginalReport] = useState<ReportItem | null>(null);
  const [isDbReport, setIsDbReport] = useState<boolean | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const stagingInProgressRef = useRef(false);

  const clearMessage = useCallback(() => {
    setSubmitMessage(null);
  }, []);

  const validateForm = useCallback((): boolean => {
    const nextErrors: FormErrors = {};

    if (!form.judul || !form.judul.trim()) {
      nextErrors.judul = "Judul barang wajib diisi.";
    } else if (form.judul.trim().length > 100) {
      nextErrors.judul = "Judul maksimal 100 karakter.";
    }

    if (!form.kategori) {
      nextErrors.kategori = "Kategori wajib dipilih.";
    }

    if (!form.status) {
      nextErrors.status = "Status wajib dipilih.";
    }

    if (!form.deskripsi || !form.deskripsi.trim()) {
      nextErrors.deskripsi = "Deskripsi wajib diisi.";
    } else if (form.deskripsi.trim().length > 1000) {
      nextErrors.deskripsi = "Deskripsi maksimal 1000 karakter.";
    }

    if (!form.lokasi || !form.lokasi.trim()) {
      nextErrors.lokasi = "Lokasi wajib diisi.";
    } else if (form.lokasi.trim().length > 200) {
      nextErrors.lokasi = "Lokasi maksimal 200 karakter.";
    }

    if (!form.tanggal) {
      nextErrors.tanggal = "Tanggal wajib diisi.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [form]);

  const handleInputChange = (key: keyof Omit<ReportItem, "id">, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof FormErrors]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as keyof FormErrors];
        return next;
      });
    }
  };

  const handleStatusChange = (value: ReportStatus) => {
    setForm((prev) => ({ ...prev, status: value }));
    if (errors.status) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.status;
        return next;
      });
    }
  };

  const handleKategoriChange = (value: string) => {
    setForm((prev) => ({ ...prev, kategori: value }));
    if (errors.kategori) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.kategori;
        return next;
      });
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);

    if (file) {
      if (!file.type.startsWith("image/")) {
        setErrors((prev) => ({ ...prev, gambar: "File harus berupa gambar." }));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrors((prev) => ({ ...prev, gambar: "Ukuran maksimal 5 MB." }));
        return;
      }
      // Bersihkan object URL preview sebelumnya jika ada.
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
      const preview = URL.createObjectURL(file);
      setImagePreview(preview);
      if (errors.gambar) {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.gambar;
          return next;
        });
      }
    } else {
      // Bersihkan object URL preview saat input dikosongkan.
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
      setImagePreview(null);
      setForm((prev) => ({ ...prev, gambar: originalReport?.gambar ?? "" }));
    }
  };

  useEffect(() => {
    if (!id) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;

    async function loadReport() {
      // 1. Coba Supabase terlebih dahulu (sumber utama)
      try {
        const dbReport = await getReportByIdDb(id);
        if (cancelled) return;
        if (dbReport) {
          // Hanya pemilik laporan yang boleh mengedit
          if (
            !user ||
            !dbReport.userId ||
            !isSameUser(dbReport.userId ?? '', user.id)
          ) {
            setIsLoading(false);
            return;
          }
          setOriginalReport(dbReport);
          setIsDbReport(true);
          setForm({
            judul: dbReport.judul,
            deskripsi: dbReport.deskripsi,
            lokasi: dbReport.lokasi,
            tanggal: dbReport.tanggal,
            status: dbReport.status,
            gambar: dbReport.gambar,
            kategori: dbReport.kategori,
            pelapor: user?.username ?? "",
          });
          setIsLoading(false);
          return;
        }
      } catch (err) {
        // Hanya fallback ke localStorage jika laporan tidak ditemukan di Supabase (PGRST116).
        // Error jaringan, auth, RLS, atau lainnya tidak boleh fallback secara diam-diam.
        const supabaseErr = err as { code?: string; message?: string };
        if (supabaseErr?.code !== 'PGRST116') {
          setReportError(supabaseErr?.message || "Gagal memuat laporan.");
          setIsLoading(false);
          return;
        }
      }

      // 2. Fallback ke laporan legacy dari localStorage (hanya untuk PGRST116)
      const localReport = getReportById(id);
      if (localReport && !cancelled) {
        if (
          !user ||
          !localReport.userId ||
          !isSameUser(localReport.userId ?? '', user.id)
        ) {
          setIsLoading(false);
          return;
        }
        if (!localReport.userId) {
          setIsLoading(false);
          return;
        }
        setOriginalReport(localReport);
        setIsDbReport(false);
        setForm({
          judul: localReport.judul,
          deskripsi: localReport.deskripsi,
          lokasi: localReport.lokasi,
          tanggal: localReport.tanggal,
          status: localReport.status,
          gambar: localReport.gambar,
          kategori: localReport.kategori,
          pelapor: user?.username ?? "",
        });
        setIsLoading(false);
        return;
      }

      if (!cancelled) {
        setIsLoading(false);
      }
    }

    loadReport();

    return () => {
      cancelled = true;
    };
  }, [id, user]);

  // Effect 1: Tandai komponen sebagai sudah unmount hanya saat benar-benar ditinggalkan.
  // Tidak ada dependency array, sehingga cleanup hanya berjalan sekali saat unmount.
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Effect 2: Bersihkan foto staging jika komponen ditinggalkan atau stagingId berubah,
  // tapi hanya jika tidak ada operasi staging yang sedang berlangsung.
  // Foto utama milik laporan (kunci = report.id) tidak pernah dihapus oleh cleanup ini,
  // karena hanya staging ID yang dilacak dan dibersihkan.
  useEffect(() => {
    if (!stagingId || stagingInProgressRef.current) return;

    deletePhoto(stagingId).catch(() => {
      // Abaikan error saat cleanup staging.
    });
  }, [stagingId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      // Jika laporan berasal dari Supabase, gunakan updateReportDb
      if (isDbReport) {
        let currentStagingId: string | null = null;
        let photoSavedToStaging = false;

        // Jika ada foto baru, simpan ke IndexedDB (staging) untuk ditampilkan melalui ReportImage
        if (selectedFile) {
          currentStagingId = `staging-${id}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2)}`;
          setStagingId(currentStagingId);
          stagingInProgressRef.current = true;
          try {
            await savePhoto({
              id: currentStagingId!,
              blob: selectedFile,
              mimeType: selectedFile.type,
              size: selectedFile.size,
              createdAt: new Date().toISOString(),
            });
            photoSavedToStaging = true;
          } catch {
            setSubmitMessage({
              type: "error",
              text:
                "Foto baru gagal disimpan. Laporan akan disimpan tanpa foto baru.",
            });
          } finally {
            if (!mountedRef.current && currentStagingId && !photoSavedToStaging) {
              deletePhoto(currentStagingId).catch(() => {
                // Abaikan error saat cleanup setelah unmount.
              });
            }
          }
        }

        // Untuk laporan Supabase, foto_url dikosongkan (null) dan foto disimpan di IndexedDB
        // keyed by report.id. Jangan ubah kolom foto_url di Supabase.
        const photoUrl: string | null | undefined = undefined;

        const updated = await updateReportDb(
          id,
          {
            judul: form.judul,
            deskripsi: form.deskripsi,
            lokasi: form.lokasi,
            tanggal: form.tanggal,
            status: form.status,
            kategori: form.kategori,
          },
          photoUrl
        );

        if (!updated) {
          if (currentStagingId) {
            try {
              await deletePhoto(currentStagingId);
            } catch {
              // Abaikan error hapus staging
            }
            if (mountedRef.current) {
              setStagingId(null);
            }
          }
          stagingInProgressRef.current = false;
          setSubmitMessage({
            type: "error",
            text: "Gagal memperbarui laporan. Anda mungkin bukan pemilik laporan ini.",
          });
          return;
        }

        // Pindahkan foto staging ke kunci aktif (report.id) di IndexedDB agar
        // ReportImage dapat menampilkannya. Kolom foto_url di Supabase tetap
        // tidak diubah (null).
        if (currentStagingId && photoSavedToStaging) {
          try {
            const staged = await getPhoto(currentStagingId);
            if (staged) {
              await savePhoto({
                id: id, // kunci aktif = report.id
                blob: staged.blob,
                mimeType: staged.mimeType,
                size: staged.size,
                createdAt: new Date().toISOString(),
              });
            }
            await deletePhoto(currentStagingId);
          } catch {
            // Abaikan error pemindahan foto; laporan tetap telah diperbarui.
          }
          if (mountedRef.current) {
            setStagingId(null);
          }
        }
        stagingInProgressRef.current = false;
        setSubmitMessage({ type: "success", text: "Laporan berhasil diperbarui." });

        setTimeout(() => {
          router.push(`/laporan/${id}`);
        }, 800);
        return;
      }

      // --- Jalur localStorage (legacy) ---
      let currentStagingId: string | null = null;
      let photoSavedToStaging = false;

      // 1. Jika ada foto baru, simpan ke staging di IndexedDB (jangan timpa foto lama)
      if (selectedFile) {
        currentStagingId = `staging-${id}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}`;
        setStagingId(currentStagingId);
        stagingInProgressRef.current = true;
        try {
          await savePhoto({
            id: currentStagingId!,
            blob: selectedFile,
            mimeType: selectedFile.type,
            size: selectedFile.size,
            createdAt: new Date().toISOString(),
          });
          photoSavedToStaging = true;
        } catch {
          setSubmitMessage({
            type: "error",
            text:
              "Foto baru gagal disimpan. Laporan akan disimpan tanpa foto baru.",
          });
        } finally {
          // Jika komponen sudah unmount saat savePhoto berlangsung dan staging belum
          // dipindahkan ke ID utama, bersihkan staging agar tidak menjadi orphan.
          if (!mountedRef.current && currentStagingId && !photoSavedToStaging) {
            deletePhoto(currentStagingId).catch(() => {
              // Abaikan error saat cleanup setelah unmount.
            });
          }
        }
      }

      // 2. Siapkan data pembaruan laporan
      const updates: Partial<Omit<ReportItem, "id">> = {
        ...form,
      };

      if (photoSavedToStaging) {
        // Foto baru tersimpan di staging, referensikan ke report.id (akan dipindahkan setelah update berhasil)
        updates.gambar = id;
      } else {
        // Tidak ada foto baru atau foto baru gagal disimpan: pertahankan gambar lama
        updates.gambar = form.gambar;
      }

      // 3. Update laporan di localStorage
      const updated = updateReport(id, updates);
      if (!updated) {
        // Jika update gagal dan ada staging, hapus staging agar tidak menjadi orphan
        if (currentStagingId) {
          try {
            await deletePhoto(currentStagingId);
          } catch {
            // Abaikan error hapus staging
          }
          if (mountedRef.current) {
            setStagingId(null);
          }
        }
        stagingInProgressRef.current = false;
        setSubmitMessage({
          type: "error",
          text: "Gagal memperbarui laporan. Anda mungkin bukan pemilik laporan ini.",
        });
        return;
      }

      let photoMoveSucceeded = true;

      // 4. Jika ada staging dan update berhasil, pindahkan staging ke kunci aktif (report.id)
      if (currentStagingId && photoSavedToStaging) {
        try {
          const staged = await getPhoto(currentStagingId);
          if (!staged) {
            // getPhoto mengembalikan null: gagal memindahkan foto
            // Kembalikan referensi gambar ke yang lama
            try {
              await updateReport(id, { gambar: form.gambar });
            } catch {
              // Abaikan error revert
            }
            try {
              await deletePhoto(currentStagingId);
            } catch {
              // Abaikan error hapus staging
            }
            if (mountedRef.current) {
              setStagingId(null);
            }
            setSubmitMessage({
              type: "error",
              text:
                "Laporan berhasil diperbarui, tetapi foto gagal dipindahkan ke penyimpanan aktif. Foto lama tetap tersedia.",
            });
            photoMoveSucceeded = false;
          } else {
            await savePhoto({
              id: id, // kunci aktif = report.id
              blob: staged.blob,
              mimeType: staged.mimeType,
              size: staged.size,
              createdAt: new Date().toISOString(),
            });
            await deletePhoto(currentStagingId);
            if (mountedRef.current) {
              setStagingId(null);
            }
          }
        } catch {
          // Jika savePhoto atau deletePhoto gagal, coba kembalikan referensi
          try {
            await updateReport(id, { gambar: form.gambar });
          } catch {
            // Abaikan error revert
          }
          try {
            await deletePhoto(currentStagingId);
          } catch {
            // Abaikan error hapus staging
          }
          if (mountedRef.current) {
            setStagingId(null);
          }
          setSubmitMessage({
            type: "error",
            text:
              "Laporan berhasil diperbarui, tetapi foto gagal dipindahkan ke penyimpanan aktif. Foto lama tetap tersedia.",
          });
          photoMoveSucceeded = false;
        }
      }

      // Tandai proses staging selesai agar cleanup effect dapat membersihkan jika perlu.
      stagingInProgressRef.current = false;

      if (photoMoveSucceeded) {
        setSubmitMessage({ type: "success", text: "Laporan berhasil diperbarui." });
      }

      setTimeout(() => {
        router.push(`/laporan/${id}`);
      }, 800);
    } catch {
      setSubmitMessage({ type: "error", text: "Gagal memperbarui laporan. Coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    if (!originalReport) return;
    setForm({
      judul: originalReport.judul,
      deskripsi: originalReport.deskripsi,
      lokasi: originalReport.lokasi,
      tanggal: originalReport.tanggal,
      status: originalReport.status,
      gambar: originalReport.gambar,
      kategori: originalReport.kategori,
      pelapor: originalReport.pelapor,
    });
    // Bersihkan staging foto yang mungkin tersisa dari proses submit sebelumnya.
    // Jangan hapus jika seluruh siklus pemrosesan staging masih berlangsung
    // (stagingInProgressRef true), karena handleSubmit masih membutuhkan staging
    // untuk pemindahan ke ID utama.
    if (stagingId && !stagingInProgressRef.current) {
      deletePhoto(stagingId).catch(() => {
        // Abaikan error saat cleanup reset.
      });
      setStagingId(null);
    }
    setSelectedFile(null);
    setImagePreview(null);
    setErrors({});
    setSubmitMessage(null);
  };

  const statusOptions: { value: ReportStatus; label: string }[] = [
    { value: "hilang", label: "Barang Hilang" },
    { value: "ditemukan", label: "Barang Ditemukan" },
  ];

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-svh">
        <Navbar />
        <main className="flex-1 py-12">
          <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white p-12 rounded-2xl border border-[#E5E7EB] shadow-sm text-center">
              <h1 className="text-2xl font-bold text-[#111827] mb-2">Memuat Laporan</h1>
              <p className="text-[#6B7280]">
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
          <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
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

  // Jika laporan tidak ditemukan atau bukan milik pengguna, arahkan ke detail
  if (!originalReport) {
    router.replace(`/laporan/${id}`);
    return null;
  }

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1 py-12">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <a
              href={`/laporan/${id}`}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors mb-4"
            >
              ← Kembali ke Detail Laporan
            </a>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Edit Laporan
            </h1>
            <p className="text-[#6B7280] mt-2">
              Ubah data laporan barang di bawah ini.
            </p>
          </div>

          {submitMessage && (
            <div
              className={`mb-6 p-4 rounded-xl text-sm font-medium ${
                submitMessage.type === "success"
                  ? "bg-[#F0FDF4] text-[#166534] border border-[#86EFAC]"
                  : "bg-[#FEF3F2] text-[#C2410C] border border-[#FCA5A5]"
              }`}
              role="status"
              aria-live="polite"
            >
              {submitMessage.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6 bg-white p-8 rounded-2xl border border-[#E5E7EB] shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Judul */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Judul Barang <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="text"
                  value={form.judul}
                  onChange={(e) => handleInputChange("judul", e.target.value)}
                  placeholder="Contoh: Dompet Kulit Hitam"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    errors.judul ? "border-[#C2410C] focus:ring-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                />
                {errors.judul && (
                  <p className="text-xs text-[#C2410C] mt-1">{errors.judul}</p>
                )}
              </div>

              {/* Kategori */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Kategori <span className="text-[#C2410C]">*</span>
                </label>
                <select
                  value={form.kategori}
                  onChange={(e) => handleKategoriChange(e.target.value)}
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all appearance-none cursor-pointer ${
                    errors.kategori ? "border-[#C2410C] focus:ring-[#C2410C]" : ""
                  }`}
                >
                  <option value="">Pilih Kategori</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                {errors.kategori && (
                  <p className="text-xs text-[#C2410C] mt-1">{errors.kategori}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                Status <span className="text-[#C2410C]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {statusOptions.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-colors">
                    <input
                      type="radio"
                      name="status"
                      value={opt.value}
                      checked={form.status === opt.value}
                      onChange={() => handleStatusChange(opt.value)}
                      className="w-4 h-4 text-[#13527D] border-[#13527D] focus:ring-[#13527D]"
                    />
                    <span className="text-sm font-medium text-[#111827]">{opt.label}</span>
                  </label>
                ))}
              </div>
              {errors.status && <p className="text-xs text-[#C2410C]">{errors.status}</p>}
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                Deskripsi <span className="text-[#C2410C]">*</span>
              </label>
              <textarea
                value={form.deskripsi}
                onChange={(e) => handleInputChange("deskripsi", e.target.value)}
                rows={4}
                placeholder="Ceritakan detail barang dan kejadian..."
                className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                  errors.deskripsi ? "border-[#C2410C] focus:ring-[#C2410C]" : "border-[#E5E7EB]"
                }`}
              />
              {errors.deskripsi && (
                <p className="text-xs text-[#C2410C] mt-1">{errors.deskripsi}</p>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Lokasi */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Lokasi <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="text"
                  value={form.lokasi}
                  onChange={(e) => handleInputChange("lokasi", e.target.value)}
                  placeholder="Contoh: Perpustakaan Pusat, Lantai 2"
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all ${
                    errors.lokasi ? "border-[#C2410C] focus:ring-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                />
                {errors.lokasi && <p className="text-xs text-[#C2410C] mt-1">{errors.lokasi}</p>}
              </div>

              {/* Tanggal */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#111827]">
                  Tanggal Laporan <span className="text-[#C2410C]">*</span>
                </label>
                <input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => handleInputChange("tanggal", e.target.value)}
                  className={`w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all cursor-not-allowed ${
                    errors.tanggal ? "border-[#C2410C] focus:ring-[#C2410C]" : "border-[#E5E7EB]"
                  }`}
                  readOnly
                />
                <p className="text-xs text-[#6B7280]">
                  Tanggal diisi otomatis sebagai hari ini.
                </p>
                {errors.tanggal && <p className="text-xs text-[#C2410C] mt-1">{errors.tanggal}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                Unggah Foto
              </label>
              <div className="flex flex-col gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="block w-full text-sm text-[#111827] file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-[#13527D] file:text-white hover:file:bg-[#0e3f62] transition-colors cursor-pointer"
                />
                {errors.gambar && <p className="text-xs text-[#C2410C]">{errors.gambar}</p>}

                {selectedFile && imagePreview && (
                  <div className="relative group">
                    <img
                      src={imagePreview}
                      alt="Preview foto"
                      className="w-48 h-48 object-cover rounded-xl border border-[#E5E7EB] bg-[#F7F9FC]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (imagePreview) {
                          URL.revokeObjectURL(imagePreview);
                        }
                        setSelectedFile(null);
                        setImagePreview(null);
                        setForm((prev) => ({ ...prev, gambar: originalReport?.gambar ?? "" }));
                      }}
                      className="absolute top-2 right-2 bg-[#C2410C] text-white text-xs rounded-full p-1 hover:bg-[#9B2226] transition-colors"
                      aria-label="Hapus preview foto"
                    >
                      ×
                    </button>
                  </div>
                )}
                {!selectedFile && originalReport?.gambar && (
                  <div className="flex flex-col items-center gap-2">
                    <ReportImage
                      report={originalReport}
                      className="w-48 h-48 object-cover rounded-xl border border-[#E5E7EB] bg-[#F7F9FC]"
                    />
                    <p className="text-xs text-[#6B7280] text-center">
                      Foto lama masih ditampilkan. Pilih foto baru untuk mengganti.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                Nama Pelapor
              </label>
              <input
                type="text"
                value={form.pelapor}
                onChange={(e) => handleInputChange("pelapor", e.target.value)}
                placeholder="Nama Anda (opsional)"
                className="w-full pl-4 py-3.5 text-sm text-[#111827] bg-[#F7F9FC] border border-[#E5E7EB] rounded-xl focus:ring-2 focus:ring-[#13527D] focus:border-[#13527D] outline-none transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 text-sm font-semibold text-white bg-[#13527D] rounded-xl shadow-lg hover:bg-[#0e3f62] hover:shadow-xl transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="w-full py-3 text-sm font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F3F4F6] transition-colors"
            >
              Batal / Reset Formulir
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
