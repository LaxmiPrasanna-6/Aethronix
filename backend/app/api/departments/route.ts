import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Department } from '@/lib/types/database.types'

// GET /api/departments
export async function GET(): Promise<NextResponse<ApiResponse<Department[]>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('organization_id').eq('clerk_id', clerkId).single()

  const { data, error } = await supabase
    .from('departments')
    .select('*, authorized_user:users!authorized_user_id(id, username, email), clubs(*)')
    .eq('organization_id', user?.organization_id!)
    .order('name')

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// POST /api/departments (admin only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<Department>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: admin } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as { name: string; code?: string }
  const { data, error } = await supabase
    .from('departments')
    .insert({ ...body, organization_id: admin.organization_id! })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}

// POST /api/departments/authorize — authorize a user for a department (admin)
// Body: { user_id: string, department_id: string }
// Also: POST /api/departments/clubs — create a club
