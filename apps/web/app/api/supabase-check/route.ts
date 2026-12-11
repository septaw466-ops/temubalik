import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * Endpoint pengujian sementara untuk verifikasi koneksi Supabase Cloud.
 * Menggunakan server client dari lib/supabase/server.ts.
 * Melakukan query sederhana ke public.reports dengan select('id').limit(1).
 * Tidak mengembalikan isi laporan atau informasi pengguna.
 */
export async function GET() {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('reports')
      .select('id')
      .limit(1)

    if (error) {
      return NextResponse.json(
        {
          connected: false,
          selectSuccess: false,
          reason: error.message,
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      connected: true,
      selectSuccess: true,
      sampleRows: data.length,
    })
  } catch (err: unknown) {
    return NextResponse.json(
      {
        connected: false,
        selectSuccess: false,
        reason: err instanceof Error ? err.message : 'Kesalahan tidak diketahui',
      },
      { status: 500 }
    )
  }
}
