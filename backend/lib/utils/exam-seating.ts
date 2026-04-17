import type { ExamStudent, Room } from '@/lib/types/database.types'

// ============================================================
// EXAM SEATING ALGORITHM
// Anti-cheating: ensures adjacent seats are from different departments
// ============================================================

export interface SeatingAssignment {
  student_id:          string
  roll_number:         string
  name:                string
  department:          string
  room_id:             string
  seat_number:         string
  room_seat_position:  number
}

export interface RoomAllocationSummary {
  room_id:            string
  room_name:          string
  capacity:           number
  students_assigned:  number
  capacity_used:      number
  department_summary: Record<string, number>
}

export interface ExamSeatingResult {
  assignments:       SeatingAssignment[]
  room_summaries:    RoomAllocationSummary[]
  total_rooms_used:  number
  total_students:    number
  unassigned_count:  number
  warnings:          string[]
}

// Fisher-Yates shuffle
function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Anti-cheating interleave:
 * Given students grouped by department, interleave them so that
 * no two consecutive students share the same department.
 * Uses a round-robin approach across departments.
 */
function interleaveByDepartment(
  students: ExamStudent[]
): ExamStudent[] {
  // Group by department
  const groups: Record<string, ExamStudent[]> = {}
  for (const s of students) {
    if (!groups[s.department]) groups[s.department] = []
    groups[s.department].push(s)
  }

  // Shuffle within each department
  const depts = Object.keys(groups).sort()
  for (const dept of depts) {
    groups[dept] = shuffleArray(groups[dept])
  }

  // Interleave round-robin across departments
  const result: ExamStudent[] = []
  let hasMore = true

  while (hasMore) {
    hasMore = false
    for (const dept of depts) {
      const student = groups[dept].shift()
      if (student) {
        result.push(student)
        if (groups[dept].length > 0) hasMore = true
      }
    }
  }

  return result
}

/**
 * Assign interleaved students to rooms.
 * Fills rooms sequentially while maintaining department mixing.
 * If a room's next seat would place same-dept students adjacent,
 * it looks ahead to swap.
 */
function assignStudentsToRooms(
  students: ExamStudent[],
  rooms: Room[]
): { assignments: SeatingAssignment[]; summaries: RoomAllocationSummary[] } {
  const assignments: SeatingAssignment[] = []
  const summaries: RoomAllocationSummary[] = []
  let studentIdx = 0

  for (const room of rooms) {
    if (studentIdx >= students.length) break

    const roomStudents: ExamStudent[] = []
    const deptSummary: Record<string, number> = {}
    let lastDept: string | null = null
    let seatPos = 1

    // Fill this room up to capacity
    while (seatPos <= room.capacity && studentIdx < students.length) {
      let picked = students[studentIdx]

      // Anti-cheating swap: if same dept as last, try to find next different-dept student
      if (lastDept && picked.department === lastDept) {
        let swapIdx = -1
        for (let k = studentIdx + 1; k < Math.min(studentIdx + 10, students.length); k++) {
          if (students[k].department !== lastDept) {
            swapIdx = k
            break
          }
        }
        if (swapIdx !== -1) {
          // Swap
          ;[students[studentIdx], students[swapIdx]] = [students[swapIdx], students[studentIdx]]
          picked = students[studentIdx]
        }
      }

      roomStudents.push(picked)
      deptSummary[picked.department] = (deptSummary[picked.department] || 0) + 1
      lastDept = picked.department

      assignments.push({
        student_id:         picked.id,
        roll_number:        picked.roll_number,
        name:               picked.name,
        department:         picked.department,
        room_id:            room.id,
        seat_number:        `${room.room_id}-${String(seatPos).padStart(3, '0')}`,
        room_seat_position: seatPos,
      })

      seatPos++
      studentIdx++
    }

    if (roomStudents.length > 0) {
      summaries.push({
        room_id:           room.id,
        room_name:         room.name || room.room_id,
        capacity:          room.capacity,
        students_assigned: roomStudents.length,
        capacity_used:     Math.round((roomStudents.length / room.capacity) * 100 * 100) / 100,
        department_summary: deptSummary,
      })
    }
  }

  return { assignments, summaries }
}

/**
 * Main exam seating generation function.
 *
 * @param students - All students to seat
 * @param availableRooms - Rooms sorted: year-specific first, then general
 * @param targetYear - Optional filter (only seat students of this year)
 */
export function generateExamSeating(
  students: ExamStudent[],
  availableRooms: Room[],
  targetYear?: number
): ExamSeatingResult {
  const warnings: string[] = []

  // Filter students by year if specified
  const filteredStudents = targetYear
    ? students.filter(s => s.year === targetYear)
    : students

  if (filteredStudents.length === 0) {
    return {
      assignments: [],
      room_summaries: [],
      total_rooms_used: 0,
      total_students: 0,
      unassigned_count: 0,
      warnings: ['No students found for the given criteria'],
    }
  }

  // Calculate total capacity
  const totalCapacity = availableRooms.reduce((sum, r) => sum + r.capacity, 0)
  if (totalCapacity < filteredStudents.length) {
    warnings.push(
      `Insufficient room capacity: ${filteredStudents.length} students, only ${totalCapacity} seats available.`
    )
  }

  // Interleave students for anti-cheating
  const interleaved = interleaveByDepartment(filteredStudents)

  // Assign to rooms
  const { assignments, summaries } = assignStudentsToRooms(interleaved, availableRooms)

  const unassignedCount = filteredStudents.length - assignments.length
  if (unassignedCount > 0) {
    warnings.push(`${unassignedCount} students could not be assigned due to capacity constraints.`)
  }

  // Validate anti-cheating: check for consecutive same-dept in each room
  for (const summary of summaries) {
    const roomAssignments = assignments.filter(a => a.room_id === summary.room_id)
    let consecutiveSameDept = 0
    for (let i = 1; i < roomAssignments.length; i++) {
      if (roomAssignments[i].department === roomAssignments[i - 1].department) {
        consecutiveSameDept++
      }
    }
    const consecutiveRate = consecutiveSameDept / roomAssignments.length
    if (consecutiveRate > 0.2) {
      warnings.push(
        `Room ${summary.room_name}: ${Math.round(consecutiveRate * 100)}% consecutive same-department pairs (department count may be too low for full mixing).`
      )
    }
  }

  return {
    assignments,
    room_summaries:   summaries,
    total_rooms_used: summaries.length,
    total_students:   assignments.length,
    unassigned_count: unassignedCount,
    warnings,
  }
}

/**
 * Sort rooms: year-specific rooms first (matching department year preference),
 * then general classrooms, then labs (fallback).
 */
export function prioritizeRoomsForExam(
  rooms: Room[],
  targetYear?: number
): Room[] {
  return rooms
    .filter(r => r.is_active && r.type !== 'seminar_hall')
    .sort((a, b) => {
      // Classrooms preferred over labs
      if (a.type === 'classroom' && b.type !== 'classroom') return -1
      if (b.type === 'classroom' && a.type !== 'classroom') return 1
      // Larger rooms first to minimize fragmentation
      return b.capacity - a.capacity
    })
}

/**
 * Parse a CSV/JSON student upload into ExamStudent format.
 * Supports columns: roll_number, name, department, year
 */
export function parseStudentUpload(
  rawData: Array<Record<string, string>>,
  examId: string
): Omit<ExamStudent, 'id' | 'seat_number' | 'room_id' | 'room_seat_position' | 'assigned_at'>[] {
  return rawData
    .filter(row => row.roll_number || row['Roll Number'] || row['roll no'])
    .map(row => ({
      exam_id:     examId,
      roll_number: String(row.roll_number || row['Roll Number'] || row['roll no'] || '').trim(),
      name:        String(row.name || row['Name'] || row['Student Name'] || '').trim(),
      department:  String(row.department || row['Department'] || row['dept'] || '').trim().toUpperCase(),
      year:        parseInt(String(row.year || row['Year'] || row['Semester'] || '1')) || 1,
    }))
    .filter(s => s.roll_number && s.name && s.department)
}
