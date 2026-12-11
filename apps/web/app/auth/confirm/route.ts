import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")

  // Validasi authorization code wajib tersedia
  if (!code) {
    return NextResponse.redirect(
      new URL("/masuk?confirmationError=1", request.url)
    )
  }

  const supabase = await createClient()

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) {
      return NextResponse.redirect(
        new URL("/masuk?confirmationError=1", request.url)
      )
    }

    // Verifikasi berhasil. Supabase telah membuat session melalui cookie SSR
    // (cookie adapter getAll/setAll di server.ts menyimpan Set-Cookie pada
    // respons redirect). Redirect ke /masuk?verified=1 tanpa membawa code.
    return NextResponse.redirect(new URL("/masuk?verified=1", request.url))
  } catch {
    return NextResponse.redirect(
      new URL("/masuk?confirmationError=1", request.url)
    )
  }
}
