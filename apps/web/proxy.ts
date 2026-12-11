import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Proxy Supabase SSR untuk Next.js 16 App Router.
 * Memastikan sesi Supabase tersedia di Server Components dan Route Handlers
 * dengan menyinkronkan cookie auth antara request dan response.
 * Cookie adapter menggunakan getAll/setAll sesuai dokumentasi @supabase/ssr terbaru.
 * Tidak menggunakan service_role atau secret key.
 * Tidak melakukan redirect atau proteksi halaman login karena autentikasi TEMUBALIK
 * masih menggunakan localStorage.
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set({ name, value })
          })

          supabaseResponse = NextResponse.next({ request })

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set({ name, value, ...options })
          })

          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value)
          })
        },
      },
    }
  )

  await supabase.auth.getClaims()

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match semua request kecuali:
     * - _next/static (file statis)
     * - _next/image (gambar optimasi Next.js)
     * - favicon.ico
     * - file publik (svg, png, jpg, jpeg, gif, webp)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
