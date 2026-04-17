import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase/server'

// GET /api/health — verify Supabase connection (no auth required)
export async function GET() {
  try {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('organizations').select('id').limit(1)
    if (error) {
      return NextResponse.json(
        { status: 'error', supabase: false, message: error.message },
        { status: 503 }
      )
    }
    return NextResponse.json({
      status: 'ok',
      supabase: true,
      timestamp: new Date().toISOString(),
      version: '1.0.0',
    })
  } catch (e: unknown) {
    return NextResponse.json(
      { status: 'error', message: e instanceof Error ? e.message : 'Unknown error' },
      { status: 503 }
    )
  }
}
