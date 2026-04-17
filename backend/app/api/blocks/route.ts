import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Block } from '@/lib/types/database.types'

// GET /api/blocks — list all blocks for current org
export async function GET(): Promise<NextResponse<ApiResponse<Block[]>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('organization_id').eq('clerk_id', clerkId).single()

  if (!user?.organization_id) return NextResponse.json({ data: null, error: 'No org' }, { status: 400 })

  const { data, error } = await supabase
    .from('blocks')
    .select('*, rooms(id, room_id, name, type, capacity, is_active)')
    .eq('organization_id', user.organization_id)
    .order('block_number')

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null })
}

// POST /api/blocks — create block (admin only)
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<Block>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as Omit<Block, 'id' | 'created_at' | 'organization_id'>
  const { data, error } = await supabase
    .from('blocks')
    .insert({ ...body, organization_id: user.organization_id! })
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data, error: null }, { status: 201 })
}

// DELETE /api/blocks?id=<uuid> (admin only)
export async function DELETE(req: NextRequest): Promise<NextResponse<ApiResponse<null>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const blockId = req.nextUrl.searchParams.get('id')
  if (!blockId) return NextResponse.json({ data: null, error: 'Block ID required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const { error } = await supabase.from('blocks').delete().eq('id', blockId)
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data: null, error: null, message: 'Block deleted' })
}
