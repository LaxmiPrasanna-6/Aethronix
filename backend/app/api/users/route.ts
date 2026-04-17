import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient, createSupabaseAdminClient } from '@/lib/supabase/server'
import type { ApiResponse, User, UserRole, OrgType } from '@/lib/types/database.types'

// GET /api/users — current user profile
export async function GET(): Promise<NextResponse<ApiResponse<User>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('users')
    .select(`
      *,
      organization:organizations(id, name, type),
      department:departments(id, name, code),
      club:clubs(id, name)
    `)
    .eq('clerk_id', clerkId)
    .single()

  if (error || !data) return NextResponse.json({ data: null, error: 'User not found' }, { status: 404 })
  return NextResponse.json({ data, error: null })
}

// POST /api/users — register new user with org creation/join
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<User>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const body = await req.json() as {
    username:          string
    email:             string
    phone?:            string
    org_type:          OrgType
    org_name:          string
    role:              UserRole
    department_id?:    string
    club_id?:          string
    join_existing_org?: boolean
    org_id?:           string   // if joining existing org
  }

  const { username, email, phone, org_type, org_name, role, department_id, club_id } = body
  const adminClient = createSupabaseAdminClient()

  // ── Validate one-admin-per-org constraint ────────────────
  if (body.join_existing_org && body.org_id) {
    const { data: canJoin } = await adminClient.rpc('check_org_admin_constraint', {
      p_org_id:   body.org_id,
      p_org_type: org_type,
      p_role:     role,
    })
    if (!canJoin) {
      return NextResponse.json({
        data:  null,
        error: `This organization already has a ${role}. Only one ${role} per ${org_type} is allowed.`,
      }, { status: 409 })
    }
  }

  let orgId = body.org_id

  // ── Create new organization if needed ───────────────────
  if (!body.join_existing_org) {
    const { data: org, error: orgErr } = await adminClient
      .from('organizations')
      .insert({ name: org_name, type: org_type })
      .select()
      .single()

    if (orgErr || !org) {
      return NextResponse.json({ data: null, error: orgErr?.message ?? 'Failed to create organization' }, { status: 500 })
    }
    orgId = org.id
  }

  // ── Create user ──────────────────────────────────────────
  const isAdminRole = role === 'admin' || role === 'warden' || role === 'manager'
  const { data: newUser, error: userErr } = await adminClient
    .from('users')
    .insert({
      clerk_id:        clerkId,
      username,
      email,
      phone:           phone ?? null,
      organization_id: orgId!,
      role,
      department_id:   department_id ?? null,
      club_id:         club_id ?? null,
      is_authorized:   isAdminRole,  // Admins auto-authorized; others need approval
    })
    .select()
    .single()

  if (userErr || !newUser) {
    return NextResponse.json({ data: null, error: userErr?.message ?? 'Failed to create user' }, { status: 500 })
  }

  // ── If admin/warden/manager, set as org's admin_id ───────
  if (isAdminRole) {
    await adminClient.from('organizations')
      .update({ admin_id: newUser.id })
      .eq('id', orgId!)
  }

  // ── Update Clerk public metadata ─────────────────────────
  // (In production, call Clerk backend API to update metadata)
  // This is handled via the webhook on next sync

  return NextResponse.json({ data: newUser, error: null }, { status: 201 })
}

// PATCH /api/users — update current user profile
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<User>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const body = await req.json() as Partial<{ username: string; phone: string }>
  const supabase = await createSupabaseServerClient()

  const { data, error } = await supabase
    .from('users')
    .update({ username: body.username, phone: body.phone })
    .eq('clerk_id', clerkId)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null })
}
