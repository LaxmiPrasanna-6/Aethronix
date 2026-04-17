import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Booking } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// POST /api/bookings/[id]/checkin — user checks in to an approved booking
export async function POST(_: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Booking>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const { data: booking } = await supabase
    .from('bookings').select('*').eq('id', id).single()

  if (!booking) return NextResponse.json({ data: null, error: 'Booking not found' }, { status: 404 })

  // Only the booking owner can check in
  if (booking.user_id !== currentUser.id) {
    return NextResponse.json({ data: null, error: 'Not your booking' }, { status: 403 })
  }

  if (booking.status !== 'approved') {
    return NextResponse.json({
      data: null, error: `Cannot check in: booking status is '${booking.status}'`
    }, { status: 400 })
  }

  // Check if check-in deadline has passed
  if (booking.checkin_deadline && new Date() > new Date(booking.checkin_deadline)) {
    return NextResponse.json({
      data: null, error: 'Check-in deadline has passed. Booking was auto-cancelled.'
    }, { status: 410 })
  }

  const now = new Date().toISOString()

  const { data, error } = await supabase
    .from('bookings')
    .update({ status: 'checked_in', checked_in_at: now })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  // Reward reputation for on-time check-in
  await supabase.from('reputation_events').insert({
    user_id:      currentUser.id,
    event_type:   'check_in',
    points_change: 2,
    booking_id:   id,
    description:  'On-time check-in',
  })
  await supabase.from('users').update({
    reputation_score: Math.min(100, currentUser.reputation_score + 2),
  }).eq('id', currentUser.id)

  return NextResponse.json({ data, error: null, message: 'Checked in successfully!' })
}

// POST /api/bookings/[id]/checkout — user checks out (marks as completed)
// (Separate endpoint for clarity)
export async function DELETE(_: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Booking>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('id').eq('clerk_id', clerkId).single()

  const { data: booking } = await supabase.from('bookings').select('*').eq('id', id).single()
  if (!booking || booking.user_id !== currentUser?.id) {
    return NextResponse.json({ data: null, error: 'Not authorized' }, { status: 403 })
  }

  const { data, error } = await supabase
    .from('bookings')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null, message: 'Checkout complete. Please provide feedback!' })
}
