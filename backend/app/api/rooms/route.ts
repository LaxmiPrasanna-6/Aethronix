import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Room, RoomType, Facility } from '@/lib/types/database.types'

// GET /api/rooms — list rooms with optional filters
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('organization_id').eq('clerk_id', clerkId).single()
  if (!user?.organization_id) return NextResponse.json({ data: null, error: 'No org' }, { status: 400 })

  const sp      = req.nextUrl.searchParams
  const type    = sp.get('type') as RoomType | null
  const blockId = sp.get('block_id')
  const active  = sp.get('active') !== 'false'

  let query = supabase
    .from('rooms')
    .select(`
      *,
      block:blocks(id, block_number, name),
      department:departments(id, name),
      facilities:room_facilities(*)
    `)
    .eq('organization_id', user.organization_id)
    .eq('is_active', active)
    .order('room_id')

  if (type)    query = query.eq('type', type)
  if (blockId) query = query.eq('block_id', blockId)

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// POST /api/rooms — create room with facilities (admin only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<Room>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as {
    room_id:       string
    name?:         string
    type:          RoomType
    capacity:      number
    block_id?:     string
    department_id?: string
    floor?:        number
    latitude?:     number
    longitude?:    number
    facilities?:   Array<{ facility: Facility; quantity?: number; is_working?: boolean }>
  }

  const { facilities, ...roomData } = body

  const { data: room, error: roomErr } = await supabase
    .from('rooms')
    .insert({ ...roomData, organization_id: user.organization_id! })
    .select()
    .single()

  if (roomErr || !room) {
    return NextResponse.json({ data: null, error: roomErr?.message ?? 'Failed to create room' }, { status: 400 })
  }

  // Insert facilities
  if (facilities && facilities.length > 0) {
    await supabase.from('room_facilities').insert(
      facilities.map(f => ({
        room_id:    room.id,
        facility:   f.facility,
        quantity:   f.quantity ?? 1,
        is_working: f.is_working ?? true,
      }))
    )
  }

  return NextResponse.json({ data: room, error: null }, { status: 201 })
}
