import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import {
  generateExamSeating,
  prioritizeRoomsForExam,
} from '@/lib/utils/exam-seating'
import type { Room, ExamStudent } from '@/lib/types/database.types'

type Params = { params: Promise<{ id: string }> }

// POST /api/exam/[id]/seating — generate anti-cheating seating plan
// Body: { room_ids?: string[], use_all_available?: boolean }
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

  // Fetch exam
  const { data: exam } = await supabase
    .from('exams').select('*').eq('id', examId).eq('organization_id', user.organization_id!).single()
  if (!exam) return NextResponse.json({ data: null, error: 'Exam not found' }, { status: 404 })

  // Fetch students
  const { data: students } = await supabase
    .from('exam_students')
    .select('*')
    .eq('exam_id', examId)
  if (!students?.length) {
    return NextResponse.json({ data: null, error: 'No students uploaded for this exam' }, { status: 400 })
  }

  const body = await req.json() as { room_ids?: string[]; use_all_available?: boolean }

  // Fetch rooms
  let roomQuery = supabase
    .from('rooms')
    .select('*')
    .eq('organization_id', user.organization_id!)
    .eq('is_active', true)
    .in('type', ['classroom', 'lab'])

  if (body.room_ids?.length) {
    roomQuery = roomQuery.in('id', body.room_ids)
  }

  // Check rooms not in use during exam time
  const { data: conflictedRoomIds } = await supabase
    .from('bookings')
    .select('room_id')
    .eq('organization_id', user.organization_id!)
    .eq('date', exam.date)
    .in('status', ['approved', 'checked_in'])
    .lt('start_time', exam.end_time)
    .gt('end_time', exam.start_time)

  const conflictedSet = new Set((conflictedRoomIds ?? []).map(r => r.room_id))
  const { data: allRooms } = await roomQuery
  const availableRooms = (allRooms ?? []).filter(r => !conflictedSet.has(r.id))

  if (!availableRooms.length) {
    return NextResponse.json({ data: null, error: 'No rooms available for the exam time slot' }, { status: 409 })
  }

  // Prioritize rooms (year-specific first, then general)
  const prioritized = prioritizeRoomsForExam(availableRooms as Room[], exam.target_year ?? undefined)

  // Generate seating
  const result = generateExamSeating(
    students as ExamStudent[],
    prioritized,
    exam.target_year ?? undefined
  )

  if (result.assignments.length === 0) {
    return NextResponse.json({ data: null, error: 'Failed to generate seating plan' }, { status: 500 })
  }

  // Clear existing seating
  await supabase.from('exam_room_allocations').delete().eq('exam_id', examId)
  await supabase.from('exam_students').update({
    room_id: null, seat_number: null, room_seat_position: null, assigned_at: null
  }).eq('exam_id', examId)

  // Save assignments in batches
  const BATCH = 100
  for (let i = 0; i < result.assignments.length; i += BATCH) {
    const batch = result.assignments.slice(i, i + BATCH)
    await supabase.from('exam_students').upsert(
      batch.map(a => ({
        id:                 a.student_id,
        exam_id:            examId,
        roll_number:        a.roll_number,
        name:               a.name,
        department:         a.department,
        room_id:            a.room_id,
        seat_number:        a.seat_number,
        room_seat_position: a.room_seat_position,
        assigned_at:        new Date().toISOString(),
      })),
      { onConflict: 'exam_id,roll_number' }
    )
  }

  // Save room allocation summaries
  const roomAllocInserts = result.room_summaries.map(s => ({
    exam_id:            examId,
    room_id:            s.room_id,
    students_assigned:  s.students_assigned,
    capacity_used:      s.capacity_used,
    department_summary: s.department_summary,
  }))
  await supabase.from('exam_room_allocations').insert(roomAllocInserts)

  // Update exam status
  await supabase.from('exams').update({
    status:       'seating_assigned',
    total_rooms:  result.total_rooms_used,
    total_students: result.total_students,
  }).eq('id', examId)

  return NextResponse.json({
    data: {
      exam_id:         examId,
      total_students:  result.total_students,
      total_rooms:     result.total_rooms_used,
      unassigned:      result.unassigned_count,
      room_summaries:  result.room_summaries,
      warnings:        result.warnings,
    },
    error: null,
    message: `Seating generated: ${result.total_students} students across ${result.total_rooms_used} rooms`,
  })
}

// GET /api/exam/[id]/seating — retrieve seating plan
export async function GET(_: NextRequest, { params }: Params): Promise<NextResponse> {
  const { userId: clerkId } = await auth()
  if (!clerkId) return NextResponse.json({ data: null, error: 'Unauthorized' }, { status: 401 })

  const { id: examId } = await params
  const supabase = await createSupabaseServerClient()
  const { data: user } = await supabase
    .from('users').select('role, organization_id').eq('clerk_id', clerkId).single()
  if (!user || user.role !== 'admin') {
    return NextResponse.json({ data: null, error: 'Admin access required' }, { status: 403 })
  }

  const [{ data: exam }, { data: roomAllocs }, { data: students }] = await Promise.all([
    supabase.from('exams').select('*').eq('id', examId).single(),
    supabase.from('exam_room_allocations')
      .select('*, room:rooms(room_id, name, capacity, block:blocks(block_number))')
      .eq('exam_id', examId),
    supabase.from('exam_students')
      .select('*')
      .eq('exam_id', examId)
      .order('room_id').order('room_seat_position'),
  ])

  if (!exam) return NextResponse.json({ data: null, error: 'Exam not found' }, { status: 404 })

  // Group students by room
  const studentsByRoom: Record<string, typeof students> = {}
  for (const s of students ?? []) {
    if (!s.room_id) continue
    if (!studentsByRoom[s.room_id]) studentsByRoom[s.room_id] = []
    studentsByRoom[s.room_id]!.push(s)
  }

  return NextResponse.json({
    data: {
      exam,
      rooms: (roomAllocs ?? []).map(r => ({
        ...r,
        students: studentsByRoom[r.room_id] ?? [],
      })),
      unassigned: (students ?? []).filter(s => !s.room_id),
    },
    error: null,
  })
}
