import { NextRequest, NextResponse } from 'next/server'
import { Webhook } from 'svix'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import type { UserRole } from '@/lib/types/database.types'

// ============================================================
// CLERK WEBHOOK — syncs Clerk users to Supabase `users` table
// Configure in Clerk Dashboard → Webhooks:
//   URL: https://yourapp.com/api/auth/webhook
//   Events: user.created, user.updated, user.deleted
// ============================================================

export async function POST(req: NextRequest) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET
  if (!WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  // Verify Svix signature
  const svix_id        = req.headers.get('svix-id')
  const svix_timestamp = req.headers.get('svix-timestamp')
  const svix_signature = req.headers.get('svix-signature')

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return NextResponse.json({ error: 'Missing svix headers' }, { status: 400 })
  }

  const payload = await req.text()
  const wh = new Webhook(WEBHOOK_SECRET)

  let event: WebhookEvent
  try {
    event = wh.verify(payload, {
      'svix-id':        svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent
  } catch {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 })
  }

  const supabase = createSupabaseAdminClient()
  const { type, data } = event

  if (type === 'user.created') {
    const {
      id,
      username,
      email_addresses,
      phone_numbers,
      public_metadata,
    } = data as ClerkUser

    const email = email_addresses?.[0]?.email_address ?? ''
    const phone = phone_numbers?.[0]?.phone_number ?? null

    // Metadata set during registration (from frontend)
    const role          = (public_metadata?.role as UserRole) || 'staff'
    const organization_id = public_metadata?.organization_id as string | undefined
    const department_id   = public_metadata?.department_id  as string | undefined
    const club_id         = public_metadata?.club_id        as string | undefined
    const is_authorized   = (public_metadata?.is_authorized as boolean) ?? false

    await supabase.from('users').upsert({
      clerk_id:       id,
      username:       username ?? email.split('@')[0],
      email,
      phone,
      organization_id: organization_id ?? null,
      role,
      department_id:   department_id ?? null,
      club_id:         club_id ?? null,
      is_authorized,
    }, { onConflict: 'clerk_id' })
  }

  if (type === 'user.updated') {
    const { id, username, email_addresses, phone_numbers, public_metadata } = data as ClerkUser
    await supabase.from('users').update({
      username:        username ?? undefined,
      email:           email_addresses?.[0]?.email_address ?? undefined,
      phone:           phone_numbers?.[0]?.phone_number ?? null,
      organization_id: (public_metadata?.organization_id as string) ?? undefined,
      role:            (public_metadata?.role as UserRole) ?? undefined,
      is_authorized:   (public_metadata?.is_authorized as boolean) ?? undefined,
    }).eq('clerk_id', id)
  }

  if (type === 'user.deleted') {
    const { id } = data as { id: string }
    // Soft-delete: preserve bookings, just mark unauthorized
    await supabase.from('users').update({ is_authorized: false })
      .eq('clerk_id', id)
  }

  return NextResponse.json({ received: true })
}

// ─── Local types for Clerk webhook payloads ───────────────
interface ClerkUser {
  id:              string
  username?:       string
  email_addresses: Array<{ email_address: string }>
  phone_numbers?:  Array<{ phone_number: string }>
  public_metadata: Record<string, unknown>
}

interface WebhookEvent {
  type: string
  data: unknown
}
