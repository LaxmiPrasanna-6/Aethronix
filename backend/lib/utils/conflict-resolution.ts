import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database, Booking, User, Priority } from '@/lib/types/database.types'

// ============================================================
// CONFLICT RESOLUTION ENGINE
// Handles priority-based booking conflict detection & resolution
// ============================================================

const PRIORITY_WEIGHT: Record<Priority, number> = {
  high:   3,
  medium: 2,
  low:    1,
}

export type ConflictAction =
  | 'no_conflict'
  | 'approved'
  | 'reassigned'
  | 'waitlisted'
  | 'rejected'
  | 'admin_required'

export interface ConflictResolutionResult {
  action:              ConflictAction
  booking_id?:         string
  conflict_booking_id?: string
  alternative_room_id?: string
  message:             string
}

export async function resolveConflict(
  supabase: SupabaseClient,
  newBooking: {
    org_id:        string
    user_id:       string
    room_id:       string
    date:          string
    start_time:    string
    end_time:      string
    priority:      Priority
    capacity?:     number
    facilities?:   string[]
    room_type?:    string
  },
  currentUser: User
): Promise<ConflictResolutionResult> {

  // 1. Find conflicting bookings
  const { data: conflicts } = await supabase.rpc('check_booking_conflict', {
    p_room_id:    newBooking.room_id,
    p_date:       newBooking.date,
    p_start_time: newBooking.start_time,
    p_end_time:   newBooking.end_time,
  })

  if (!conflicts || conflicts.length === 0) {
    return { action: 'no_conflict', message: 'Room is available' }
  }

  for (const conflict of conflicts) {
    const { data: conflictUser } = await supabase
      .from('users')
      .select('*')
      .eq('id', conflict.user_id)
      .single()

    if (!conflictUser) continue

    const newPriority = PRIORITY_WEIGHT[newBooking.priority]
    const existingPriority = PRIORITY_WEIGHT[conflict.priority as Priority]

    // RULE: Protected high-priority approved student booking
    // Cannot be overridden by staff with equal or lower priority
    if (
      conflictUser.role === 'student' &&
      conflict.priority === 'high' &&
      conflict.status === 'approved' &&
      currentUser.role === 'staff' &&
      newPriority <= existingPriority
    ) {
      // Try alternative room
      const altRoom = await findAlternativeRoom(supabase, newBooking)
      if (altRoom) {
        return {
          action:              'reassigned',
          alternative_room_id: altRoom,
          conflict_booking_id: conflict.booking_id,
          message:             'Protected student booking. You have been reassigned to an alternative room.',
        }
      }
      return {
        action:              'rejected',
        conflict_booking_id: conflict.booking_id,
        message:             'Protected high-priority student booking conflicts. No alternative room available.',
      }
    }

    // New booking has HIGHER priority → can override
    if (newPriority > existingPriority) {
      // Try to find alternative for the existing (lower-priority) booking
      const altRoom = await findAlternativeRoom(supabase, newBooking, newBooking.room_id)

      return {
        action:              'approved',
        conflict_booking_id: conflict.booking_id,
        alternative_room_id: altRoom || undefined,
        message:             altRoom
          ? 'Your booking overrides the lower-priority booking. The displaced user has been reassigned.'
          : 'Your booking overrides the lower-priority booking. The displaced booking has been cancelled.',
      }
    }

    // Equal priority → FCFS (new booking goes to waitlist)
    if (newPriority === existingPriority) {
      return {
        action:              'waitlisted',
        conflict_booking_id: conflict.booking_id,
        message:             'Equal priority conflict. First-come-first-served: you have been added to the waitlist.',
      }
    }

    // New booking has LOWER priority → waitlist
    return {
      action:              'waitlisted',
      conflict_booking_id: conflict.booking_id,
      message:             'A higher-priority booking exists for this slot. You have been added to the waitlist.',
    }
  }

  return { action: 'no_conflict', message: 'No unresolvable conflicts' }
}

async function findAlternativeRoom(
  supabase: SupabaseClient,
  booking: {
    org_id:      string
    date:        string
    start_time:  string
    end_time:    string
    capacity?:   number
    facilities?: string[]
    room_type?:  string
  },
  excludeRoomId?: string
): Promise<string | null> {
  const { data } = await supabase.rpc('get_best_fit_room', {
    p_org_id:           booking.org_id,
    p_room_type:        booking.room_type || 'classroom',
    p_required_cap:     booking.capacity || 1,
    p_date:             booking.date,
    p_start_time:       booking.start_time,
    p_end_time:         booking.end_time,
    p_facilities:       booking.facilities || [],
    p_exclude_room_id:  excludeRoomId,
  })

  return data && data.length > 0 ? data[0].room_id : null
}

export async function addToWaitlist(
  supabase: SupabaseClient,
  entry: {
    org_id:       string
    user_id:      string
    room_id:      string
    date:         string
    start_time:   string
    end_time:     string
    purpose:      string
    priority:     Priority
    justification: string
  }
): Promise<{ id: string; position: number } | null> {
  // Get current waitlist count for position
  const { count } = await supabase
    .from('waitlist')
    .select('*', { count: 'exact', head: true })
    .eq('room_id', entry.room_id)
    .eq('date', entry.date)
    .eq('start_time', entry.start_time)
    .eq('end_time', entry.end_time)
    .eq('status', 'waiting')

  const position = (count ?? 0) + 1

  const { data, error } = await supabase
    .from('waitlist')
    .insert({
      organization_id: entry.org_id,
      user_id:         entry.user_id,
      room_id:         entry.room_id,
      date:            entry.date,
      start_time:      entry.start_time,
      end_time:        entry.end_time,
      purpose:         entry.purpose,
      priority:        entry.priority,
      justification:   entry.justification,
      position,
    })
    .select('id, position')
    .single()

  if (error) return null
  return data
}
