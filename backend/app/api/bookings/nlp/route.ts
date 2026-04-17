import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { parseNaturalLanguageBooking } from '@/lib/utils/nlp-booking'
import { processBooking } from '@/lib/utils/booking'
import type { Priority } from '@/lib/types/database.types'

// POST /api/bookings/nlp
// Body: { text: "I need a lab for 3 people tomorrow afternoon with a projector", priority?, justification? }
// Parses the text, finds best-fit room, and creates a booking in one step.

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: currentUser } = await supabase
    .from('users').select('*').eq('clerk_id', clerkId).single()
  if (!currentUser) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })
  if (!currentUser.is_authorized) {
    return NextResponse.json({ data: null, error: 'Not authorized to book' }, { status: 403 })
  }

  const body = await req.json() as {
    text:          string
    priority?:     Priority
    justification?: string
    auto_book?:    boolean   // if true, book immediately; else just return parsed data
  }

  if (!body.text?.trim()) {
    return NextResponse.json({ data: null, error: 'text is required' }, { status: 400 })
  }

  // Parse the natural language input
  const parsed = parseNaturalLanguageBooking(body.text)

  // Return parsed data for preview if auto_book is false
  if (!body.auto_book) {
    return NextResponse.json({
      data: {
        parsed,
        message: parsed.confidence < 0.4
          ? 'Low confidence parse. Please verify or use manual booking.'
          : 'Booking parameters extracted successfully.',
      },
      error: null,
    })
  }

  // Validate enough info to create a booking
  if (!parsed.room_type || !parsed.date || !parsed.start_time || !parsed.end_time) {
    return NextResponse.json({
      data: { parsed },
      error: 'Could not determine all required booking parameters from your request. Please provide: ' + [
        !parsed.room_type     && 'room type (lab/classroom/seminar hall)',
        !parsed.date          && 'date',
        !parsed.start_time    && 'time',
      ].filter(Boolean).join(', '),
    }, { status: 422 })
  }

  const result = await processBooking(supabase, {
    org_id:            currentUser.organization_id!,
    user_id:           currentUser.id,
    room_type:         parsed.room_type,
    required_capacity: parsed.required_capacity ?? 1,
    date:              parsed.date,
    start_time:        parsed.start_time,
    end_time:          parsed.end_time,
    purpose:           parsed.purpose ?? body.text.slice(0, 100),
    priority:          body.priority ?? 'medium',
    justification:     body.justification ?? body.text,
    facilities:        parsed.facilities,
    natural_language_input: body.text,
    nlp_parsed_data:   parsed as unknown as Record<string, unknown>,
  }, currentUser)

  return NextResponse.json({
    data: { parsed, booking: result },
    error: result.success ? null : result.message,
  }, { status: result.success ? 201 : 409 })
}
