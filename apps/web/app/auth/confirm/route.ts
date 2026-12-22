import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const token_hash = searchParams.get("token_hash")
  const type = searchParams.get("type")

  // Jika URL memiliki authorization code dari callback PKCE Supabase.
  if (code) {
    const supabase = await createClient()
    const isRecovery = type === 'recovery'

    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code)

      if (error) {
        return NextResponse.redirect(
          new URL(
            isRecovery
              ? "/auth/lupa-sandi?error=invalid_link"
              : "/masuk?confirmationError=1",
            request.url
          )
        )
      }

      // Jika callback adalah untuk recovery password, arahkan ke halaman reset.
      if (isRecovery) {
        return NextResponse.redirect(
          new URL("/auth/reset-sandi?type=recovery", request.url)
        )
      }

      // Konfirmasi pendaftaran email (alur lama, dipertahankan).
      return NextResponse.redirect(new URL("/masuk?verified=1", request.url))
    } catch {
      return NextResponse.redirect(
        new URL(
          isRecovery
            ? "/auth/lupa-sandi?error=invalid_link"
            : "/masuk?confirmationError=1",
          request.url
        )
      )
    }
  }

  // Jika URL memiliki token_hash dan type (bukan code), gunakan verifyOtp
  // (digunakan untuk konfirmasi perubahan email).
  if (token_hash && type) {
    const supabase = await createClient()

    try {
      const { error } = await supabase.auth.verifyOtp({
        token_hash,
        type,
      })

      if (error) {
        return NextResponse.redirect(
          new URL("/masuk?confirmationError=1", request.url)
        )
      }

      // Verifikasi berhasil. Email baru telah dikonfirmasi.
      return NextResponse.redirect(new URL("/pengaturan?emailConfirmed=1", request.url))
    } catch {
      return NextResponse.redirect(
        new URL("/masuk?confirmationError=1", request.url)
      )
    }
  }

  // Parameter tidak lengkap: tidak ada code dan tidak ada token_hash+type.
  return NextResponse.redirect(
    new URL(
      type === 'recovery'
        ? "/auth/lupa-sandi?error=invalid_link"
        : "/masuk?confirmationError=1",
      request.url
    )
  )
}
