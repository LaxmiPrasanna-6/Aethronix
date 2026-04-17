import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'

// GET /api/analytics — dashboard analytics (admin only)
// Query params: days (default 30), type (bookings|rooms|users|hostel|lodge)
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || !['admin', 'warden', 'manager'].includes(user.role)) {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const sp   = req.nextUrl.searchParams
  const days = parseInt(sp.get('days') ?? '30')
  const type = sp.get('type') ?? 'all'
  const orgId = user.organization_id!
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  const result: Record<string, unknown> = {}

  // ── Booking analytics ─────────────────────────────────────
  if (type === 'all' || type === 'bookings') {
    const { data: bookingStats } = await supabase.rpc('get_booking_analytics', {
      p_org_id: orgId,
      p_days:   days,
    })

    // Top rooms by booking count
    const { data: topRooms } = await supabase
      .from('bookings')
      .select('room_id, rooms(room_id, name, type)')
      .eq('organization_id', orgId)
      .gte('created_at', since)
      .in('status', ['approved', 'completed', 'checked_in'])

    const roomCounts: Record<string, number> = {}
    for (const b of topRooms ?? []) {
      roomCounts[b.room_id] = (roomCounts[b.room_id] ?? 0) + 1
    }

    // Booking trends by day
    const { data: trendData } = await supabase
      .from('bookings')
      .select('date, status, priority')
      .eq('organization_id', orgId)
      .gte('created_at', since)
      .order('date')

    const trends: Record<string, { total: number; approved: number; rejected: number }> = {}
    for (const b of trendData ?? []) {
      if (!trends[b.date]) trends[b.date] = { total: 0, approved: 0, rejected: 0 }
      trends[b.date].total++
      if (b.status === 'approved') trends[b.date].approved++
      if (b.status === 'rejected') trends[b.date].rejected++
    }

    // No-show rate
    const { count: totalApproved } = await supabase
      .from('bookings').select('*', { count: 'exact', head: true })
      .eq('organization_id', orgId).gte('created_at', since).eq('status', 'approved')
    const { count: noShowCount } = await supabase
      .from('bookings').select('*', { count: 'exact', head: true })
      .eq('organization_id', orgId).gte('created_at', since).eq('status', 'auto_cancelled')

    result.bookings = {
      stats:      bookingStats,
      top_rooms:  Object.entries(roomCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
        .map(([room_id, count]) => ({ room_id, count })),
      trends,
      no_show_rate: totalApproved ? Math.round((noShowCount ?? 0) / totalApproved * 100) : 0,
    }
  }

  // ── Room utilization ──────────────────────────────────────
  if (type === 'all' || type === 'rooms') {
    const { data: rooms } = await supabase
      .from('rooms')
      .select('id, room_id, name, type, capacity')
      .eq('organization_id', orgId)
      .eq('is_active', true)

    const utilizationData: Array<{
      room_id: string; name: string; type: string; capacity: number; utilization: number
    }> = []

    for (const room of rooms ?? []) {
      const { count: bookingCount } = await supabase
        .from('bookings').select('*', { count: 'exact', head: true })
        .eq('room_id', room.id).gte('created_at', since)
        .in('status', ['approved', 'checked_in', 'completed'])

      const maxPossibleBookings = days * 8  // ~8 slots per day
      const utilization = Math.round(((bookingCount ?? 0) / maxPossibleBookings) * 100)
      utilizationData.push({
        room_id:     room.room_id,
        name:        room.name ?? room.room_id,
        type:        room.type,
        capacity:    room.capacity,
        utilization: Math.min(100, utilization),
      })
    }

    result.rooms = utilizationData.sort((a, b) => b.utilization - a.utilization)
  }

  // ── User reputation leaderboard ───────────────────────────
  if (type === 'all' || type === 'users') {
    const { data: users } = await supabase
      .from('users')
      .select('id, username, role, reputation_score, no_show_count')
      .eq('organization_id', orgId)
      .order('reputation_score', { ascending: false })
      .limit(20)

    result.users = {
      leaderboard:   users,
      repeat_offenders: (users ?? []).filter(u => u.no_show_count >= 3),
    }
  }

  // ── Hostel occupancy ──────────────────────────────────────
  if ((type === 'all' || type === 'hostel') && user.role === 'warden') {
    const { data: hostelStats } = await supabase
      .from('hostel_rooms')
      .select('type, sharing_type, total_beds, occupied_beds')
      .eq('organization_id', orgId)
      .eq('is_active', true)

    const totalBeds    = (hostelStats ?? []).reduce((s, r) => s + r.total_beds, 0)
    const occupiedBeds = (hostelStats ?? []).reduce((s, r) => s + r.occupied_beds, 0)

    result.hostel = {
      total_beds:    totalBeds,
      occupied_beds: occupiedBeds,
      available_beds: totalBeds - occupiedBeds,
      occupancy_rate: totalBeds ? Math.round(occupiedBeds / totalBeds * 100) : 0,
      by_type: {
        ac:     (hostelStats ?? []).filter(r => r.type === 'ac'),
        non_ac: (hostelStats ?? []).filter(r => r.type === 'non_ac'),
      },
    }
  }

  // ── Lodge occupancy ───────────────────────────────────────
  if ((type === 'all' || type === 'lodge') && user.role === 'manager') {
    const { data: lodgeStats } = await supabase
      .from('lodge_rooms')
      .select('type, food_option, total_beds, occupied_beds, price_per_bed')
      .eq('organization_id', orgId)
      .eq('is_active', true)

    const totalBeds    = (lodgeStats ?? []).reduce((s, r) => s + r.total_beds, 0)
    const occupiedBeds = (lodgeStats ?? []).reduce((s, r) => s + r.occupied_beds, 0)

    result.lodge = {
      total_beds:     totalBeds,
      occupied_beds:  occupiedBeds,
      available_beds: totalBeds - occupiedBeds,
      occupancy_rate: totalBeds ? Math.round(occupiedBeds / totalBeds * 100) : 0,
    }
  }

  // ── Demand predictions ────────────────────────────────────
  if (type === 'all' || type === 'demand') {
    const { data: highDemand } = await supabase
      .from('demand_predictions')
      .select('*, room:rooms(room_id, name, type)')
      .eq('organization_id', orgId)
      .in('predicted_demand_level', ['high', 'critical'])
      .gte('date', new Date().toISOString().split('T')[0])
      .order('date')
      .limit(10)

    result.demand = highDemand
  }

  // ── Fairness overview ─────────────────────────────────────
  if (type === 'all' || type === 'fairness') {
    const { data: fairnessData } = await supabase
      .from('fairness_scores')
      .select('score, was_fair, displacement_occurred, priority_justified')
      .gte('created_at', since)

    const scores = (fairnessData ?? []).map(f => f.score ?? 0)
    const avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
    const unfairCount = (fairnessData ?? []).filter(f => !f.was_fair).length

    result.fairness = {
      average_score:     Math.round(avgScore * 100) / 100,
      unfair_decisions:  unfairCount,
      total_decisions:   fairnessData?.length ?? 0,
      displacement_rate: fairnessData?.length
        ? Math.round(
            ((fairnessData ?? []).filter(f => f.displacement_occurred).length / fairnessData.length) * 100
          )
        : 0,
    }
  }

  return NextResponse.json({ data: result, error: null })
}
