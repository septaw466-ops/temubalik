"use client";

import { createClient } from "./client";
import type { ReportItem } from "@/lib/data";

/**
 * Tipe baris laporan dari database Supabase (public.reports).
 * Tidak menambahkan kolom privasi (pelapor) yang tidak di-grant SELECT.
 */
export interface DbReport {
  id: string;
  user_id: string;
  judul: string;
  deskripsi: string;
  lokasi: string;
  tanggal: string;
  status: "hilang" | "ditemukan";
  kategori: string;
  foto_url: string | null;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Peta baris database ke antarmuka ReportItem frontend.
 * Kolom pelapor diisi dari profil pemilik laporan melalui RPC terpisah,
 * bukan langsung dari kolom tabel yang tidak di-grant SELECT.
 */
export function mapDbReportToReportItem(db: DbReport): ReportItem {
  return {
    id: db.id,
    judul: db.judul,
    deskripsi: db.deskripsi,
    lokasi: db.lokasi,
    tanggal: db.tanggal,
    status: db.status,
    kategori: db.kategori,
    gambar: db.foto_url ?? "",
    pelapor: "", // Diisi secara terpisah via getReportOwnerUsername
    userId: db.user_id,
    completed: db.completed,
    createdAt: db.created_at,
  };
}

/**
 * Membuat laporan baru di public.reports.
 * Hanya dapat dipanggil pengguna terautentikasi.
 * Kolom pelapor diisi dengan username pemilik (dari metadata atau profil).
 * Tidak menambahkan kolom pelapor ke database; kolom tersebut di-grant
 * column-level INSERT namun aplikasi tidak mengisi namanya lengkap.
 */
export async function insertReport(
  report: Omit<ReportItem, "id" | "userId" | "createdAt" | "updated_at" | "completed" | "gambar">,
  photoUrl: string | null
): Promise<ReportItem | null> {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data, error } = await supabase
    .from("reports")
    .insert({
      user_id: user.id,
      judul: report.judul,
      deskripsi: report.deskripsi,
      lokasi: report.lokasi,
      tanggal: report.tanggal,
      status: report.status,
      kategori: report.kategori,
      pelapor: report.pelapor,
      foto_url: photoUrl,
    })
    .select("id, user_id, judul, deskripsi, lokasi, tanggal, status, kategori, foto_url, completed, created_at, updated_at")
    .single();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  return mapDbReportToReportItem(data);
}

/**
 * Mengambil semua laporan dari public.reports, diurutkan created_at terbaru.
 * Hanya mengembalikan kolom yang di-grant SELECT (tidak termasuk pelapor).
 */
export async function getAllReportsDb(): Promise<ReportItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("reports")
    .select("id, user_id, judul, deskripsi, lokasi, tanggal, status, kategori, foto_url, completed, created_at, updated_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapDbReportToReportItem);
}

/**
 * Mengambil satu laporan berdasarkan ID dari public.reports.
 * Mengembalikan null jika laporan tidak ditemukan.
 */
export async function getReportByIdDb(reportId: string): Promise<ReportItem | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("reports")
    .select("id, user_id, judul, deskripsi, lokasi, tanggal, status, kategori, foto_url, completed, created_at, updated_at")
    .eq("id", reportId)
    .single();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  return mapDbReportToReportItem(data);
}

/**
 * Memperbarui laporan di public.reports.
 * Hanya pemilik laporan (auth.uid() = user_id) yang dapat diubah.
 * Kolom user_id dan createdAt tidak diubah.
 */
export async function updateReportDb(
  reportId: string,
  updates: Partial<Omit<ReportItem, "id" | "userId" | "createdAt" | "completed" | "gambar">>,
  photoUrl: string | null | undefined
): Promise<ReportItem | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const updateData: Record<string, unknown> = {};

  if (updates.judul !== undefined) updateData.judul = updates.judul;
  if (updates.deskripsi !== undefined) updateData.deskripsi = updates.deskripsi;
  if (updates.lokasi !== undefined) updateData.lokasi = updates.lokasi;
  if (updates.tanggal !== undefined) updateData.tanggal = updates.tanggal;
  if (updates.status !== undefined) updateData.status = updates.status;
  if (updates.kategori !== undefined) updateData.kategori = updates.kategori;
  if (photoUrl !== undefined) updateData.foto_url = photoUrl;

  const { data, error } = await supabase
    .from("reports")
    .update(updateData)
    .eq("id", reportId)
    .eq("user_id", user.id)
    .select("id, user_id, judul, deskripsi, lokasi, tanggal, status, kategori, foto_url, completed, created_at, updated_at")
    .single();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  return mapDbReportToReportItem(data);
}

/**
 * Menghapus laporan di public.reports.
 * Hanya pemilik laporan (auth.uid() = user_id) yang dapat menghapus.
 * Foto harus dihapus terlebih dahulu oleh pemanggil melalui photoStore.
 */
export async function deleteReportDb(reportId: string): Promise<boolean> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return false;
  }

  const { data, error } = await supabase
    .from("reports")
    .delete()
    .eq("id", reportId)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    return false;
  }
  return data && data.length > 0;
}

/**
 * Mengambil semua laporan milik pengguna tertentu.
 * Hanya laporan yang dimiliki oleh auth.uid() yang dikembalikan.
 */
export async function getReportsByUserIdDb(userId: string): Promise<ReportItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("reports")
    .select("id, user_id, judul, deskripsi, lokasi, tanggal, status, kategori, foto_url, completed, created_at, updated_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapDbReportToReportItem);
}
