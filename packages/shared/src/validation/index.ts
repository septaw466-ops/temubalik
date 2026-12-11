import { SORT_DIRECTIONS } from '../constants';
import type { SortDirection } from '../types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

/** String tidak kosong setelah di-trim. */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Format email kasar (regex) + batas panjang RFC 5322 (254 karakter). */
export function isEmail(value: unknown): value is string {
  return isNonEmptyString(value) && value.length <= 254 && EMAIL_RE.test(value);
}

/** String ISO-8601 yang benar-benar bisa diparse oleh `Date.parse`. */
export function isIsoDateString(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    ISO_DATE_RE.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/** URL http/https yang valid. */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Bilangan bulat positif. */
export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Termasuk salah satu dari `SORT_DIRECTIONS`. */
export function isSortDirection(value: unknown): value is SortDirection {
  return (
    typeof value === 'string' &&
    (SORT_DIRECTIONS as readonly string[]).includes(value)
  );
}
