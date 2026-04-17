import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database, Priority, UserRole } from '@/lib/types/database.types'

// ============================================================
// FAIRNESS SCORING SYSTEM
// Scores each allocation decision for transparency & audit
// ============================================================

interface FairnessInput {
  bookingId:            string
  newUserRole:          UserRole
  newPriority:          Priority
  displacedBookingId?:  string
  displacedUserRole?:   UserRole
  displacedPriority?:   Priority
  wasReassigned?:       boolean
}

const PRIORITY_WEIGHT: Record<Priority, number> = { high: 3, medium: 2, low: 1 }

export function computeFairnessScore(input: FairnessInput): {
  score:              number
  was_fair:           boolean
  displacement:       boolean
  priority_justified: boolean
  explanation:        string
} {
  let score = 100
  const notes: string[] = []
  let priorityJustified = true
  let wasFair = true
  const displacement = !!input.displacedBookingId

  if (displacement && input.displacedPriority && input.displacedUserRole) {
    const newWeight      = PRIORITY_WEIGHT[input.newPriority]
    const displacedWeight = PRIORITY_WEIGHT[input.displacedPriority]

    if (newWeight > displacedWeight) {
      notes.push('Higher priority justified the displacement.')
      score -= 5  // Minor penalty for any displacement
    } else if (newWeight === displacedWeight) {
      score -= 25
      wasFair = false
      priorityJustified = false
      notes.push('Same-priority displacement occurred — fairness reduced.')
    } else {
      score -= 50
      wasFair = false
      priorityJustified = false
      notes.push('Lower-priority booking displaced a higher-priority one — highly unfair.')
    }

    // Staff displacing student (cultural fairness concern)
    if (input.newUserRole === 'staff' && input.displacedUserRole === 'student') {
      score -= 10
      notes.push('Staff displaced a student booking.')
    }

    // Reassignment mitigates displacement
    if (input.wasReassigned) {
      score += 15
      notes.push('Displaced user was reassigned to an alternative room (+fairness).')
    }
  } else {
    notes.push('No displacement occurred.')
  }

  // Clamp
  score = Math.max(0, Math.min(100, score))

  return {
    score:              Math.round(score * 100) / 100,
    was_fair:           wasFair,
    displacement,
    priority_justified: priorityJustified,
    explanation:        notes.join(' '),
  }
}

export async function saveFairnessScore(
  supabase: SupabaseClient,
  input: FairnessInput
): Promise<void> {
  const result = computeFairnessScore(input)

  await supabase.from('fairness_scores').insert({
    booking_id:           input.bookingId,
    was_fair:             result.was_fair,
    displacement_occurred: result.displacement,
    displaced_booking_id: input.displacedBookingId ?? null,
    priority_justified:   result.priority_justified,
    score:                result.score,
    explanation:          result.explanation,
  })
}
