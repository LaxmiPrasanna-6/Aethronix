import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Waitlist } from '@/lib/types/database.types'

// GET /api/waitlist — list waitlist entries
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const sp     = req.nextUrl.searchParams
  const roomId = sp.get('room_id')
  const date   = sp.get('date')

  let query = supabase
    .from('waitlist')
    .select(`
      *,
      user:users(id, username, email, role),
      room:rooms(id, room_id, name, type)
    `)
    .eq('organization_id', currentUser.organization_id!)
    .eq('status', 'waiting')
    .order('position', { ascending: true })

  if (currentUser.role === 'student') {
    query = query.eq('user_id', currentUser.id)
  }
  if (roomId) query = query.eq('room_id', roomId)
  if (date)   query = query.eq('date', date)

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// DELETE /api/waitlist?id=<uuid> — cancel waitlist entry
export async function DELETE(req: NextRequest): Promise<NextResponse<ApiResponse<null>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const entryId = req.nextUrl.searchParams.get('id')
  if (!entryId) return NextResponse.json({ data: null, error: 'Entry ID required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('id, role').eq('clerk_id', clerkId).single()

  const { data: entry } = await supabase.from('waitlist').select('user_id').eq('id', entryId).single()
  if (!entry) return NextResponse.json({ data: null, error: 'Entry not found' }, { status: 404 })

  if (entry.user_id !== currentUser?.id && currentUser?.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Not authorized' }, { status: 403 })
  }

  const { error } = await supabase.from('waitlist').update({ status: 'cancelled' }).eq('id', entryId)
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data: null, error: null, message: 'Removed from waitlist' })
}
