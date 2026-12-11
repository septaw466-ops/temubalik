import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, MIN_PAGE } from '../constants';
import type { Paginated, PaginationInput, Result, SortDirection } from '../types';

/** Pembuat sukses untuk `Result`. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** Pembuat gagal untuk `Result`. */
export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/**
 * Menormalkan input paginasi: nilai tidak valid jatuh ke default,
 * `pageSize` dikuat ke MAX_PAGE_SIZE.
 */
export function resolvePagination(
  input: PaginationInput = {},
): { page: number; pageSize: number } {
  const page =
    typeof input.page === 'number' &&
    Number.isInteger(input.page) &&
    input.page >= MIN_PAGE
      ? input.page
      : MIN_PAGE;

  const requestedPageSize =
    typeof input.pageSize === 'number' &&
    Number.isInteger(input.pageSize) &&
    input.pageSize > 0
      ? input.pageSize
      : DEFAULT_PAGE_SIZE;

  return { page, pageSize: Math.min(requestedPageSize, MAX_PAGE_SIZE) };
}

/** Metadata paginasi untuk `totalItems` yang diberikan. `totalPages` 0 bila kosong. */
export function buildPaginationMeta<T>(
  totalItems: number,
  pagination: { page: number; pageSize: number },
): Omit<Paginated<T>, 'items'> {
  const safeTotal =
    Number.isInteger(totalItems) && totalItems >= 0 ? totalItems : 0;
  return {
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalItems: safeTotal,
    totalPages: Math.ceil(safeTotal / pagination.pageSize),
  };
}
