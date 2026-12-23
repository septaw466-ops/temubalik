import { vi } from 'vitest';

// Mock deletePhoto dari photoStore agar test deleteReport tidak bergantung pada IndexedDB.
vi.mock('./photoStore', () => ({
  deletePhoto: vi.fn(),
}));

import {
  isSameUser,
  getActiveUserIds,
  getUserIdentities,
  normalizeUserId,
  saveReport,
  updateReport,
  deleteReport,
  saveClaim,
  updateClaimStatus,
  canClaimReport,
  getClaimsByUserId,
  getClaimsByReportId,
  getClaimById,
  type IdentityMapEntry,
} from './data';
import {
  setActiveIdentity,
  setIdentityReady,
  clearActiveIdentity,
} from './identityStore';
import { deletePhoto } from './photoStore';

/**
 * Helper: simulate identityStore state for a user with UUID + legacyId mapping.
 */
function setMigratedIdentity(uuid: string, legacyId: string | null) {
  clearActiveIdentity();
  setActiveIdentity(uuid, legacyId);
  setIdentityReady(true);
}

/**
 * Helper: simulate legacy-only identity.
 */
function setLegacyOnlyIdentity(legacyId: string) {
  clearActiveIdentity();
  setActiveIdentity(null, legacyId);
  setIdentityReady(true);
}

/**
 * Helper: reset identity to not-ready state.
 */
function setIdentityNotReady() {
  clearActiveIdentity();
  setIdentityReady(false);
}

/**
 * Helper: write identity mapping to localStorage mock.
 */
function writeIdentityMap(entries: IdentityMapEntry[]) {
  localStorage.setItem(
    'temubalik_identity_map',
    JSON.stringify(entries)
  );
}

/**
 * Helper: clear all storage keys used by tests.
 */
function clearStorage() {
  localStorage.removeItem('temubalik_reports');
  localStorage.removeItem('temubalik_claims');
  localStorage.removeItem('temubalik_identity_map');
  localStorage.removeItem('temubalik_users');
  localStorage.removeItem('temubalik_session');
}

describe('data.ts regression tests (Fase 7)', () => {
  const baseReport = {
    judul: 'Laporan Test',
    deskripsi: 'Deskripsi test',
    lokasi: 'Lokasi test',
    tanggal: '2026-01-01',
    status: 'hilang' as const,
    gambar: '',
    kategori: 'dompet',
    pelapor: 'Tester',
  };

  beforeEach(() => {
    clearStorage();
    clearActiveIdentity();
    setIdentityReady(false);
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearStorage();
    clearActiveIdentity();
    setIdentityReady(false);
  });

  describe('isSameUser', () => {
    it('returns true for direct match (same string)', () => {
      expect(isSameUser('uuid-123', 'uuid-123')).toBe(true);
      expect(isSameUser('legacy-456', 'legacy-456')).toBe(true);
    });

    it('returns true when UUID and legacyId connected via valid mapping', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      expect(isSameUser('uuid-123', 'legacy-456')).toBe(true);
      expect(isSameUser('legacy-456', 'uuid-123')).toBe(true);
    });

    it('returns false for different users (no mapping)', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      expect(isSameUser('uuid-123', 'uuid-789')).toBe(false);
      expect(isSameUser('legacy-456', 'legacy-999')).toBe(false);
    });

    it('returns false for empty ID', () => {
      expect(isSameUser('', 'uuid-123')).toBe(false);
      expect(isSameUser('uuid-123', '')).toBe(false);
      expect(isSameUser('', '')).toBe(false);
    });

    it('returns false when identity map is empty', () => {
      writeIdentityMap([]);
      expect(isSameUser('uuid-123', 'legacy-456')).toBe(false);
    });

    it('returns false when identity map is invalid/malformed', () => {
      localStorage.setItem('temubalik_identity_map', 'not-json');
      expect(isSameUser('uuid-123', 'legacy-456')).toBe(false);
    });
  });

  describe('getActiveUserIds', () => {
    it('returns [] when identityReady is false', () => {
      setActiveIdentity('uuid-123', 'legacy-456');
      setIdentityReady(false);
      expect(getActiveUserIds()).toEqual([]);
    });

    it('returns [uuid] when only UUID available', () => {
      setMigratedIdentity('uuid-123', null);
      expect(getActiveUserIds()).toEqual(['uuid-123']);
    });

    it('returns [uuid, legacyId] when mapping valid', () => {
      setMigratedIdentity('uuid-123', 'legacy-456');
      expect(getActiveUserIds()).toEqual(['uuid-123', 'legacy-456']);
    });

    it('returns [legacyId] when legacy-only', () => {
      setLegacyOnlyIdentity('legacy-456');
      expect(getActiveUserIds()).toEqual(['legacy-456']);
    });

    it('returns [] when no identity is set (default state)', () => {
      // identityStore default state is empty (uuid=null, legacyId=null, activeUserIds=[])
      expect(getActiveUserIds()).toEqual([]);
    });
  });

  describe('getUserIdentities and normalizeUserId', () => {
    it('getUserIdentities returns same as getActiveUserIds', () => {
      setMigratedIdentity('uuid-123', 'legacy-456');
      expect(getUserIdentities()).toEqual(['uuid-123', 'legacy-456']);
    });

    it('normalizeUserId returns reportUserId when already in activeIds', () => {
      setMigratedIdentity('uuid-123', 'legacy-456');
      expect(normalizeUserId('uuid-123', ['uuid-123', 'legacy-456'])).toBe('uuid-123');
    });

    it('normalizeUserId maps legacyId to UUID via identity mapping', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-123', 'legacy-456');
      // reportUserId is legacyId, activeIds contains uuid -> should return uuid
      expect(normalizeUserId('legacy-456', ['uuid-123'])).toBe('uuid-123');
    });

    it('normalizeUserId returns original when no mapping match', () => {
      setMigratedIdentity('uuid-123', 'legacy-456');
      expect(normalizeUserId('unknown-id', ['uuid-123'])).toBe('unknown-id');
    });
  });

  describe('Laporan (CRUD)', () => {
    it('saveReport with UUID stores userId=UUID', () => {
      setMigratedIdentity('uuid-123', null);
      const result = saveReport({ ...baseReport });
      expect(result).not.toBeNull();
      expect(result!.userId).toBe('uuid-123');
    });

    it('saveReport with legacy-only stores userId=legacyId', () => {
      setLegacyOnlyIdentity('legacy-456');
      const result = saveReport({ ...baseReport });
      expect(result).not.toBeNull();
      expect(result!.userId).toBe('legacy-456');
    });

    it('saveReport without active identity returns null', () => {
      setIdentityNotReady();
      const result = saveReport({ ...baseReport });
      expect(result).toBeNull();
    });

    it('updateReport by pemilik langsung (UUID matches UUID)', () => {
      setMigratedIdentity('uuid-123', null);
      const saved = saveReport({ ...baseReport });
      const updated = updateReport(saved!.id, { judul: 'Diupdate' });
      expect(updated).not.toBeNull();
      expect(updated!.judul).toBe('Diupdate');
      expect(updated!.userId).toBe('uuid-123');
    });

    it('updateReport by pemilik via mapping valid (UUID edits legacyId report)', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-123', 'legacy-456');
      // Simulate a legacy report owned by legacy-456
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-legacy', userId: 'legacy-456', createdAt: '2026-01-01' },
        ])
      );
      const updated = updateReport('report-legacy', { judul: 'Diupdate via mapping' });
      expect(updated).not.toBeNull();
      expect(updated!.userId).toBe('legacy-456');
    });

    it('updateReport by pengguna lain returns null', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-999', null); // different user
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-other', userId: 'uuid-123', createdAt: '2026-01-01' },
        ])
      );
      const updated = updateReport('report-other', { judul: 'Coba update' });
      expect(updated).toBeNull();
    });

    it('updateReport without userId returns null', () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-nouser', userId: undefined, createdAt: '2026-01-01' },
        ])
      );
      const updated = updateReport('report-nouser', { judul: 'Coba update' });
      expect(updated).toBeNull();
    });

    it('updateReport does not change userId and createdAt', () => {
      setMigratedIdentity('uuid-123', null);
      const saved = saveReport({ ...baseReport });
      const originalCreatedAt = saved!.createdAt;
      const updated = updateReport(saved!.id, {
        judul: 'Diupdate',
      });
      expect(updated!.userId).toBe('uuid-123');
      expect(updated!.createdAt).toBe(originalCreatedAt);
    });

    it('deleteReport by pemilik returns true', async () => {
      setMigratedIdentity('uuid-123', null);
      const saved = saveReport({ ...baseReport });
      const deleted = await deleteReport(saved!.id);
      expect(deleted).toBe(true);
      expect(deletePhoto).toHaveBeenCalledWith(saved!.id);
    });

    it('deleteReport by pengguna lain returns false', async () => {
      setMigratedIdentity('uuid-999', null); // different user
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-delete', userId: 'uuid-123', createdAt: '2026-01-01' },
        ])
      );
      const deleted = await deleteReport('report-delete');
      expect(deleted).toBe(false);
      expect(deletePhoto).not.toHaveBeenCalled();
    });

    it('deleteReport without userId returns false', async () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-delete-nouser', userId: undefined, createdAt: '2026-01-01' },
        ])
      );
      const deleted = await deleteReport('report-delete-nouser');
      expect(deleted).toBe(false);
      expect(deletePhoto).not.toHaveBeenCalled();
    });
  });

  describe('Klaim (Claims)', () => {
    const baseClaimInput = {
      reportId: 'report-claim',
      claimerName: 'Claimer',
      claimerEmail: 'claimer@test.com',
      message: 'Saya klaim laporan ini',
    };

    function setupReportWithOwner(ownerId: string) {
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          {
            ...baseReport,
            id: 'report-claim',
            userId: ownerId,
            createdAt: '2026-01-01',
          },
        ])
      );
    }

    it('mencegah klaim terhadap laporan sendiri (UUID)', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-123');
      const result = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('mencegah klaim terhadap laporan sendiri via mapping (UUID vs legacyId)', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-123', 'legacy-456');
      setupReportWithOwner('legacy-456');
      // claimerId is uuid-123, report.userId is legacy-456 -> same user via mapping
      const result = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('pengguna dapat mengklaim laporan pengguna lain jika validasi terpenuhi', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const result = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).not.toBeNull();
      expect(result!.status).toBe('pending');
      expect(result!.claimerId).toBe('uuid-123');
    });

    it('mencegah klaim duplikat meskipun UUID dan legacyId berbeda dengan mapping valid', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-123', 'legacy-456');
      setupReportWithOwner('uuid-999'); // different owner
      // First claim with uuid-123
      const first = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Pertama'
      );
      expect(first).not.toBeNull();
      // Second claim with legacy-456 (same user via mapping) should be blocked
      const second = saveClaim(
        'report-claim',
        'legacy-456',
        'Claimer',
        'claimer@test.com',
        'Kedua'
      );
      expect(second).toBeNull();
    });

    it('mencegah klaim saat identitas belum siap', () => {
      setIdentityNotReady();
      setupReportWithOwner('uuid-999');
      const result = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('saveClaim menolak laporan tanpa userId', () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-nouser', userId: undefined, createdAt: '2026-01-01' },
        ])
      );
      const result = saveClaim(
        'report-nouser',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('saveClaim menolak laporan yang sudah selesai (completed)', () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          {
            ...baseReport,
            id: 'report-completed',
            userId: 'uuid-456',
            createdAt: '2026-01-01',
            completed: true,
          },
        ])
      );
      const result = saveClaim(
        'report-completed',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('saveClaim menolak laporan yang tidak ada', () => {
      setMigratedIdentity('uuid-123', null);
      // Laporan dengan id "1" tidak ada di localStorage
      const result = saveClaim(
        '1',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Saya klaim'
      );
      expect(result).toBeNull();
    });

    it('getClaimsByUserId mengenali UUID dan legacyId yang terhubung', () => {
      writeIdentityMap([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      setMigratedIdentity('uuid-123', 'legacy-456');
      setupReportWithOwner('uuid-999');
      // Create claim with legacy-456
      saveClaim('report-claim', 'legacy-456', 'Claimer', 'claimer@test.com', 'Test');
      // Query by uuid-123 should return the claim
      const claims = getClaimsByUserId('uuid-123');
      expect(claims.length).toBe(1);
      expect(claims[0].claimerId).toBe('legacy-456');
    });

    it('updateClaimStatus hanya menerima approved atau rejected', () => {
      // User uuid-123 logs in and creates a claim on report owned by uuid-456
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      // Owner uuid-456 logs in and tries to set pending (invalid target status)
      setMigratedIdentity('uuid-456', null);
      const result = updateClaimStatus(claim!.id, 'pending', 'uuid-456');
      expect(result).toBeNull();
    });

    it('updateClaimStatus menerima approved dari pemilik laporan', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      // Owner uuid-456 logs in and approves
      setMigratedIdentity('uuid-456', null);
      const result = updateClaimStatus(claim!.id, 'approved', 'uuid-456');
      expect(result).not.toBeNull();
      expect(result!.status).toBe('approved');
    });

    it('updateClaimStatus menerima rejected dari pemilik laporan', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      // Owner uuid-456 logs in and rejects
      setMigratedIdentity('uuid-456', null);
      const result = updateClaimStatus(claim!.id, 'rejected', 'uuid-456');
      expect(result).not.toBeNull();
      expect(result!.status).toBe('rejected');
    });

    it('updateClaimStatus menolak perubahan ke pending (bukan approved/rejected)', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      setMigratedIdentity('uuid-456', null);
      const result = updateClaimStatus(claim!.id, 'pending', 'uuid-456');
      expect(result).toBeNull();
    });

    it('updateClaimStatus menolak jika klaim bukan pending (sudah approved)', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      setMigratedIdentity('uuid-456', null);
      updateClaimStatus(claim!.id, 'approved', 'uuid-456');
      const result = updateClaimStatus(claim!.id, 'rejected', 'uuid-456');
      expect(result).toBeNull();
    });

    it('updateClaimStatus menolak jika identitas belum siap', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      setIdentityNotReady();
      const result = updateClaimStatus(claim!.id, 'approved', 'uuid-456');
      expect(result).toBeNull();
    });

    it('updateClaimStatus menolak jika bukan pemilik laporan', () => {
      // Laporan dimiliki oleh uuid-456
      setupReportWithOwner('uuid-456');
      // Aktifkan identitas uuid-123
      setMigratedIdentity('uuid-123', null);
      // Buat klaim berstatus pending oleh uuid-123
      const claim = saveClaim(
        'report-claim',
        'uuid-123',
        'Claimer',
        'claimer@test.com',
        'Klaim'
      );
      expect(claim).not.toBeNull();
      // Ganti identitas aktif menjadi uuid-789 (bukan pemilik laporan)
      setMigratedIdentity('uuid-789', null);
      // uuid-789 valid dan aktif, klaim pending, target status valid,
      // laporan valid, tetapi uuid-789 bukan pemilik laporan (uuid-456)
      const result = updateClaimStatus(claim!.id, 'approved', 'uuid-789');
      expect(result).toBeNull();
    });

    it('canClaimReport memeriksa identitas, kepemilikan, status, dan klaim duplikat', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');

      // Valid claim
      const valid = canClaimReport('report-claim', 'uuid-123');
      expect(valid.allowed).toBe(true);

      // Self-claim
      setupReportWithOwner('uuid-123');
      const self = canClaimReport('report-claim', 'uuid-123');
      expect(self.allowed).toBe(false);
      expect(self.reason).toBe('Anda tidak dapat mengklaim laporan sendiri.');

      // Klaim duplikat
      setupReportWithOwner('uuid-456');
      saveClaim('report-claim', 'uuid-123', 'Claimer', 'claimer@test.com', 'Test');
      const dup = canClaimReport('report-claim', 'uuid-123');
      expect(dup.allowed).toBe(false);
      expect(dup.reason).toBe('Anda sudah mengajukan klaim untuk laporan ini.');
    });

    it('canClaimReport menolak laporan yang tidak ada', () => {
      setMigratedIdentity('uuid-123', null);
      const result = canClaimReport('1', 'uuid-123');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Laporan tidak ditemukan.');
    });

    it('canClaimReport menolak laporan yang sudah selesai (completed)', () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          {
            ...baseReport,
            id: 'report-completed',
            userId: 'uuid-456',
            createdAt: '2026-01-01',
            completed: true,
          },
        ])
      );
      const result = canClaimReport('report-completed', 'uuid-123');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Laporan sudah selesai dan tidak dapat diklaim lagi.');
    });

    it('canClaimReport menolak laporan tanpa userId', () => {
      setMigratedIdentity('uuid-123', null);
      localStorage.setItem(
        'temubalik_reports',
        JSON.stringify([
          { ...baseReport, id: 'report-nouser', userId: undefined, createdAt: '2026-01-01' },
        ])
      );
      const result = canClaimReport('report-nouser', 'uuid-123');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Laporan tidak memiliki pemilik terdaftar.');
    });

    it('getClaimsByReportId mengembalikan klaim untuk laporan', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      saveClaim('report-claim', 'uuid-123', 'Claimer', 'claimer@test.com', 'Test');
      const claims = getClaimsByReportId('report-claim');
      expect(claims.length).toBe(1);
    });

    it('getClaimById mengembalikan klaim berdasarkan ID', () => {
      setMigratedIdentity('uuid-123', null);
      setupReportWithOwner('uuid-456');
      const claim = saveClaim('report-claim', 'uuid-123', 'Claimer', 'claimer@test.com', 'Test');
      const found = getClaimById(claim!.id);
      expect(found).not.toBeNull();
      expect(found!.id).toBe(claim!.id);
    });

    it('getClaimById returns null for non-existent ID', () => {
      const found = getClaimById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('Penyimpanan lokal (localStorage)', () => {
    it('key lama tetap dipertahankan setelah fungsi aplikasi berjalan', () => {
      // Seed key lama yang relevan sebelum fungsi aplikasi berjalan
      const originalReports = JSON.stringify([
        { ...baseReport, id: 'report-old', userId: 'uuid-123', createdAt: '2026-01-01' },
      ]);
      const originalIdentityMap = JSON.stringify([
        { uuid: 'uuid-123', legacyId: 'legacy-456', email: 'a@b.com', createdAt: '2026-01-01' },
      ]);
      localStorage.setItem('temubalik_reports', originalReports);
      localStorage.setItem('temubalik_identity_map', originalIdentityMap);

      // Jalankan fungsi aplikasi
      setMigratedIdentity('uuid-123', null);
      saveReport({ ...baseReport });

      // Verifikasi entri laporan lama tetap ada dan tidak dimodifikasi
      const reports = JSON.parse(localStorage.getItem('temubalik_reports')!);
      const oldReport = reports.find((r: { id: string }) => r.id === 'report-old');
      expect(oldReport).toEqual({
        ...baseReport,
        id: 'report-old',
        userId: 'uuid-123',
        createdAt: '2026-01-01',
      });
      expect(reports.length).toBe(2); // 1 lama + 1 baru

      // Verifikasi identity map tidak berubah
      expect(localStorage.getItem('temubalik_identity_map')).toBe(originalIdentityMap);
    });
  });
});
