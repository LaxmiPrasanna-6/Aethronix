import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { processBooking } from '@/lib/utils/booking'
import type { ApiResponse, Priority, RoomType } from '@/lib/types/database.types'

// GET /api/bookings — list bookings (filtered by role)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })

  const sp     = req.nextUrl.searchParams
  const status = sp.get('status')
  const date   = sp.get('date')
  const roomId = sp.get('room_id')
  const page   = parseInt(sp.get('page') ?? '1')
  const limit  = parseInt(sp.get('limit') ?? '20')
  const offset = (page - 1) * limit

  let query = supabase
    .from('bookings')
    .select(`
      *,
      user:users(id, username, email, role),
      room:rooms(id, room_id, name, type, capacity, block:blocks(block_number, name)),
      resources:booking_resources(*),
      fairness:fairness_scores(score, was_fair, explanation)
    `, { count: 'exact' })
    .eq('organization_id', currentUser.organization_id!)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  // Staff can see all bookings; students can only see their own
  if (currentUser.role === 'student') {
    query = query.eq('user_id', currentUser.id)
  }

  if (status) query = query.eq('status', status)
  if (date)   query = query.eq('date', date)
  if (roomId) query = query.eq('room_id', roomId)

  const { data, error, count } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })

  return NextResponse.json({
    data,
    error: null,
    total: count ?? 0,
    page,
    limit,
  })
}

// POST /api/bookings — create a new booking
export async function POST(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()

  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })
  if (!currentUser.organization_id) {
    return NextResponse.json({ data: null, error: 'User not associated with an organization' }, { status: 400 })
  }

  // Only authorized users can book
  if (!currentUser.is_authorized) {
    return NextResponse.json({
      data:  null,
      error: 'You are not authorized to make bookings. Contact your admin.',
    }, { status: 403 })
  }

  const body = await req.json() as {
    room_type:         RoomType
    required_capacity: number
    date:              string
    start_time:        string
    end_time:          string
    purpose:           string
    priority:          Priority
    justification:     string
    facilities?:       string[]
    block_id?:         string
    room_id?:          string
    // Multi-resource bundle
    additional_resources?: Array<{ resource_type: string; resource_name?: string }>
  }

  // Validate
  if (!body.room_type || !body.date || !body.start_time || !body.end_time
      || !body.purpose || !body.priority || !body.justification) {
    return NextResponse.json({ data: null, error: 'Missing required fields' }, { status: 400 })
  }

  if (body.start_time >= body.end_time) {
    return NextResponse.json({ data: null, error: 'end_time must be after start_time' }, { status: 400 })
  }

  const result = await processBooking(supabase, {
    org_id:            currentUser.organization_id,
    user_id:           currentUser.id,
    room_type:         body.room_type,
    required_capacity: body.required_capacity,
    date:              body.date,
    start_time:        body.start_time,
    end_time:          body.end_time,
    purpose:           body.purpose,
    priority:          body.priority,
    justification:     body.justification,
    facilities:        body.facilities,
    block_id:          body.block_id,
    room_id:           body.room_id,
  }, currentUser)

  // Handle multi-resource bundle
  if (result.success && result.booking_id && body.additional_resources?.length) {
    const resourceRows = body.additional_resources.map(r => ({
      booking_id:    result.booking_id!,
      resource_type: r.resource_type,
      resource_name: r.resource_name ?? null,
      status:        'allocated' as const,
    }))
    await supabase.from('booking_resources').insert(resourceRows)
  }

  const statusCode = result.success ? 201 : (result.status === 'waitlisted' ? 202 : 409)
  return NextResponse.json({ data: result, error: result.success ? null : result.message }, { status: statusCode })
}
