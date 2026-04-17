import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { notifyBookingApproved } from '@/lib/utils/notifications'
import type { ApiResponse, Booking } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// POST /api/bookings/[id]/approve — admin approves a pending student booking
export async function POST(req: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Booking>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data: admin } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()

  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const { data: booking } = await supabase
    .from('bookings').select('*, room:rooms(name, room_id)').eq('id', id).single()

  if (!booking) return NextResponse.json({ data: null, error: 'Booking not found' }, { status: 404 })
  if (booking.organization_id !== admin.organization_id) {
    return NextResponse.json({ data: null, error: 'Not authorized' }, { status: 403 })
  }
  if (booking.status !== 'pending') {
    return NextResponse.json({ data: null, error: `Booking status is already '${booking.status}'` }, { status: 400 })
  }

  // Check for conflicts before approving
  const { data: conflicts } = await supabase.rpc('check_booking_conflict', {
    p_room_id:    booking.room_id,
    p_date:       booking.date,
    p_start_time: booking.start_time,
    p_end_time:   booking.end_time,
    p_exclude_id: booking.id,
  })

  if (conflicts && conflicts.length > 0) {
    return NextResponse.json({
      data:  null,
      error: 'Cannot approve: conflicting approved bookings exist for this time slot.',
    }, { status: 409 })
  }

  const checkinDeadline = new Date(
    new Date(`${booking.date}T${booking.start_time}`).getTime() + 10 * 60 * 1000
  ).toISOString()

  const { data, error } = await supabase
    .from('bookings')
    .update({
      status:           'approved',
      approved_by:      admin.id,
      approved_at:      new Date().toISOString(),
      checkin_deadline: checkinDeadline,
    })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  const room = (booking as any).room
  await notifyBookingApproved(
    supabase,
    booking.user_id,
    id,
    room?.name ?? room?.room_id ?? 'Room',
    booking.date,
    booking.start_time
  )

  return NextResponse.json({ data, error: null, message: 'Booking approved' })
}
