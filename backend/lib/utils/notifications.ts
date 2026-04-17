import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from '@/lib/types/database.types'

type NotificationType =
  | 'booking_approved'
  | 'booking_rejected'
  | 'booking_cancelled'
  | 'booking_reassigned'
  | 'waitlist_promoted'
  | 'checkin_reminder'
  | 'booking_overridden'
  | 'feedback_request'
  | 'demand_warning'
  | 'checkin_auto_cancelled'
  | 'reputation_reduced'

interface NotifyPayload {
  userId:  string
  type:    NotificationType
  title:   string
  message: string
  data?:   Record<string, unknown>
}

export async function sendNotification(
  supabase: SupabaseClient,
  payload: NotifyPayload
): Promise<void> {
  await supabase.from('notifications').insert({
    user_id: payload.userId,
    type:    payload.type,
    title:   payload.title,
    message: payload.message,
    data:    payload.data ?? null,
  })
}

export async function sendBulkNotifications(
  supabase: SupabaseClient,
  payloads: NotifyPayload[]
): Promise<void> {
  if (payloads.length === 0) return
  await supabase.from('notifications').insert(
    payloads.map(p => ({
      user_id: p.userId,
      type:    p.type,
      title:   p.title,
      message: p.message,
      data:    p.data ?? null,
    }))
  )
}

// ---- Booking-specific helpers ----

export const notifyBookingApproved = (
  supabase: SupabaseClient,
  userId: string,
  bookingId: string,
  roomName: string,
  date: string,
  time: string
) => sendNotification(supabase, {
  userId,
  type:    'booking_approved',
  title:   'Booking Approved ✓',
  message: `Your booking for ${roomName} on ${date} at ${time} has been approved.`,
  data:    { booking_id: bookingId },
})

export const notifyBookingRejected = (
  supabase: SupabaseClient,
  userId: string,
  bookingId: string,
  reason?: string
) => sendNotification(supabase, {
  userId,
  type:    'booking_rejected',
  title:   'Booking Rejected',
  message: reason
    ? `Your booking was rejected: ${reason}`
    : 'Your booking request has been rejected.',
  data: { booking_id: bookingId },
})

export const notifyCheckinReminder = (
  supabase: SupabaseClient,
  userId: string,
  bookingId: string,
  roomName: string,
  deadline: string
) => sendNotification(supabase, {
  userId,
  type:    'checkin_reminder',
  title:   'Check-in Required',
  message: `Please check in to ${roomName} by ${deadline} or your booking will be auto-cancelled.`,
  data:    { booking_id: bookingId, deadline },
})

export const notifyDemandWarning = (
  supabase: SupabaseClient,
  userId: string,
  roomName: string,
  date: string,
  level: string
) => sendNotification(supabase, {
  userId,
  type:    'demand_warning',
  title:   `High Demand Warning`,
  message: `${roomName} on ${date} has ${level} demand. Book soon to secure your slot.`,
  data:    { room_name: roomName, date, demand_level: level },
})
