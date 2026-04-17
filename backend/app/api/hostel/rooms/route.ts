import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, HostelRoom } from '@/lib/types/database.types'

// GET /api/hostel/rooms — list hostel rooms with availability
// Query params: type (ac/non_ac), available (true/false), sharing_type (2/3)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || !['warden'].includes(user.role)) {
    return NextResponse.json({ data: null, error: 'Warden access required' }, { status: 403 })
  }

  const sp           = req.nextUrl.searchParams
  const type         = sp.get('type')
  const availableOnly = sp.get('available') === 'true'
  const sharingType  = sp.get('sharing_type') ? parseInt(sp.get('sharing_type')!) : null
  const nearNurse    = sp.get('near_nurse') === 'true'
  const refLat       = parseFloat(sp.get('lat') ?? '0')
  const refLon       = parseFloat(sp.get('lon') ?? '0')

  let query = supabase
    .from('hostel_rooms')
    .select('*, beds(*)')
    .eq('organization_id', user.organization_id!)
    .eq('is_active', true)
    .order('room_number')

  if (type)          query = query.eq('type', type)
  if (sharingType)   query = query.eq('sharing_type', sharingType)
  if (nearNurse)     query = query.eq('near_nurse_station', true)
  if (availableOnly) query = query.gt('total_beds', supabase.rpc as any)  // handled below

  const { data, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })

  // Post-filter for available rooms
  let rooms = data ?? []
  if (availableOnly) {
    rooms = rooms.filter(r => r.occupied_beds < r.total_beds)
  }

  // Sort by proximity if coordinates provided
  if (refLat !== 0 && refLon !== 0) {
    rooms.sort((a, b) => {
      const dA = a.latitude && a.longitude ? dist(refLat, refLon, a.latitude, a.longitude) : Infinity
      const dB = b.latitude && b.longitude ? dist(refLat, refLon, b.latitude, b.longitude) : Infinity
      return dA - dB
    })
  }

  return NextResponse.json({
    data: rooms,
    error: null,
    meta: {
      total: rooms.length,
      total_beds: rooms.reduce((s, r) => s + r.total_beds, 0),
      occupied_beds: rooms.reduce((s, r) => s + r.occupied_beds, 0),
      available_beds: rooms.reduce((s, r) => s + (r.total_beds - r.occupied_beds), 0),
    },
  })
}

// POST /api/hostel/rooms — create hostel room (warden only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<HostelRoom>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'warden') {
    return NextResponse.json({ data: null, error: 'Warden access required' }, { status: 403 })
  }

  const body = await req.json() as Omit<HostelRoom, 'id' | 'organization_id' | 'occupied_beds' | 'created_at' | 'updated_at'>

  const { data: room, error: roomErr } = await supabase
    .from('hostel_rooms')
    .insert({ ...body, organization_id: user.organization_id!, occupied_beds: 0 })
    .select()
    .single()

  if (roomErr || !room) {
    return NextResponse.json({ data: null, error: roomErr?.message ?? 'Failed' }, { status: 400 })
  }

  // Auto-create bed records
  const beds = Array.from({ length: room.total_beds }, (_, i) => ({
    hostel_room_id:     room.id,
    bed_number:         `B${i + 1}`,
    is_occupied:        false,
    near_nurse_station: room.near_nurse_station,
    near_window:        i === 0 || i === room.total_beds - 1,
  }))
  await supabase.from('beds').insert(beds)

  return NextResponse.json({ data: room, error: null }, { status: 201 })
}

function dist(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
}
