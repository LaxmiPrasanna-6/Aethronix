import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, HostelAllocation } from '@/lib/types/database.types'

// GET /api/hostel/allocations — list all active allocations (warden only)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'warden') {
    return NextResponse.json({ data: null, error: 'Warden access required' }, { status: 403 })
  }

  const sp     = req.nextUrl.searchParams
  const status = sp.get('status') ?? 'active'
  const dept   = sp.get('department')
  const year   = sp.get('year') ? parseInt(sp.get('year')!) : null
  const page   = parseInt(sp.get('page') ?? '1')
  const limit  = parseInt(sp.get('limit') ?? '50')
  const offset = (page - 1) * limit

  let query = supabase
    .from('hostel_allocations')
    .select(`
      *,
      hostel_room:hostel_rooms(room_number, floor, type, sharing_type, block),
      bed:beds(bed_number, near_nurse_station, near_window),
      allocated_by_user:users!allocated_by(username)
    `, { count: 'exact' })
    .eq('organization_id', user.organization_id!)
    .eq('status', status)
    .order('allocated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (dept) query = query.eq('student_department', dept)
  if (year) query = query.eq('student_year', year)

  const { data, error, count } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null, total: count, page, limit })
}

// POST /api/hostel/allocations — allocate a bed to a student (warden only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<HostelAllocation>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id, id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'warden') {
    return NextResponse.json({ data: null, error: 'Warden access required' }, { status: 403 })
  }

  const body = await req.json() as {
    student_name:       string
    student_roll?:      string
    student_department?: string
    student_year?:      number
    student_phone?:     string
    hostel_room_id:     string
    bed_id?:            string    // if specific bed requested
    notes?:             string
    prefer_near_nurse?: boolean
    prefer_near_window?: boolean
  }

  // Verify room exists and has space
  const { data: room } = await supabase
    .from('hostel_rooms')
    .select('*, beds(*)')
    .eq('id', body.hostel_room_id)
    .eq('organization_id', user.organization_id!)
    .single()

  if (!room) return NextResponse.json({ data: null, error: 'Room not found' }, { status: 404 })
  if (room.occupied_beds >= room.total_beds) {
    return NextResponse.json({ data: null, error: 'Room is fully occupied' }, { status: 409 })
  }

  // Find an available bed
  let bedId = body.bed_id
  if (!bedId) {
    const availableBeds = (room.beds as Array<{
      id: string; is_occupied: boolean; near_nurse_station: boolean; near_window: boolean
    }>).filter(b => !b.is_occupied)

    if (availableBeds.length === 0) {
      return NextResponse.json({ data: null, error: 'No available beds in this room' }, { status: 409 })
    }

    // Proximity-aware bed selection
    let selectedBed = availableBeds[0]
    if (body.prefer_near_nurse) {
      selectedBed = availableBeds.find(b => b.near_nurse_station) ?? availableBeds[0]
    } else if (body.prefer_near_window) {
      selectedBed = availableBeds.find(b => b.near_window) ?? availableBeds[0]
    }
    bedId = selectedBed.id
  } else {
    // Verify bed is available
    const { data: bed } = await supabase.from('beds').select('is_occupied').eq('id', bedId).single()
    if (bed?.is_occupied) {
      return NextResponse.json({ data: null, error: 'This bed is already occupied' }, { status: 409 })
    }
  }

  const { data, error } = await supabase
    .from('hostel_allocations')
    .insert({
      organization_id:    user.organization_id!,
      student_name:       body.student_name,
      student_roll:       body.student_roll ?? null,
      student_department: body.student_department ?? null,
      student_year:       body.student_year ?? null,
      student_phone:      body.student_phone ?? null,
      hostel_room_id:     body.hostel_room_id,
      bed_id:             bedId,
      allocated_by:       user.id,
      notes:              body.notes ?? null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}

// PATCH /api/hostel/allocations?id=<uuid>&action=vacate — vacate a bed
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<HostelAllocation>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const allocationId = req.nextUrl.searchParams.get('id')
  const action       = req.nextUrl.searchParams.get('action')
  if (!allocationId) return NextResponse.json({ data: null, error: 'Allocation ID required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'warden') {
    return NextResponse.json({ data: null, error: 'Warden access required' }, { status: 403 })
  }

  if (action === 'vacate') {
    const { data, error } = await supabase
      .from('hostel_allocations')
      .update({ status: 'vacated', vacated_at: new Date().toISOString() })
      .eq('id', allocationId)
      .eq('organization_id', user.organization_id!)
      .select()
      .single()

    if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
    return NextResponse.json({ data, error: null, message: 'Room vacated. Feedback request sent.' })
  }

  return NextResponse.json({ data: null, error: 'Unknown action' }, { status: 400 })
}
