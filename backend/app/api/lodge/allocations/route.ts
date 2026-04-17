import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, LodgeAllocation } from '@/lib/types/database.types'

// GET /api/lodge/allocations
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  const sp     = req.nextUrl.searchParams
  const status = sp.get('status') ?? 'active'
  const page   = parseInt(sp.get('page') ?? '1')
  const limit  = parseInt(sp.get('limit') ?? '50')

  const { data, error, count } = await supabase
    .from('lodge_allocations')
    .select('*, lodge_room:lodge_rooms(*)', { count: 'exact' })
    .eq('organization_id', user.organization_id!)
    .eq('status', status)
    .order('allocated_at', { ascending: false })
    .range((page - 1) * limit, page * limit - 1)

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null, total: count, page, limit })
}

// POST /api/lodge/allocations — allocate lodge room
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<LodgeAllocation>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id, id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  const body = await req.json() as {
    guest_name:      string
    guest_phone?:    string
    guest_id_proof?: string
    lodge_room_id:   string
    check_in_date:   string
    check_out_date?: string
    food_option?:    'with_food' | 'without_food'
    notes?:          string
  }

  // Verify room has space
  const { data: room } = await supabase
    .from('lodge_rooms')
    .select('*')
    .eq('id', body.lodge_room_id)
    .eq('organization_id', user.organization_id!)
    .single()

  if (!room) return NextResponse.json({ data: null, error: 'Room not found' }, { status: 404 })
  if (room.occupied_beds >= room.total_beds) {
    return NextResponse.json({ data: null, error: 'Room is fully occupied' }, { status: 409 })
  }

  // Determine bed number
  const { data: activeAllocs } = await supabase
    .from('lodge_allocations')
    .select('bed_number')
    .eq('lodge_room_id', body.lodge_room_id)
    .eq('status', 'active')

  const occupiedBedNums = new Set((activeAllocs ?? []).map(a => a.bed_number))
  let nextBedNum = ''
  for (let i = 1; i <= room.total_beds; i++) {
    const bn = `B${i}`
    if (!occupiedBedNums.has(bn)) { nextBedNum = bn; break }
  }

  if (!nextBedNum) {
    return NextResponse.json({ data: null, error: 'No available beds' }, { status: 409 })
  }

  // Calculate pricing (optional)
  const basePrice = room.price_per_bed ?? 0
  const foodExtra = body.food_option === 'with_food' ? (room.price_with_food ?? 0) : 0
  const totalAmount = basePrice + foodExtra

  const { data, error } = await supabase
    .from('lodge_allocations')
    .insert({
      organization_id: user.organization_id!,
      guest_name:      body.guest_name,
      guest_phone:     body.guest_phone ?? null,
      guest_id_proof:  body.guest_id_proof ?? null,
      lodge_room_id:   body.lodge_room_id,
      bed_number:      nextBedNum,
      check_in_date:   body.check_in_date,
      check_out_date:  body.check_out_date ?? null,
      food_option:     body.food_option ?? room.food_option,
      allocated_by:    user.id,
      notes:           body.notes ?? null,
      total_amount:    totalAmount > 0 ? totalAmount : null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}

// PATCH /api/lodge/allocations?id=<uuid>&action=vacate
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<LodgeAllocation>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const id     = req.nextUrl.searchParams.get('id')
  const action = req.nextUrl.searchParams.get('action')
  if (!id) return NextResponse.json({ data: null, error: 'ID required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  if (action === 'vacate') {
    const body = await req.json() as { check_out_date?: string; total_amount?: number }
    const { data, error } = await supabase
      .from('lodge_allocations')
      .update({
        status:         'vacated',
        vacated_at:     new Date().toISOString(),
        check_out_date: body.check_out_date ?? new Date().toISOString().split('T')[0],
        total_amount:   body.total_amount ?? undefined,
      })
      .eq('id', id)
      .eq('organization_id', user.organization_id!)
      .select()
      .single()

    if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
    return NextResponse.json({ data, error: null, message: 'Guest checked out. Please collect feedback.' })
  }

  return NextResponse.json({ data: null, error: 'Unknown action' }, { status: 400 })
}
