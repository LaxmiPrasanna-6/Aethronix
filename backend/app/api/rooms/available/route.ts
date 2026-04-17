import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { RoomType } from '@/lib/types/database.types'

// GET /api/rooms/available
// Query params: type, date, start_time, end_time, capacity, facilities (comma-separated), block_id
// Returns rooms available (no conflicting bookings) with demand predictions

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('organization_id').eq('clerk_id', clerkId).single()
  if (!user?.organization_id) return NextResponse.json({ data: null, error: 'No org' }, { status: 400 })

  const sp          = req.nextUrl.searchParams
  const type        = sp.get('type') as RoomType | null
  const date        = sp.get('date')
  const startTime   = sp.get('start_time')
  const endTime     = sp.get('end_time')
  const capacity    = parseInt(sp.get('capacity') ?? '1')
  const facilities  = sp.get('facilities')?.split(',').filter(Boolean) ?? []
  const blockId     = sp.get('block_id')
  const refLat      = parseFloat(sp.get('lat') ?? '0')
  const refLon      = parseFloat(sp.get('lon') ?? '0')

  if (!date || !startTime || !endTime) {
    return NextResponse.json({ data: null, error: 'date, start_time, end_time are required' }, { status: 400 })
  }

  // Get available rooms via best-fit function (returns all matching, not just best)
  let query = supabase
    .from('rooms')
    .select(`
      *,
      block:blocks(id, block_number, name),
      facilities:room_facilities(*),
      demand:demand_predictions(predicted_demand_level, warning_message, confidence)
    `)
    .eq('organization_id', user.organization_id)
    .eq('is_active', true)
    .gte('capacity', capacity)
    .order('capacity', { ascending: true })  // Best fit (less waste) first

  if (type)    query = query.eq('type', type)
  if (blockId) query = query.eq('block_id', blockId)

  const { data: allRooms, error } = await query
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })

  // Filter by facility requirements
  let filteredRooms = allRooms ?? []
  if (facilities.length > 0) {
    filteredRooms = filteredRooms.filter(room => {
      const roomFacilities = (room.facilities as Array<{ facility: string; is_working: boolean }>)
        .filter(f => f.is_working)
        .map(f => f.facility)
      return facilities.every(f => roomFacilities.includes(f))
    })
  }

  // Filter by availability (no conflicting approved bookings)
  const { data: conflictedRoomIds } = await supabase
    .from('bookings')
    .select('room_id')
    .eq('organization_id', user.organization_id)
    .eq('date', date)
    .in('status', ['approved', 'checked_in'])
    .lt('start_time', endTime)
    .gt('end_time', startTime)

  const conflictedSet = new Set((conflictedRoomIds ?? []).map(r => r.room_id))
  const availableRooms = filteredRooms.filter(r => !conflictedSet.has(r.id))

  // Sort by proximity if coordinates provided
  if (refLat !== 0 && refLon !== 0) {
    availableRooms.sort((a, b) => {
      const distA = a.latitude && a.longitude
        ? haversineM(refLat, refLon, a.latitude, a.longitude) : Infinity
      const distB = b.latitude && b.longitude
        ? haversineM(refLat, refLon, b.latitude, b.longitude) : Infinity
      return distA - distB
    })
  }

  return NextResponse.json({
    data: availableRooms,
    error: null,
    meta: {
      total: availableRooms.length,
      date, start_time: startTime, end_time: endTime,
    },
  })
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
