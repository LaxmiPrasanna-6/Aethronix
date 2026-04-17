import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient, createSupabaseAdminClient } from '@/lib/supabase/server'
import type { ApiResponse, Organization } from '@/lib/types/database.types'

// GET /api/organizations — get current user's organization
export async function GET(): Promise<NextResponse<ApiResponse<Organization>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()

  const { data: user } = await supabase
    .from('users').select('organization_id').eq('clerk_id', clerkId).single()

  if (!user?.organization_id) {
    return NextResponse.json({ data: null, error: 'No organization linked' }, { status: 404 })
  }

  const { data: org, error } = await supabase
    .from('organizations')
    .select(`
      *,
      admin:users!admin_id(id, username, email),
      departments(id, name, code),
      clubs(id, name, department_id)
    `)
    .eq('id', user.organization_id)
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data: org, error: null })
}

// PATCH /api/organizations — update org details (admin only)
export async function PATCH(req: NextRequest): Promise<NextResponse<ApiResponse<Organization>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || !['admin', 'warden', 'manager'].includes(user.role)) {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as Partial<Organization>

  // Remove fields that shouldn't be updated this way
  const { id: _, admin_id: __, created_at: ___, type: ____, ...updateable } = body

  const { data, error } = await supabase
    .from('organizations')
    .update(updateable)
    .eq('id', user.organization_id!)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null })
}

// ── Authorize a user (admin only) ────────────────────────────
// POST /api/organizations/authorize — { user_id, department_id?, club_id? }
