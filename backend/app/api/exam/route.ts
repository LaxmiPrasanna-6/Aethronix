import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Exam } from '@/lib/types/database.types'

// GET /api/exam — list exams for current org
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const sp     = req.nextUrl.searchParams
  const status = sp.get('status')

  let query = supabase
    .from('exams')
    .select('*, created_by_user:users!created_by(username, email)')
    .eq('organization_id', user.organization_id!)
    .order('date', { ascending: false })

  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// POST /api/exam — create exam (admin only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<Exam>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id, id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as {
    name:         string
    subject?:     string
    date:         string
    start_time:   string
    end_time:     string
    target_year?: number
    instructions?: string
  }

  if (!body.name || !body.date || !body.start_time || !body.end_time) {
    return NextResponse.json({ data: null, error: 'name, date, start_time, end_time are required' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('exams')
    .insert({
      organization_id: user.organization_id!,
      created_by:      user.id,
      name:            body.name,
      subject:         body.subject ?? null,
      date:            body.date,
      start_time:      body.start_time,
      end_time:        body.end_time,
      target_year:     body.target_year ?? null,
      instructions:    body.instructions ?? null,
      status:          'draft',
    })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}
