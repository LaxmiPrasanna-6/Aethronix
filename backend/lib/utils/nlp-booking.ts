import type { ParsedBookingInput, RoomType } from '@/lib/types/database.types'

// ============================================================
// NATURAL LANGUAGE BOOKING PARSER
// Parses free-text input like:
//   "I need a lab for 3 people tomorrow afternoon with a projector"
// ============================================================

const ROOM_TYPE_PATTERNS: Record<RoomType, RegExp[]> = {
  lab: [/\blab\b/i, /\blaboratory\b/i, /\bcomputer room\b/i],
  classroom: [/\bclass(room)?\b/i, /\blecture (hall|room)\b/i, /\broom\b/i],
  seminar_hall: [/\bseminar( hall)?\b/i, /\bauditorium\b/i, /\bhall\b/i, /\bconference\b/i],
}

const FACILITY_PATTERNS: Record<string, RegExp[]> = {
  projector:      [/\bprojector\b/i, /\bpresentation\b/i, /\bscreen\b/i],
  computers:      [/\bcomputers?\b/i, /\bpcs?\b/i, /\bdesktops?\b/i, /\bworkstations?\b/i],
  ac:             [/\bac\b/i, /\bair.conditioned\b/i, /\bair conditioning\b/i],
  whiteboard:     [/\bwhiteboard\b/i, /\bboard\b/i],
  smartboard:     [/\bsmartboard\b/i, /\bsmart board\b/i, /\binteractive board\b/i],
  mic_system:     [/\bmic(rophone)?\b/i, /\baudio system\b/i, /\bsound system\b/i],
  wifi:           [/\bwifi\b/i, /\binternet\b/i, /\bwireless\b/i],
  recording_system: [/\brecording\b/i, /\bwebcam\b/i, /\bcamera\b/i],
}

const CAPACITY_PATTERNS = [
  /(\d+)\s*(people|persons?|students?|members?|seats?|capacity)/i,
  /for\s+(\d+)/i,
  /(\d+)\s*(?:of us|attendees)/i,
  /accommodate\s+(\d+)/i,
]

const DATE_PATTERNS: Record<string, () => Date> = {
  today:       () => new Date(),
  tomorrow:    () => { const d = new Date(); d.setDate(d.getDate() + 1); return d },
  'day after': () => { const d = new Date(); d.setDate(d.getDate() + 2); return d },
  'next week': () => { const d = new Date(); d.setDate(d.getDate() + 7); return d },
}

const TIME_PATTERNS: Record<string, { start: string; end: string }> = {
  'morning':          { start: '09:00', end: '11:00' },
  'late morning':     { start: '10:00', end: '12:00' },
  'noon':             { start: '12:00', end: '13:00' },
  'afternoon':        { start: '14:00', end: '16:00' },
  'early afternoon':  { start: '13:00', end: '15:00' },
  'late afternoon':   { start: '15:00', end: '17:00' },
  'evening':          { start: '17:00', end: '19:00' },
  'night':            { start: '19:00', end: '21:00' },
  'all day':          { start: '08:00', end: '18:00' },
}

function formatDate(date: Date): string {
  return date.toISOString().split('T')[0]
}

function parseSpecificTime(text: string): { start?: string; end?: string } {
  // Match "X am/pm to Y am/pm" or "from X to Y"
  const rangeMatch = text.match(
    /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i
  )
  if (rangeMatch) {
    const toHHMM = (h: string, m: string, meridiem?: string): string => {
      let hour = parseInt(h)
      const min = m ? parseInt(m) : 0
      if (meridiem?.toLowerCase() === 'pm' && hour !== 12) hour += 12
      if (meridiem?.toLowerCase() === 'am' && hour === 12) hour = 0
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    }
    return {
      start: toHHMM(rangeMatch[1], rangeMatch[2], rangeMatch[3]),
      end:   toHHMM(rangeMatch[4], rangeMatch[5], rangeMatch[6]),
    }
  }

  // Match single time like "at 2pm" → 2-hour slot
  const singleMatch = text.match(/(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
  if (singleMatch) {
    let hour = parseInt(singleMatch[1])
    const min = singleMatch[2] ? parseInt(singleMatch[2]) : 0
    if (singleMatch[3]?.toLowerCase() === 'pm' && hour !== 12) hour += 12
    const start = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    const endHour = hour + 2
    const end = `${String(endHour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    return { start, end }
  }

  return {}
}

export function parseNaturalLanguageBooking(text: string): ParsedBookingInput {
  const result: ParsedBookingInput = { confidence: 0 }
  let matchCount = 0
  const totalSignals = 5  // room_type, capacity, date, time, facility

  // 1. Detect room type
  for (const [roomType, patterns] of Object.entries(ROOM_TYPE_PATTERNS)) {
    if (patterns.some(p => p.test(text))) {
      result.room_type = roomType as RoomType
      matchCount++
      break
    }
  }

  // 2. Detect capacity
  for (const pattern of CAPACITY_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      result.required_capacity = parseInt(match[1])
      matchCount++
      break
    }
  }

  // 3. Detect date
  const lowerText = text.toLowerCase()
  for (const [keyword, dateFn] of Object.entries(DATE_PATTERNS)) {
    if (lowerText.includes(keyword)) {
      result.date = formatDate(dateFn())
      matchCount++
      break
    }
  }

  // Try specific date patterns: "on 15th", "on Jan 15", "on 2024-01-15"
  if (!result.date) {
    const isoMatch = text.match(/(\d{4}-\d{2}-\d{2})/)
    if (isoMatch) {
      result.date = isoMatch[1]
      matchCount++
    } else {
      const monthDayMatch = text.match(
        /(?:on\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})/i
      )
      if (monthDayMatch) {
        result.date = formatDate(new Date(monthDayMatch[0]))
        matchCount++
      }
    }
  }

  // 4. Detect time
  const specificTime = parseSpecificTime(text)
  if (specificTime.start) {
    result.start_time = specificTime.start
    result.end_time   = specificTime.end
    matchCount++
  } else {
    for (const [keyword, timeSlot] of Object.entries(TIME_PATTERNS)) {
      if (lowerText.includes(keyword)) {
        result.start_time = timeSlot.start
        result.end_time   = timeSlot.end
        matchCount++
        break
      }
    }
  }

  // 5. Detect facilities
  const detectedFacilities: string[] = []
  for (const [facility, patterns] of Object.entries(FACILITY_PATTERNS)) {
    if (patterns.some(p => p.test(text))) {
      detectedFacilities.push(facility)
    }
  }
  if (detectedFacilities.length > 0) {
    result.facilities = detectedFacilities
    matchCount++
  }

  // 6. Try to extract purpose
  const purposePatterns = [
    /(?:for|purpose[:\s]+)\s*(?:a\s+)?([a-zA-Z\s]{3,40})(?:\s+(?:session|class|meeting|lecture|seminar|workshop|exam))?/i,
  ]
  for (const p of purposePatterns) {
    const m = text.match(p)
    if (m && m[1].trim().length > 2) {
      result.purpose = m[1].trim()
      break
    }
  }

  result.confidence = Math.round((matchCount / totalSignals) * 100) / 100
  return result
}
