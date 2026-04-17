import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { ApiResponse, Room, Facility } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// GET /api/rooms/[id]
export async function GET(_: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Room>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data, error } = await supabase
    .from('rooms')
    .select(`
      *,
      block:blocks(*),
      department:departments(id, name),
      facilities:room_facilities(*)
    `)
    .eq('id', id)
    .single()

  if (error || !data) return NextResponse.json({ data: null, error: 'Room not found' }, { status: 404 })
  return NextResponse.json({ data, error: null })
}

// PATCH /api/rooms/[id]
export async function PATCH(req: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<Room>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const body = await req.json() as Partial<Room & {
    facilities?: Array<{ facility: Facility; quantity?: number; is_working?: boolean }>
  }>

  const { facilities, ...roomUpdate } = body

  const { data, error } = await supabase
    .from('rooms')
    .update(roomUpdate)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  // Update facilities if provided
  if (facilities) {
    await supabase.from('room_facilities').delete().eq('room_id', id)
    if (facilities.length > 0) {
      await supabase.from('room_facilities').insert(
        facilities.map(f => ({
          room_id: id, facility: f.facility,
          quantity: f.quantity ?? 1, is_working: f.is_working ?? true,
        }))
      )
    }
  }

  return NextResponse.json({ data, error: null })
}

// DELETE /api/rooms/[id]
export async function DELETE(_: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<null>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role').eq('clerk_id', clerkId).single()

  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  // Soft-delete
  const { error } = await supabase.from('rooms').update({ is_active: false }).eq('id', id)
  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })
  return NextResponse.json({ data: null, error: null, message: 'Room deactivated' })
}
