import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'

// GET /api/exam/export?exam_id=<uuid>&format=json|csv
// Returns seating plan data for PDF/Excel generation on the frontend
// (Use react-pdf or xlsx on the client side for actual file generation)

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const sp     = req.nextUrl.searchParams
  const examId = sp.get('exam_id')
  const format = sp.get('format') ?? 'json'

  if (!examId) return NextResponse.json({ data: null, error: 'exam_id required' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const { data: exam } = await supabase
    .from('exams').select('*').eq('id', examId).eq('organization_id', user.organization_id!).single()
  if (!exam) return NextResponse.json({ data: null, error: 'Exam not found' }, { status: 404 })

  const { data: students } = await supabase
    .from('exam_students')
    .select('*, room:rooms(room_id, name, block:blocks(block_number, name))')
    .eq('exam_id', examId)
    .not('room_id', 'is', null)
    .order('room_id')
    .order('room_seat_position')

  const { data: roomAllocs } = await supabase
    .from('exam_room_allocations')
    .select('*, room:rooms(room_id, name, capacity, block:blocks(block_number))')
    .eq('exam_id', examId)

  if (format === 'csv') {
    // Return CSV-compatible data
    const headers = ['Seat Number', 'Roll Number', 'Name', 'Department', 'Year', 'Room', 'Block']
    const rows = (students ?? []).map(s => [
      s.seat_number ?? '',
      s.roll_number,
      s.name,
      s.department,
      s.year,
      (s.room as any)?.room_id ?? '',
      (s.room as any)?.block?.block_number ?? '',
    ])

    const csv = [headers, ...rows].map(r => r.map(c => `"${c}"`).join(',')).join('\n')

    return new NextResponse(csv, {
      headers: {
        'Content-Type':        'text/csv',
        'Content-Disposition': `attachment; filename="seating_${exam.name}_${exam.date}.csv"`,
      },
    })
  }

  // JSON format — for PDF/Excel rendering on client
  const grouped: Record<string, unknown[]> = {}
  for (const s of students ?? []) {
    const roomKey = (s.room as any)?.room_id ?? 'Unassigned'
    if (!grouped[roomKey]) grouped[roomKey] = []
    grouped[roomKey].push({
      seat_number:   s.seat_number,
      roll_number:   s.roll_number,
      name:          s.name,
      department:    s.department,
      year:          s.year,
      room:          (s.room as any)?.name ?? roomKey,
      block:         (s.room as any)?.block?.block_number ?? '',
    })
  }

  return NextResponse.json({
    data: {
      exam: {
        name:       exam.name,
        subject:    exam.subject,
        date:       exam.date,
        start_time: exam.start_time,
        end_time:   exam.end_time,
      },
      summary: {
        total_students:  exam.total_students,
        total_rooms:     exam.total_rooms,
        rooms_used:      (roomAllocs ?? []).map(r => ({
          room_id:   (r.room as any)?.room_id,
          name:      (r.room as any)?.name,
          block:     (r.room as any)?.block?.block_number,
          capacity:  (r.room as any)?.capacity,
          assigned:  r.students_assigned,
          used_pct:  r.capacity_used,
          dept_mix:  r.department_summary,
        })),
      },
      seating_by_room: grouped,
    },
    error: null,
  })
}
