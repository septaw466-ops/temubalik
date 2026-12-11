import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * Membuat Supabase client untuk server (Server Components dan Route Handlers).
 * Menggunakan cookies() dari next/headers untuk mengelola sesi Supabase.
 * Cookie adapter menggunakan getAll/setAll sesuai dokumentasi @supabase/ssr terbaru.
 * Tidak menggunakan service_role atau secret key.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll().map(({ name, value }) => ({
            name,
            value,
          }))
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set({ name, value, ...options })
            })
          } catch {
            // Mengabaikan error saat mengatur cookie dalam respons yang sudah ditutup
          }
        },
      },
    }
  )
}
