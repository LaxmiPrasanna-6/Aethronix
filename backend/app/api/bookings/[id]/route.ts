import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Booking } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// GET /api/bookings/[id]
export async function GET(_: NextRequest, { params }: Params): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      user:users(id, username, email, role, reputation_score),
      room:rooms(*, block:blocks(*), facilities:room_facilities(*)),
      resources:booking_resources(*),
      fairness:fairness_scores(*),
      override_booking:bookings!override_booking_id(id, status, user:users(username, role))
    `)
    .eq('id', id)
    .single()

  if (error || !data) return NextResponse.json({ data: null, error: 'Booking not found' }, { status: 404 })
  return NextResponse.json({ data, error: null })
}

// PATCH /api/bookings/[id] — update (cancel own booking)
export async function PATCH(req: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Booking>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const { data: booking } = await supabase.from('bookings').select('*').eq('id', id).single()
  if (!booking) return NextResponse.json({ data: null, error: 'Booking not found' }, { status: 404 })

  // Only owner or admin can update
  if (booking.user_id !== currentUser.id && currentUser.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Not authorized' }, { status: 403 })
  }

  const body = await req.json() as { action: 'cancel' }

  if (body.action === 'cancel') {
    if (!['pending', 'approved'].includes(booking.status)) {
      return NextResponse.json({
        data: null, error: `Cannot cancel a booking with status: ${booking.status}`
      }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .select()
      .single()

    if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

    // Track reputation: early cancel (>24h before) is fine; late cancel (<2h) is penalized
    const bookingStart = new Date(`${booking.date}T${booking.start_time}`)
    const hoursUntil = (bookingStart.getTime() - Date.now()) / (1000 * 60 * 60)

    if (hoursUntil < 2) {
      await supabase.from('reputation_events').insert({
        user_id:      currentUser.id,
        event_type:   'late_cancel',
        points_change: -5,
        booking_id:   id,
        description:  'Late cancellation (< 2 hours before booking)',
      })
      await supabase.from('users').update({
        reputation_score: Math.max(0, currentUser.reputation_score - 5),
      }).eq('id', currentUser.id)
    }

    return NextResponse.json({ data, error: null, message: 'Booking cancelled' })
  }

  return NextResponse.json({ data: null, error: 'Unknown action' }, { status: 400 })
}
