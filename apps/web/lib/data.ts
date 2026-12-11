export type ReportStatus = "hilang" | "ditemukan";

export interface ReportItem {
  id: string;
  judul: string;
  deskripsi: string;
  lokasi: string;
  tanggal: string;
  status: ReportStatus;
  gambar: string;
  kategori: string;
  pelapor: string;
  // ID pengguna yang merupakan pemilik laporan. Opsional untuk kompatibilitas
  // dengan laporan lama yang belum memiliki userId.
  userId?: string;
  // Tandai laporan sebagai selesai (tidak dapat diklaim lagi).
  // Digunakan pada Tahap 4 (Persetujuan Klaim).
  completed?: boolean;
  // Stempel waktu pembuatan laporan untuk pengurutan terbaru ke terlama.
  // Opsional untuk kompatibilitas dengan data lama yang belum memiliki nilai ini.
  createdAt?: string;
}

export type ClaimStatus = "pending" | "approved" | "rejected";

export interface Claim {
  id: string;
  reportId: string;
  claimerId: string;
  claimerName: string;
  claimerEmail: string;
  message: string;
  status: ClaimStatus;
  createdAt: string;
  respondedAt?: string;
  responseMessage?: string;
}

export const CATEGORIES = [
  { id: "elektronik", label: "Elektronik", icon: "📱" },
  { id: "dompet", label: "Dompet & Kartu", icon: "👛" },
  { id: "kunci", label: "Kunci", icon: "🔑" },
  { id: "dokumen", label: "Dokumen", icon: "📄" },
  { id: "tas", label: "Tas & Ransel", icon: "🎒" },
  { id: "sepatu", label: "Sepatu & Sandal", icon: "👟" },
  { id: "lainnya", label: "Lainnya", icon: "📦" },
] as const;

const NOW = Date.now();

/**
 * Menghasilkan stempel waktu untuk pengurutan laporan.
 * Laporan baru menggunakan createdAt. Laporan lama yang belum memiliki
 * createdAt menggunakan ID numerik (Date.now().toString()) sebagai fallback.
 */
export function reportSortTime(report: ReportItem): number {
  if (report.createdAt) {
    return new Date(report.createdAt).getTime();
  }
  const idAsNumber = Number(report.id);
  if (!isNaN(idAsNumber)) {
    return idAsNumber;
  }
  return 0;
}

export function generateReportId(): string {
  return Date.now().toString();
}

export const DUMMY_REPORTS: ReportItem[] = [
  {
    id: "1",
    judul: "Dompet Kulit Hitam",
    deskripsi:
      "Dompet kulit hitam berisi KTP, SIM, dan beberapa kartu atm. Hilang di area kampus.",
    lokasi: "Gedung Rektorat, Kampus Utama",
    tanggal: "2 hari yang lalu",
    status: "hilang",
    gambar:
      "https://images.unsplash.com/photo-1627123424574-724758594e93?w=400&h=300&fit=crop",
    kategori: "dompet",
    pelapor: "Andi Pratama",
    createdAt: new Date(NOW - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "2",
    judul: "Kunci Sepeda Motor",
    deskripsi:
      "Kunci sepeda motor merk Honda dengan rantai kunci. Ditemukan di dekat parkiran sepeda motor.",
    lokasi: "Parkiran Gedung A",
    tanggal: "5 jam yang lalu",
    status: "ditemukan",
    gambar:
      "/images/kunci-motor.jpg",
    kategori: "kunci",
    pelapor: "Budi Setiawan",
    createdAt: new Date(NOW - 5 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "3",
    judul: "Laptop MacBook Air",
    deskripsi:
      "Laptop MacBook Air M1 warna silver dengan stiker di casing. Hilang di perpustakaan.",
    lokasi: "Perpustakaan Pusat, Lantai 2",
    tanggal: "1 minggu yang lalu",
    status: "hilang",
    gambar:
      "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400&h=300&fit=crop",
    kategori: "elektronik",
    pelapor: "Beni",
    createdAt: new Date(NOW - 7 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "4",
    judul: "KTM Mahasiswa",
    deskripsi:
      "Kartu Tanda Mahasiswa fakultas Teknik Informatika. Ditemukan di kantin kampus.",
    lokasi: "Kantin Kampus",
    tanggal: "3 hari yang lalu",
    status: "ditemukan",
    gambar:
      "/images/ktm-mahasiswa.jpg",
    kategori: "dokumen",
    pelapor: "Siti",
    createdAt: new Date(NOW - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "5",
    judul: "Tas Ransel Biru",
    deskripsi:
      "Tas ransel biru tua merk generic. Hilang di area aula kampus setelah acara seminar.",
    lokasi: "Aula Kampus",
    tanggal: "4 hari yang lalu",
    status: "hilang",
    gambar:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400&h=300&fit=crop",
    kategori: "tas",
    pelapor: "Jeni",
    createdAt: new Date(NOW - 4 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "6",
    judul: "Sepatu Olahraga Putih",
    deskripsi: "Sepatu olahraga putih ukuran 42. Ditemukan di lapangan bola.",
    lokasi: "Lapangan Olahraga",
    tanggal: "1 jam yang lalu",
    status: "ditemukan",
    gambar:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400&h=300&fit=crop",
    kategori: "sepatu",
    pelapor: "Septi",
    createdAt: new Date(NOW - 1 * 60 * 60 * 1000).toISOString(),
  },
];

export function getReportsByStatus(status: ReportStatus) {
  return DUMMY_REPORTS.filter((r) => r.status === status);
}

export function getReportById(id: string) {
  const dummy = DUMMY_REPORTS.find((r) => r.id === id);
  if (dummy) return dummy;
  return getStoredReports().find((r) => r.id === id);
}

import { getCurrentUser } from "./auth";
import { deletePhoto } from "./photoStore";

const STORAGE_KEY = 'temubalik_reports';
const ACTIVE_USER_IDS_KEY = 'temubalik_active_user_ids';
const IDENTITY_MAP_KEY = 'temubalik_identity_map';

/**
 * Entri pemetaan identitas antara UUID Supabase Auth dan legacy user ID.
 * Digunakan selama masa transisi untuk menghubungkan dua identitas
 * yang milik pengguna yang sama.
 */
export interface IdentityMapEntry {
  uuid: string;
  legacyId: string;
  email: string;
  createdAt: string;
}

/**
 * Normalisasi email: hapus spasi di awal/akhir dan ubah ke lowercase.
 * Digunakan untuk membandingkan email legacy dengan email Supabase.
 */
function normalizeIdentityEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Membaca seluruh entri identity mapping dari localStorage.
 * Aman untuk SSR (mengembalikan [] jika window tidak tersedia).
 */
export function getStoredIdentityMap(): IdentityMapEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(IDENTITY_MAP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is IdentityMapEntry =>
        typeof entry.uuid === 'string' &&
        entry.uuid.trim() !== '' &&
        typeof entry.legacyId === 'string' &&
        entry.legacyId.trim() !== '' &&
        typeof entry.email === 'string' &&
        entry.email.trim() !== '' &&
        typeof entry.createdAt === 'string' &&
        entry.createdAt.trim() !== ''
    );
  } catch {
    return [];
  }
}

/**
 * Menyimpan seluruh entri identity mapping ke localStorage.
 * Tidak menghapus mapping yang sudah ada secara otomatis.
 * Aman untuk SSR (tidak melakukan apa pun jika window tidak tersedia).
 */
export function saveStoredIdentityMap(entries: IdentityMapEntry[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const validEntries = entries.filter(
      (entry) =>
        typeof entry.uuid === 'string' &&
        entry.uuid.trim() !== '' &&
        typeof entry.legacyId === 'string' &&
        entry.legacyId.trim() !== '' &&
        typeof entry.email === 'string' &&
        entry.email.trim() !== '' &&
        typeof entry.createdAt === 'string' &&
        entry.createdAt.trim() !== ''
    );
    localStorage.setItem(IDENTITY_MAP_KEY, JSON.stringify(validEntries));
    return true;
  } catch {
    // Silently ignore storage quota errors — existing data in localStorage is untouched
    return false;
  }
}

/**
 * Mencari entri identity mapping berdasarkan UUID Supabase.
 * Mengembalikan entri pertama yang cocok, atau null jika tidak ditemukan.
 */
export function findIdentityByUuid(uuid: string): IdentityMapEntry | null {
  if (!uuid || uuid.trim() === '') return null;
  const map = getStoredIdentityMap();
  const found = map.find((e) => e.uuid === uuid.trim());
  return found ?? null;
}

/**
 * Mencari entri identity mapping berdasarkan legacy user ID.
 * Mengembalikan entri pertama yang cocok, atau null jika tidak ditemukan.
 */
export function findIdentityByLegacyId(legacyId: string): IdentityMapEntry | null {
  if (!legacyId || legacyId.trim() === '') return null;
  const map = getStoredIdentityMap();
  const found = map.find((e) => e.legacyId === legacyId.trim());
  return found ?? null;
}

/**
 * Menambahkan entri identity mapping baru ke localStorage.
 * Tidak membuat entri duplikat untuk UUID atau legacyId yang sama.
 * Email akan dinormalisasi (trim + lowercase) sebelum disimpan.
 * Mengembalikan entri yang ditambahkan, atau null jika ditolak karena
 * validasi gagal atau duplikasi terdeteksi.
 */
export function addIdentityMapping(
  uuid: string,
  legacyId: string,
  email: string,
  createdAt: string
): IdentityMapEntry | null {
  // Validasi input tidak boleh kosong
  if (!uuid || uuid.trim() === '') return null;
  if (!legacyId || legacyId.trim() === '') return null;
  if (!email || email.trim() === '') return null;
  if (!createdAt || createdAt.trim() === '') return null;

  const normalizedUuid = uuid.trim();
  const normalizedLegacyId = legacyId.trim();
  const normalizedEmail = normalizeIdentityEmail(email);
  const normalizedCreatedAt = createdAt.trim();

  const existingMap = getStoredIdentityMap();

  // Cegah duplikasi UUID
  if (existingMap.some((e) => e.uuid === normalizedUuid)) return null;

  // Cegah duplikasi legacyId
  if (existingMap.some((e) => e.legacyId === normalizedLegacyId)) return null;

  const newEntry: IdentityMapEntry = {
    uuid: normalizedUuid,
    legacyId: normalizedLegacyId,
    email: normalizedEmail,
    createdAt: normalizedCreatedAt,
  };

  const saved = saveStoredIdentityMap([...existingMap, newEntry]);
  if (!saved) return null;
  return newEntry;
}

/**
 * Mengembalikan daftar ID pengguna yang aktif untuk kompatibilitas CRUD
 * localStorage selama masa transisi ke Supabase Auth (UUID).
 *
 * Aturan:
 * - Jika temubalik_active_user_ids belum tersedia (null), fallback ke
 *   getCurrentUser() dari autentikasi lama.
 * - Jika key tersedia dan berisi array, gunakan ID tersebut.
 * - Jika key berisi [], kembalikan array kosong tanpa fallback.
 * - JSON rusak atau format invalid ditangani dengan aman.
 * - Aman untuk SSR ketika window/localStorage tidak tersedia.
 */
export function getActiveUserIds(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = localStorage.getItem(ACTIVE_USER_IDS_KEY);
    if (raw === null) {
      const legacyUser = getCurrentUser();
      return legacyUser ? [legacyUser.id] : [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (id): id is string => typeof id === 'string' && id.trim() !== ''
    );
  } catch {
    return [];
  }
}

export function getStoredReports(): ReportItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getAllReports(): ReportItem[] {
  return [...DUMMY_REPORTS, ...getStoredReports()].sort((a, b) => {
    return reportSortTime(b) - reportSortTime(a);
  });
}

export function saveReport(
  report: Omit<ReportItem, 'id'>,
  customId?: string
): ReportItem | null {
  const activeUserIds = getActiveUserIds();
  if (activeUserIds.length === 0) {
    return null;
  }

  const id = customId ?? generateReportId();
  const newReport: ReportItem = {
    ...report,
    id,
    userId: activeUserIds[0],
    createdAt: new Date().toISOString(),
  };
  const existing = getStoredReports();
  existing.push(newReport);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  return newReport;
}

export function updateReport(
  id: string,
  updates: Partial<Omit<ReportItem, 'id' | 'userId' | 'createdAt'>>
): ReportItem | null {
  if (typeof window === 'undefined') return null;

  const activeUserIds = getActiveUserIds();
  if (activeUserIds.length === 0) return null;

  try {
    // Jangan izinkan update data dummy bawaan
    const isDummy = DUMMY_REPORTS.some((r) => r.id === id);
    if (isDummy) return null;

    const existing = getStoredReports();
    const index = existing.findIndex((r) => r.id === id);
    if (index === -1) return null;

    const report = existing[index];

    // Laporan lama tanpa userId tidak dapat diedit (tidak dapat memverifikasi kepemilikan)
    if (!report.userId) return null;

    // Hanya pemilik laporan yang boleh mengedit (cek terhadap seluruh ID aktif)
    if (!activeUserIds.includes(report.userId)) return null;

    // userId dan createdAt tidak boleh diubah melalui update.
    // Nilai existing selalu diprioritaskan meski updates mengandung properti tersebut.
    existing[index] = {
      ...existing[index],
      ...updates,
      userId: report.userId,
      createdAt: report.createdAt,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    return existing[index];
  } catch {
    return null;
  }
}

export async function deleteReport(id: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const activeUserIds = getActiveUserIds();
  if (activeUserIds.length === 0) return false;

  try {
    // Jangan izinkan penghapusan data dummy bawaan
    const isDummy = DUMMY_REPORTS.some((r) => r.id === id);
    if (isDummy) return false;

    const existing = getStoredReports();
    const index = existing.findIndex((r) => r.id === id);
    if (index === -1) return false;

    const report = existing[index];

    // Laporan lama tanpa userId tidak dapat dihapus
    if (!report.userId) return false;

    // Hanya pemilik laporan yang boleh menghapus (cek terhadap seluruh ID aktif)
    if (!activeUserIds.includes(report.userId)) return false;

    const filtered = existing.filter((r) => r.id !== id);
    if (filtered.length === existing.length) return false;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));

    // Hapus foto terkait dari IndexedDB (jika ada).
    // Gagalnya penghapusan foto tidak membatalkan penghapusan laporan.
    try {
      await deletePhoto(id);
    } catch {
      // Foto tidak ada atau IndexedDB gagal — laporan sudah terhapus dari localStorage.
    }

    return true;
  } catch {
    return false;
  }
}

const CLAIM_STORAGE_KEY = 'temubalik_claims';

export function getStoredClaims(): Claim[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CLAIM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveClaim(
  reportId: string,
  claimerId: string,
  claimerName: string,
  claimerEmail: string,
  message: string
): Claim | null {
  if (typeof window === 'undefined') return null;

  // Validasi input
  if (!reportId || !claimerId || !claimerName || !claimerEmail || !message) {
    return null;
  }

  // Cari laporan
  const report = getReportById(reportId);
  if (!report) return null;

  // Jangan izinkan klaim laporan dummy bawaan
  const isDummy = DUMMY_REPORTS.some((r) => r.id === reportId);
  if (isDummy) return null;

  // Jangan izinkan klaim laporan tanpa userId
  if (!report.userId) return null;

  const activeUserIds = getActiveUserIds();

  // Tolak operasi jika tidak ada identitas aktif
  if (activeUserIds.length === 0) return null;

  // Pastikan claimerId termasuk dalam identitas aktif
  if (!activeUserIds.includes(claimerId)) return null;

  // Jangan izinkan klaim laporan sendiri (cek ID tunggal)
  if (report.userId === claimerId) return null;

  // Jangan izinkan klaim laporan sendiri melalui identity mapping.
  // Jika claimerId dan report.userId sama-sama terdaftar dalam activeUserIds,
  // anggap keduanya milik pengguna yang sama meski string ID berbeda
  // (misalnya UUID vs legacy ID tanpa identity mapping yang lengkap).
  if (activeUserIds.includes(report.userId)) {
    return null;
  }

  // Jangan izinkan klaim laporan yang sudah selesai
  if (report.completed) return null;

  // Satu klaim per pengguna per laporan (semua status: pending, approved, rejected)
  // Periksa seluruh identitas aktif, bukan hanya claimerId yang sedang digunakan.
  const existingClaims = getStoredClaims();
  const hasExistingClaim = existingClaims.some(
    (c) => c.reportId === reportId && activeUserIds.includes(c.claimerId)
  );
  if (hasExistingClaim) return null;

  const id = Date.now().toString();
  const claim: Claim = {
    id,
    reportId,
    claimerId,
    claimerName,
    claimerEmail,
    message,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  const claims = getStoredClaims();
  claims.push(claim);
  localStorage.setItem(CLAIM_STORAGE_KEY, JSON.stringify(claims));
  return claim;
}

export function getClaimsByReportId(reportId: string): Claim[] {
  return getStoredClaims().filter((c) => c.reportId === reportId);
}

export function getClaimsByUserId(userId: string): Claim[] {
  return getStoredClaims().filter((c) => c.claimerId === userId);
}

export function getClaimById(id: string): Claim | null {
  return getStoredClaims().find((c) => c.id === id) ?? null;
}

export function updateClaimStatus(
  id: string,
  status: ClaimStatus,
  userId: string,
  responseMessage?: string
): Claim | null {
  if (typeof window === 'undefined') return null;

  try {
    const claims = getStoredClaims();
    const index = claims.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const claim = claims[index];

    // Klaim hanya dapat diubah jika masih pending
    if (claim.status !== 'pending') return null;

    // Hanya pemilik laporan yang dapat menyetujui atau menolak klaim
    const report = getReportById(claim.reportId);
    if (!report) return null;
    if (!report.userId) return null;

    const activeUserIds = getActiveUserIds();

    // Tolak operasi jika tidak ada identitas aktif.
    // Parameter userId dari pemanggil tidak boleh digunakan sebagai fallback autentikasi.
    if (activeUserIds.length === 0) return null;

    // Pastikan userId pemanggil termasuk dalam identitas aktif
    if (!activeUserIds.includes(userId)) return null;

    // Pastikan report.userId juga termasuk dalam identitas aktif sebelum
    // mengizinkan pemilik laporan merespons klaim
    if (!activeUserIds.includes(report.userId)) return null;

    // Validasi nilai status agar hanya status yang diizinkan yang dapat disimpan
    if (!['pending', 'approved', 'rejected'].includes(status)) return null;

    claims[index] = {
      ...claim,
      status,
      respondedAt: new Date().toISOString(),
      ...(responseMessage ? { responseMessage } : {}),
    };

    localStorage.setItem(CLAIM_STORAGE_KEY, JSON.stringify(claims));
    return claims[index];
  } catch {
    return null;
  }
}

export function canClaimReport(
  reportId: string,
  userId: string
): { allowed: boolean; reason?: string } {
  const report = getReportById(reportId);
  if (!report) {
    return { allowed: false, reason: 'Laporan tidak ditemukan.' };
  }

  const isDummy = DUMMY_REPORTS.some((r) => r.id === reportId);
  if (isDummy) {
    return { allowed: false, reason: 'Laporan dummy tidak dapat diklaim.' };
  }

  if (!report.userId) {
    return { allowed: false, reason: 'Laporan tidak memiliki pemilik terdaftar.' };
  }

  const activeUserIds = getActiveUserIds();

  // Jika tidak ada identitas aktif, klaim tidak diizinkan
  if (activeUserIds.length === 0) {
    return { allowed: false, reason: 'Tidak ada identitas pengguna yang aktif.' };
  }

  // Pastikan userId termasuk dalam identitas aktif
  if (!activeUserIds.includes(userId)) {
    return {
      allowed: false,
      reason: 'Identitas Anda tidak terdaftar sebagai pengguna aktif.',
    };
  }

  // Anda tidak dapat mengklaim laporan sendiri (cek ID tunggal)
  if (report.userId === userId) {
    return { allowed: false, reason: 'Anda tidak dapat mengklaim laporan sendiri.' };
  }

  // Anda tidak dapat mengklaim laporan sendiri melalui identity mapping.
  // Jika userId dan report.userId sama-sama terdaftar dalam activeUserIds,
  // anggap keduanya milik pengguna yang sama meski string ID berbeda
  // (misalnya UUID vs legacy ID tanpa identity mapping yang lengkap).
  if (activeUserIds.includes(report.userId)) {
    return { allowed: false, reason: 'Anda tidak dapat mengklaim laporan sendiri.' };
  }

  if (report.completed) {
    return { allowed: false, reason: 'Laporan sudah selesai dan tidak dapat diklaim lagi.' };
  }

  // Satu klaim per pengguna per laporan — periksa seluruh identitas aktif,
  // bukan hanya userId yang sedang digunakan
  const existingClaims = getStoredClaims();
  const hasExistingClaim = existingClaims.some(
    (c) => c.reportId === reportId && activeUserIds.includes(c.claimerId)
  );
  if (hasExistingClaim) {
    return { allowed: false, reason: 'Anda sudah mengajukan klaim untuk laporan ini.' };
  }

  return { allowed: true };
}
