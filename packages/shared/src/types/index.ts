/**
 * Tipe dasar yang dipakai bersama oleh apps/web dan apps/mobile.
 * Domain-netral — belum ada tipe fitur aplikasi.
 */

/** Hasil operasi yang bisa gagal tanpa melempar exception. */
export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** Arah pengurutan data. */
export type SortDirection = 'asc' | 'desc';

/** Container untuk daftar data terpaginasi. */
export type Paginated<T> = {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
};

/** Input opsional untuk menentukan halaman yang diminta. */
export type PaginationInput = {
  readonly page?: number;
  readonly pageSize?: number;
};

/** String tanggal/waktu format ISO-8601, contoh: `2026-11-29T07:00:00.000Z`. */
export type IsoDateString = string;
