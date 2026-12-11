import { createBrowserClient } from '@supabase/ssr'

/**
 * Membuat Supabase client untuk browser (Client Components).
 * Menggunakan env variabel publik yang aman diekspos ke klien.
 * Tidak menggunakan service_role atau secret key.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
