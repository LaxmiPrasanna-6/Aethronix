import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Notification } from '@/lib/types/database.types'

// GET /api/notifications — get current user's notifications
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('id').eq('clerk_id', clerkId).single()
  if (!user) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const sp      = req.nextUrl.searchParams
  const unread  = sp.get('unread') === 'true'
  const page    = parseInt(sp.get('page') ?? '1')
  const limit   = parseInt(sp.get('limit') ?? '20')

  let query = supabase
    .from('notifications')
    .select('*', { count: 'exact' })
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range((page - 1) * limit, page * limit - 1)

  if (unread) query = query.eq('is_read', false)

  const { data, error, count } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })

  return NextResponse.json({ data, error: null, total: count, unread_count: count, page, limit })
}

// PATCH /api/notifications — mark as read
// Body: { ids?: string[], mark_all?: boolean }
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<null>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('id').eq('clerk_id', clerkId).single()
  if (!user) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const body = await req.json() as { ids?: string[]; mark_all?: boolean }

  let query = supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)

  if (!body.mark_all && body.ids?.length) {
    query = query.in('id', body.ids)
  }

  const { error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data: null, error: null, message: 'Notifications marked as read' })
}
