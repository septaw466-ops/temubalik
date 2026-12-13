"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/components/AuthProvider";
import {
  DUMMY_REPORTS,
  CATEGORIES,
  ReportItem,
  ReportStatus,
  generateReportId,
  saveReport,
} from "@/lib/data";
import { save as savePhoto } from "@/lib/photoStore";

const today = new Date().toISOString().split("T")[0];

type FormErrors = Partial<Record<keyof ReportItem, string>>;

export default function BaruPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  const [form, setForm] = useState<Omit<ReportItem, "id" | "userId">>({
    judul: "",
    deskripsi: "",
    lokasi: "",
    tanggal: today,
    status: "hilang",
    gambar: "",
    kategori: "",
    pelapor: user?.username ?? "",
  });

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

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

  // Halaman ini memerlukan login. Jika sesi belum siap, tampilkan pemuatan.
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

  // Pengguna yang belum login tidak boleh membuat laporan.
  if (!user) {
    router.replace("/masuk");
    return null;
  }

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
      setImagePreview(null);
      setForm((prev) => ({ ...prev, gambar: "" }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      // 1. Buat ID terlebih dahulu sebelum foto dan laporan disimpan
      const reportId = generateReportId();

      // 2. Simpan laporan ke localStorage (gambar sebagai referensi ID foto di IndexedDB)
      const reportToSave: Omit<ReportItem, "id"> = {
        ...form,
        gambar: selectedFile ? reportId : "",
      };

      const saved = saveReport(reportToSave, reportId);
      if (!saved) {
        setSubmitMessage({
          type: "error",
          text: "Anda harus masuk untuk membuat laporan.",
        });
        return;
      }

      // 3. Simpan foto ke IndexedDB menggunakan ID yang sama dengan laporan
      if (selectedFile) {
        try {
          await savePhoto({
            id: reportId,
            blob: selectedFile,
            mimeType: selectedFile.type,
            size: selectedFile.size,
            createdAt: new Date().toISOString(),
          });
          setSubmitMessage({
            type: "success",
            text: "Laporan dan foto berhasil disimpan.",
          });
        } catch {
          // Foto gagal disimpan, laporan tetap ada di localStorage
          setSubmitMessage({
            type: "error",
            text:
              "Laporan berhasil disimpan, tetapi foto gagal diunggah. Foto akan ditampilkan sebagai placeholder.",
          });
        }
      } else {
        setSubmitMessage({ type: "success", text: "Laporan berhasil disimpan." });
      }

      // Tunggu sedikit agar pesan sukses terlihat, lalu alihkan ke detail
      setTimeout(() => {
        router.push(`/laporan/${saved.id}`);
      }, 800);
    } catch {
      setSubmitMessage({ type: "error", text: "Gagal menyimpan laporan. Coba lagi." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setForm({
      judul: "",
      deskripsi: "",
      lokasi: "",
      tanggal: today,
      status: "hilang",
      gambar: "",
      kategori: "",
      pelapor: "",
    });
    setSelectedFile(null);
    setImagePreview(null);
    setErrors({});
    setSubmitMessage(null);
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
  };

  const statusOptions: { value: ReportStatus; label: string }[] = [
    { value: "hilang", label: "Barang Hilang" },
    { value: "ditemukan", label: "Barang Ditemukan" },
  ];

  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1 py-12">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <a
              href="/laporan"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#13527D] hover:underline transition-colors mb-4"
            >
              ← Kembali ke Daftar Laporan
            </a>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Buat Laporan Baru
            </h1>
            <p className="text-[#6B7280] mt-2">
              Isi formulir berikut untuk melaporkan barang hilang atau ditemukan.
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

                {imagePreview && (
                  <div className="relative group">
                    <img
                      src={imagePreview}
                      alt="Preview foto"
                      className="w-48 h-48 object-cover rounded-xl border border-[#E5E7EB] bg-[#F7F9FC]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setImagePreview(null);
                        setForm((prev) => ({ ...prev, gambar: "" }));
                        if (imagePreview) {
                          URL.revokeObjectURL(imagePreview);
                        }
                      }}
                      className="absolute top-2 right-2 bg-[#C2410C] text-white text-xs rounded-full p-1 hover:bg-[#9B2226] transition-colors"
                      aria-label="Hapus foto"
                    >
                      ×
                    </button>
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
              {isSubmitting ? "Menyimpan..." : "Simpan Laporan"}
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
