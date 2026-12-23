/**
 * Client-side identity store (modul tunggal, bukan React component).
 * Bertindak sebagai sumber identitas aktif yang dapat diakses secara sinkron
 * oleh `data.ts`. Dikelola oleh `AuthProvider`.
 *
 * Store ini tidak membaca dan tidak menulis localStorage.
 * Semua mutasi hanya dilakukan di browser melalui AuthProvider ("use client").
 * Saat SSR, getter mengembalikan nilai default kosong.
 */

export interface ActiveIdentity {
  uuid: string | null;
  legacyId: string | null;
  activeUserIds: string[];
  identityReady: boolean;
}

// State tunggal di scope modul. Tidak ada state duplikat di AuthProvider.
let uuidState: string | null = null;
let legacyIdState: string | null = null;
let activeUserIdsState: string[] = [];
let identityReadyState = false;

/**
 * Menghitung activeUserIds secara internal berdasarkan uuid dan legacyId.
 * Tidak menerima parameter activeUserIds dari pemanggil.
 */
function computeActiveUserIds(
  uuid: string | null,
  legacyId: string | null
): string[] {
  if (uuid && uuid.trim() !== '') {
    if (
      legacyId &&
      legacyId.trim() !== '' &&
      legacyId.trim() !== uuid.trim()
    ) {
      return [uuid.trim(), legacyId.trim()];
    }
    return [uuid.trim()];
  }
  if (legacyId && legacyId.trim() !== '') {
    return [legacyId.trim()];
  }
  return [];
}

/**
 * menetapkan uuid, legacyId, dan activeUserIds (dihitung internal),
 * dan selalu menetapkan identityReady = false sebagai bagian dari penulisan.
 */
export function setActiveIdentity(
  uuid: string | null,
  legacyId: string | null
): void {
  uuidState = uuid;
  legacyIdState = legacyId;
  activeUserIdsState = computeActiveUserIds(uuid, legacyId);
  identityReadyState = false;
}

/**
 * Menandai apakah resolusi identitas selesai.
 * Hanya dimiliki oleh identityStore, tidak ada duplikasi state di AuthProvider.
 */
export function setIdentityReady(ready: boolean): void {
  identityReadyState = ready;
}

/**
 * Mengembalikan salinan identitas aktif. Dipanggil oleh getActiveUserIds()
 * di data.ts untuk membaca identitas secara sinkron.
 */
export function getActiveIdentity(): ActiveIdentity {
  return {
    uuid: uuidState,
    legacyId: legacyIdState,
    activeUserIds: [...activeUserIdsState],
    identityReady: identityReadyState,
  };
}

/**
 * Mengosongkan uuid, legacyId, activeUserIds, dan menetapkan
 * identityReady = false. Tidak menyentuh activeSupabaseUUIDRef (di AuthProvider).
 */
export function clearActiveIdentity(): void {
  uuidState = null;
  legacyIdState = null;
  activeUserIdsState = [];
  identityReadyState = false;
}

/**
 * Mengembalikan true hanya jika identityReady === true.
 */
export function isIdentityReady(): boolean {
  return identityReadyState;
}
