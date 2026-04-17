import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { parseStudentUpload } from '@/lib/utils/exam-seating'
import type { ApiResponse, ExamStudent } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// GET /api/exam/[id]/students
export async function GET(_: NextRequest, { params }: Params): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data: user } = await supabase
    .from('users').select('role').eq('clerk_id', clerkId).single()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const { data, error } = await supabase
    .from('exam_students')
    .select('*, room:rooms(room_id, name, block:blocks(block_number))')
    .eq('exam_id', id)
    .order('department')
    .order('roll_number')

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 500 })
  return NextResponse.json({ data, error: null, total: data?.length })
}

// POST /api/exam/[id]/students — bulk upload students (JSON or parsed CSV)
// Body: { students: Array<{roll_number, name, department, year}> }
// or Body: { csv_data: string } — raw CSV string
export async function POST(req: NextRequest, { params }: Params): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id: examId } = await params
  const supabase = await createSupabaseServerClient()

  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  // Verify exam exists and belongs to org
  const { data: exam } = await supabase
    .from('exams').select('id, status').eq('id', examId).eq('organization_id', user.organization_id!).single()
  if (!exam) return NextResponse.json({ data: null, error: 'Exam not found' }, { status: 404 })

  const body = await req.json() as {
    students?: Array<{ roll_number: string; name: string; department: string; year: number }>
    raw_data?: Array<Record<string, string>>  // For CSV parsed data
    replace?:  boolean  // If true, delete existing students first
  }

  let studentsToInsert = body.students ?? []

  // Parse raw CSV-like data if provided
  if (body.raw_data?.length) {
    const parsed = parseStudentUpload(body.raw_data, examId)
    studentsToInsert = parsed.map(s => ({
      roll_number: s.roll_number,
      name:        s.name,
      department:  s.department,
      year:        s.year,
    }))
  }

  if (studentsToInsert.length === 0) {
    return NextResponse.json({ data: null, error: 'No valid students provided' }, { status: 400 })
  }

  // Optionally replace existing
  if (body.replace) {
    await supabase.from('exam_students').delete().eq('exam_id', examId)
  }

  const { data, error } = await supabase
    .from('exam_students')
    .upsert(
      studentsToInsert.map(s => ({
        exam_id:     examId,
        roll_number: s.roll_number,
        name:        s.name,
        department:  s.department.toUpperCase(),
        year:        s.year,
      })),
      { onConflict: 'exam_id,roll_number' }
    )
    .select()

  if (error) return NextResponse.json({ data: null, error: error.message }, { status: 400 })

  // Update exam student count
  await supabase.from('exams')
    .update({ total_students: (data ?? []).length })
    .eq('id', examId)

  return NextResponse.json({
    data,
    error:   null,
    message: `${(data ?? []).length} students uploaded successfully`,
  }, { status: 201 })
}

// DELETE /api/exam/[id]/students — clear all students
export async function DELETE(_: NextRequest, { params }: Params): Promise<NextResponse<ApiResponse<null>>> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id: examId } = await params
  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role').eq('clerk_id', clerkId).single()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  await supabase.from('exam_students').delete().eq('exam_id', examId)
  await supabase.from('exams').update({ total_students: 0, status: 'draft' }).eq('id', examId)
  return NextResponse.json({ data: null, error: null, message: 'All students cleared' })
}
