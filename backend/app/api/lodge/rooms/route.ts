import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, LodgeRoom } from '@/lib/types/database.types'

// GET /api/lodge/rooms — list lodge rooms with filters
// Query params: type, food_option, sharing_type, has_balcony, available
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  const sp           = req.nextUrl.searchParams
  const type         = sp.get('type')
  const foodOption   = sp.get('food_option')
  const sharingType  = sp.get('sharing_type') ? parseInt(sp.get('sharing_type')!) : null
  const hasBalcony   = sp.get('has_balcony') === 'true'
  const availableOnly = sp.get('available') === 'true'

  let query = supabase
    .from('lodge_rooms')
    .select('*')
    .eq('organization_id', user.organization_id!)
    .eq('is_active', true)
    .order('room_number')

  if (type)        query = query.eq('type', type)
  if (foodOption)  query = query.eq('food_option', foodOption)
  if (sharingType) query = query.eq('sharing_type', sharingType)
  if (hasBalcony)  query = query.eq('has_balcony', true)

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })

  let rooms = data ?? []
  if (availableOnly) rooms = rooms.filter(r => r.occupied_beds < r.total_beds)

  return NextResponse.json({
    data: rooms,
    error: null,
    meta: {
      total:          rooms.length,
      available:      rooms.filter(r => r.occupied_beds < r.total_beds).length,
      total_beds:     rooms.reduce((s, r) => s + r.total_beds, 0),
      available_beds: rooms.reduce((s, r) => s + (r.total_beds - r.occupied_beds), 0),
    },
  })
}

// POST /api/lodge/rooms (manager only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<LodgeRoom>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  const body = await req.json() as Omit<LodgeRoom, 'id' | 'organization_id' | 'occupied_beds' | 'created_at' | 'updated_at'>

  const { data, error } = await supabase
    .from('lodge_rooms')
    .insert({ ...body, organization_id: user.organization_id!, occupied_beds: 0 })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}

// PATCH /api/lodge/rooms?id=<uuid>
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<LodgeRoom>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const roomId = req.nextUrl.searchParams.get('id')
  if (!roomId) return NextResponse.json({ data: null, error: 'Room ID required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'manager') {
    return NextResponse.json({ data: null, error: 'Manager access required' }, { status: 403 })
  }

  const body = await req.json() as Partial<LodgeRoom>
  const { id: _, organization_id: __, created_at: ___, ...updateable } = body

  const { data, error } = await supabase
    .from('lodge_rooms')
    .update(updateable)
    .eq('id', roomId)
    .eq('organization_id', user.organization_id!)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null })
}
