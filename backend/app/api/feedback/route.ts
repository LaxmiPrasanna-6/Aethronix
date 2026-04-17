import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Feedback } from '@/lib/types/database.types'

// GET /api/feedback — list feedback (admin sees all, others see own)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!user) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const sp     = req.nextUrl.searchParams
  const roomId = sp.get('room_id')

  let query = supabase
    .from('feedback')
    .select('*, user:users(username, role), room:rooms(room_id, name)')
    .order('created_at', { ascending: false })

  if (!['admin', 'warden', 'manager'].includes(user.role)) {
    query = query.eq('user_id', user.id)
  }
  if (roomId) query = query.eq('room_id', roomId)

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// POST /api/feedback — submit feedback
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<Feedback>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('id').eq('clerk_id', clerkId).single()
  if (!user) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const body = await req.json() as {
    booking_id?:           string
    hostel_allocation_id?: string
    lodge_allocation_id?:  string
    room_id?:              string
    rating:                number
    comment?:              string
    facilities_worked?:    boolean
    issues?:               string[]
  }

  if (!body.rating || body.rating < 1 || body.rating > 5) {
    return NextResponse.json({ data: null, error: 'Rating must be between 1 and 5' }, { status: 400 })
  }

  // Verify the booking/allocation belongs to the user
  if (body.booking_id) {
    const { data: booking } = await supabase.from('bookings').select('user_id, room_id').eq('id', body.booking_id).single()
    if (!booking || booking.user_id !== user.id) {
      return NextResponse.json({ data: null, error: 'Not authorized to review this booking' }, { status: 403 })
    }
    body.room_id = body.room_id ?? booking.room_id
  }

  // Check for duplicate feedback
  const { data: existing } = await supabase.from('feedback')
    .select('id')
    .eq('user_id', user.id)
    .eq('booking_id', body.booking_id ?? '')
    .maybeSingle()

  if (existing) {
    return NextResponse.json({ data: null, error: 'Feedback already submitted for this booking' }, { status: 409 })
  }

  const { data, error } = await supabase
    .from('feedback')
    .insert({
      user_id:              user.id,
      booking_id:           body.booking_id ?? null,
      hostel_allocation_id: body.hostel_allocation_id ?? null,
      lodge_allocation_id:  body.lodge_allocation_id ?? null,
      room_id:              body.room_id ?? null,
      rating:               body.rating,
      comment:              body.comment ?? null,
      facilities_worked:    body.facilities_worked ?? null,
      issues:               body.issues ?? null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  // If good feedback, give reputation boost
  if (body.rating >= 4) {
    await supabase.from('reputation_events').insert({
      user_id:      user.id,
      event_type:   'good_feedback',
      points_change: 1,
      booking_id:   body.booking_id ?? null,
      description:  'Received good feedback',
    })
  }

  // Mark booking feedback as given
  if (body.booking_id) {
    await supabase.from('bookings')
      .update({ feedback_requested: false })
      .eq('id', body.booking_id)
  }
  if (body.hostel_allocation_id) {
    await supabase.from('hostel_allocations')
      .update({ feedback_given: true })
      .eq('id', body.hostel_allocation_id)
  }
  if (body.lodge_allocation_id) {
    await supabase.from('lodge_allocations')
      .update({ feedback_given: true })
      .eq('id', body.lodge_allocation_id)
  }

  return NextResponse.json({ data, error: null, message: 'Thank you for your feedback!' }, { status: 201 })
}
