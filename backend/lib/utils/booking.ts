import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database, Booking, User, Priority, RoomType, BookingStatus } from '@/lib/types/database.types'
import { resolveConflict, addToWaitlist } from './conflict-resolution'
import { saveFairnessScore } from './fairness'
import {
  notifyBookingApproved,
  notifyBookingRejected,
  notifyCheckinReminder,
} from './notifications'

// ============================================================
// BOOKING PIPELINE
// Orchestrates the entire booking lifecycle
// ============================================================

export interface CreateBookingInput {
  org_id:        string
  user_id:       string
  room_type:     RoomType
  required_capacity: number
  date:          string
  start_time:    string
  end_time:      string
  purpose:       string
  priority:      Priority
  justification: string
  facilities?:   string[]
  block_id?:     string
  room_id?:      string           // if user specifically chose a room
  natural_language_input?: string
  nlp_parsed_data?:         Record<string, unknown>
}

export interface BookingResult {
  success:      boolean
  booking_id?:  string
  waitlist_id?: string
  room_id?:     string
  status:       BookingStatus | 'waitlisted'
  message:      string
  conflict?:    { booking_id: string; user_name?: string }
}

export async function processBooking(
  supabase: SupabaseClient,
  input: CreateBookingInput,
  currentUser: User
): Promise<BookingResult> {

  // ── Step 1: Find best-fit room ──────────────────────────
  let targetRoomId: string | undefined = input.room_id

  if (!targetRoomId) {
    const { data: bestFit } = await supabase.rpc('get_best_fit_room', {
      p_org_id:       input.org_id,
      p_room_type:    input.room_type,
      p_required_cap: input.required_capacity,
      p_date:         input.date,
      p_start_time:   input.start_time,
      p_end_time:     input.end_time,
      p_facilities:   input.facilities ?? [],
      p_block_id:     input.block_id,
    })

    if (!bestFit || bestFit.length === 0) {
      // No room available at all — add to waitlist after conflict check
      targetRoomId = (await findAnyMatchingRoom(supabase, input)) ?? undefined
      if (!targetRoomId) {
        return { success: false, status: 'rejected', message: 'No rooms available matching your requirements.' }
      }
    } else {
      targetRoomId = bestFit[0].room_id
    }
  }

  // ── Step 2: Determine initial status based on role ──────
  // Staff → auto-approved
  // Student (club head) → pending (admin approval required)
  const initialStatus: BookingStatus =
    currentUser.role === 'staff' ? 'approved' : 'pending'

  // ── Step 3: Check for conflicts ─────────────────────────
  const conflictResult = await resolveConflict(
    supabase,
    {
      org_id:     input.org_id,
      user_id:    input.user_id,
      room_id:    targetRoomId!,
      date:       input.date,
      start_time: input.start_time,
      end_time:   input.end_time,
      priority:   input.priority,
      capacity:   input.required_capacity,
      facilities: input.facilities,
      room_type:  input.room_type,
    },
    currentUser
  )

  // Conflict: send to waitlist
  if (conflictResult.action === 'waitlisted') {
    const waitlistEntry = await addToWaitlist(supabase, {
      org_id:       input.org_id,
      user_id:      input.user_id,
      room_id:      targetRoomId!,
      date:         input.date,
      start_time:   input.start_time,
      end_time:     input.end_time,
      purpose:      input.purpose,
      priority:     input.priority,
      justification: input.justification,
    })
    return {
      success:      true,
      waitlist_id:  waitlistEntry?.id,
      status:       'waitlisted',
      message:      conflictResult.message,
    }
  }

  // Conflict: reassigned to alternative room
  if (conflictResult.action === 'reassigned' && conflictResult.alternative_room_id) {
    targetRoomId = conflictResult.alternative_room_id
  }

  // Conflict: rejected
  if (conflictResult.action === 'rejected') {
    return { success: false, status: 'rejected', message: conflictResult.message }
  }

  // ── Step 4: Create the booking ──────────────────────────
  const { data: newBooking, error } = await supabase
    .from('bookings')
    .insert({
      organization_id:       input.org_id,
      user_id:               input.user_id,
      room_id:               targetRoomId,
      date:                  input.date,
      start_time:            input.start_time,
      end_time:              input.end_time,
      purpose:               input.purpose,
      priority:              input.priority,
      justification:         input.justification,
      required_capacity:     input.required_capacity,
      required_facilities:   input.facilities ?? [],
      status:                initialStatus,
      natural_language_input: input.natural_language_input,
      nlp_parsed_data:       input.nlp_parsed_data,
      // Set checkin_deadline for auto-approved bookings
      checkin_deadline:      initialStatus === 'approved'
        ? new Date(new Date(`${input.date}T${input.start_time}`).getTime() + 10 * 60 * 1000).toISOString()
        : null,
    })
    .select()
    .single()

  if (error || !newBooking) {
    return { success: false, status: 'rejected', message: error?.message ?? 'Failed to create booking' }
  }

  // ── Step 5: Handle conflict override (displace existing) ─
  if (conflictResult.action === 'approved' && conflictResult.conflict_booking_id) {
    await handleConflictOverride(
      supabase,
      newBooking as Booking,
      conflictResult.conflict_booking_id,
      conflictResult.alternative_room_id,
      input,
      currentUser
    )
  }

  // ── Step 6: Save fairness score ─────────────────────────
  await saveFairnessScore(supabase, {
    bookingId:           newBooking.id,
    newUserRole:         currentUser.role,
    newPriority:         input.priority,
    displacedBookingId:  conflictResult.conflict_booking_id,
    wasReassigned:       !!conflictResult.alternative_room_id,
  })

  // ── Step 7: Send notifications ──────────────────────────
  if (initialStatus === 'approved') {
    const { data: room } = await supabase
      .from('rooms').select('name, room_id').eq('id', targetRoomId).single()
    await notifyBookingApproved(
      supabase, input.user_id, newBooking.id,
      room?.name ?? room?.room_id ?? 'Room',
      input.date, input.start_time
    )
    // Schedule check-in reminder (via edge function / cron in production)
    await notifyCheckinReminder(
      supabase, input.user_id, newBooking.id,
      room?.name ?? 'Room',
      new Date(new Date(`${input.date}T${input.start_time}`).getTime() + 10 * 60 * 1000).toISOString()
    )
  }

  return {
    success:    true,
    booking_id: newBooking.id,
    room_id:    targetRoomId,
    status:     initialStatus,
    message:    initialStatus === 'approved'
      ? 'Booking confirmed! Check-in required within 10 minutes of start time.'
      : 'Booking request submitted. Awaiting admin approval.',
  }
}

async function handleConflictOverride(
  supabase: SupabaseClient,
  newBooking: Booking,
  displacedBookingId: string,
  alternativeRoomId: string | undefined,
  input: CreateBookingInput,
  currentUser: User
): Promise<void> {
  const { data: displacedBooking } = await supabase
    .from('bookings').select('*, users(*)').eq('id', displacedBookingId).single()

  if (!displacedBooking) return

  if (alternativeRoomId) {
    // Reassign displaced booking
    await supabase.from('bookings').update({
      status:             'reassigned',
      room_id:            alternativeRoomId,
      reassigned_room_id: alternativeRoomId,
      override_booking_id: newBooking.id,
    }).eq('id', displacedBookingId)
  } else {
    // Cancel displaced booking
    await supabase.from('bookings').update({
      status:             'rejected',
      rejection_reason:   'Overridden by higher-priority booking. No alternative room available.',
      override_booking_id: newBooking.id,
    }).eq('id', displacedBookingId)

    // Reduce reputation for displaced user (they get displaced notification already)
    await supabase.from('reputation_events').insert({
      user_id:      displacedBooking.user_id,
      event_type:   'override_victim',
      points_change: 0,  // No penalty for being overridden
      booking_id:   displacedBookingId,
      description:  'Booking was overridden by higher-priority request',
    })
  }

  // Update fairness score with displacement info
  const { data: displacedUser } = await supabase
    .from('users').select('role').eq('id', displacedBooking.user_id).single()

  await saveFairnessScore(supabase, {
    bookingId:            newBooking.id,
    newUserRole:          currentUser.role,
    newPriority:          input.priority,
    displacedBookingId:   displacedBookingId,
    displacedUserRole:    displacedUser?.role,
    displacedPriority:    displacedBooking.priority as Priority,
    wasReassigned:        !!alternativeRoomId,
  })
}

async function findAnyMatchingRoom(
  supabase: SupabaseClient,
  input: CreateBookingInput
): Promise<string | null> {
  const { data } = await supabase
    .from('rooms')
    .select('id')
    .eq('organization_id', input.org_id)
    .eq('type', input.room_type)
    .gte('capacity', input.required_capacity)
    .eq('is_active', true)
    .limit(1)
    .single()
  return data?.id ?? null
}
