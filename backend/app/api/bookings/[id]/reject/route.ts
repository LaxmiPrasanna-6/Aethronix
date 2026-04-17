import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { notifyBookingRejected } from '@/lib/utils/notifications'
import type { ApiResponse, Booking } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// POST /api/bookings/[id]/reject — admin rejects a pending booking
export async function POST(req: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Booking>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data: admin } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as { reason?: string }
  const { data: booking } = await supabase.from('bookings').select('*').eq('id', id).single()

  if (!booking) return NextResponse.json({ data: null, error: 'Booking not found' }, { status: 404 })
  if (booking.organization_id !== admin.organization_id) {
    return NextResponse.json({ data: null, error: 'Not authorized' }, { status: 403 })
  }
  if (!['pending', 'approved'].includes(booking.status)) {
    return NextResponse.json({ data: null, error: `Cannot reject booking with status '${booking.status}'` }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('bookings')
    .update({
      status:           'rejected',
      rejection_reason: body.reason ?? 'Rejected by admin',
    })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  await notifyBookingRejected(supabase, booking.user_id, id, body.reason)

  return NextResponse.json({ data, error: null, message: 'Booking rejected' })
}
