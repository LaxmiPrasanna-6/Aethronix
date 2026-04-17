// ============================================================
// COMPLETE DATABASE TYPES — compatible with @supabase/supabase-js v2
// ============================================================

export type OrgType     = 'college' | 'hostel' | 'lodge'
export type UserRole    = 'admin' | 'staff' | 'student' | 'warden' | 'manager'
export type RoomType    = 'classroom' | 'lab' | 'seminar_hall'
export type BookingStatus =
  | 'pending' | 'approved' | 'rejected' | 'reassigned'
  | 'cancelled' | 'checked_in' | 'completed' | 'auto_cancelled'
export type Priority    = 'low' | 'medium' | 'high'
export type DemandLevel = 'low' | 'medium' | 'high' | 'critical'
export type Facility    =
  | 'projector' | 'computers' | 'ac' | 'whiteboard' | 'smartboard'
  | 'mic_system' | 'camera' | 'lab_equipment' | 'printer' | 'wifi'
  | 'power_backup' | 'wheelchair_access' | 'recording_system'

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

// ── Row types ─────────────────────────────────────────────
export interface OrgRow {
  id: string; name: string; type: OrgType; address: string | null
  phone: string | null; email: string | null; website: string | null
  logo_url: string | null; is_active: boolean; admin_id: string | null
  settings: Json; created_at: string; updated_at: string
}
export interface DepartmentRow {
  id: string; organization_id: string; name: string; code: string | null
  authorized_user_id: string | null; created_at: string
}
export interface ClubRow {
  id: string; organization_id: string; department_id: string | null
  name: string; description: string | null; authorized_head_id: string | null; created_at: string
}
export interface UserRow {
  id: string; clerk_id: string; username: string; email: string
  phone: string | null; organization_id: string | null; role: UserRole
  department_id: string | null; club_id: string | null; is_authorized: boolean
  reputation_score: number; no_show_count: number; priority_modifier: number
  created_at: string; updated_at: string
}
export interface BlockRow {
  id: string; organization_id: string; block_number: string; name: string | null
  floor_count: number; latitude: number | null; longitude: number | null
  description: string | null; created_at: string
}
export interface RoomRow {
  id: string; organization_id: string; block_id: string | null
  department_id: string | null; room_id: string; name: string | null
  type: RoomType; capacity: number; floor: number
  latitude: number | null; longitude: number | null; is_active: boolean
  created_at: string; updated_at: string
}
export interface RoomFacilityRow {
  id: string; room_id: string; facility: Facility; quantity: number
  is_working: boolean; notes: string | null
}
export interface BookingRow {
  id: string; organization_id: string; user_id: string; room_id: string
  date: string; start_time: string; end_time: string; purpose: string
  priority: Priority; justification: string; required_capacity: number | null
  required_facilities: string[] | null; status: BookingStatus
  approved_by: string | null; approved_at: string | null; rejection_reason: string | null
  override_booking_id: string | null; reassigned_room_id: string | null
  natural_language_input: string | null; nlp_parsed_data: Json | null
  checkin_deadline: string | null; checked_in_at: string | null
  completed_at: string | null; feedback_requested: boolean
  created_at: string; updated_at: string
}
export interface BookingResourceRow {
  id: string; booking_id: string; resource_type: string; resource_id: string | null
  resource_name: string | null
  status: 'allocated' | 'unavailable' | 'alternative' | 'not_found'
  alternative_suggestion: string | null
}
export interface WaitlistRow {
  id: string; organization_id: string; user_id: string; room_id: string
  date: string; start_time: string; end_time: string; purpose: string
  priority: Priority; justification: string; position: number
  status: 'waiting' | 'promoted' | 'expired' | 'cancelled'; created_at: string
}
export interface NotificationRow {
  id: string; user_id: string; type: string; title: string; message: string
  data: Json | null; is_read: boolean; created_at: string
}
export interface FeedbackRow {
  id: string; booking_id: string | null; hostel_allocation_id: string | null
  lodge_allocation_id: string | null; user_id: string; room_id: string | null
  rating: number | null; comment: string | null; facilities_worked: boolean | null
  issues: string[] | null; created_at: string
}
export interface ReputationEventRow {
  id: string; user_id: string; event_type: string; points_change: number
  booking_id: string | null; description: string | null; created_at: string
}
export interface FairnessScoreRow {
  id: string; booking_id: string; was_fair: boolean | null
  displacement_occurred: boolean; displaced_booking_id: string | null
  priority_justified: boolean | null; score: number | null; explanation: string | null; created_at: string
}
export interface DemandPredictionRow {
  id: string; organization_id: string; room_id: string | null; date: string
  day_of_week: number | null; time_slot: string | null; booking_count_7d: number
  booking_count_30d: number; predicted_demand_level: DemandLevel | null
  confidence: number | null; warning_message: string | null; created_at: string
}
export interface HostelRoomRow {
  id: string; organization_id: string; room_number: string; floor: number
  block: string | null; type: 'ac' | 'non_ac'; sharing_type: 2 | 3
  total_beds: number; occupied_beds: number; amenities: string[] | null
  latitude: number | null; longitude: number | null; near_nurse_station: boolean
  is_active: boolean; created_at: string; updated_at: string
}
export interface BedRow {
  id: string; hostel_room_id: string; bed_number: string
  is_occupied: boolean; near_nurse_station: boolean; near_window: boolean
}
export interface HostelAllocationRow {
  id: string; organization_id: string; student_name: string
  student_roll: string | null; student_department: string | null
  student_year: number | null; student_phone: string | null
  hostel_room_id: string; bed_id: string; allocated_by: string
  allocated_at: string; vacated_at: string | null; status: 'active' | 'vacated'
  notes: string | null; feedback_requested: boolean; feedback_given: boolean
}
export interface LodgeRoomRow {
  id: string; organization_id: string; room_number: string; floor: number
  type: 'ac' | 'non_ac'; sharing_type: 2 | 3 | 4
  food_option: 'with_food' | 'without_food'; has_balcony: boolean
  has_ventilation: boolean; total_beds: number; occupied_beds: number
  price_per_bed: number | null; price_with_food: number | null
  amenities: string[] | null; is_active: boolean; created_at: string; updated_at: string
}
export interface LodgeAllocationRow {
  id: string; organization_id: string; guest_name: string; guest_phone: string | null
  guest_id_proof: string | null; lodge_room_id: string; bed_number: string
  check_in_date: string; check_out_date: string | null
  food_option: 'with_food' | 'without_food' | null; allocated_by: string
  allocated_at: string; vacated_at: string | null; status: 'active' | 'vacated'
  total_amount: number | null; notes: string | null; feedback_given: boolean
}
export interface ExamRow {
  id: string; organization_id: string; name: string; subject: string | null
  date: string; start_time: string; end_time: string; target_year: number | null
  instructions: string | null; created_by: string
  status: 'draft' | 'seating_assigned' | 'published' | 'completed'
  total_students: number; total_rooms: number; created_at: string; updated_at: string
}
export interface ExamStudentRow {
  id: string; exam_id: string; roll_number: string; name: string; department: string
  year: number; seat_number: string | null; room_id: string | null
  room_seat_position: number | null; assigned_at: string | null
}
export interface ExamRoomAllocationRow {
  id: string; exam_id: string; room_id: string; students_assigned: number
  capacity_used: number | null; department_summary: Json; invigilator_name: string | null
  created_at: string
}

// ── Supabase Database shape ───────────────────────────────
export interface Database {
  public: {
    Tables: {
      organizations:        { Row: OrgRow;               Insert: Partial<OrgRow> & Pick<OrgRow, 'name' | 'type'>;               Update: Partial<OrgRow>;               Relationships: [] }
      departments:          { Row: DepartmentRow;        Insert: Partial<DepartmentRow> & Pick<DepartmentRow, 'organization_id' | 'name'>; Update: Partial<DepartmentRow>;        Relationships: [] }
      clubs:                { Row: ClubRow;              Insert: Partial<ClubRow> & Pick<ClubRow, 'organization_id' | 'name'>;  Update: Partial<ClubRow>;              Relationships: [] }
      users:                { Row: UserRow;              Insert: Partial<UserRow> & Pick<UserRow, 'clerk_id' | 'username' | 'email' | 'role'>; Update: Partial<UserRow>; Relationships: [] }
      blocks:               { Row: BlockRow;             Insert: Partial<BlockRow> & Pick<BlockRow, 'organization_id' | 'block_number'>; Update: Partial<BlockRow>;          Relationships: [] }
      rooms:                { Row: RoomRow;              Insert: Partial<RoomRow> & Pick<RoomRow, 'organization_id' | 'room_id' | 'type' | 'capacity'>; Update: Partial<RoomRow>; Relationships: [] }
      room_facilities:      { Row: RoomFacilityRow;      Insert: Partial<RoomFacilityRow> & Pick<RoomFacilityRow, 'room_id' | 'facility'>; Update: Partial<RoomFacilityRow>; Relationships: [] }
      bookings:             { Row: BookingRow;           Insert: Partial<BookingRow> & Pick<BookingRow, 'organization_id' | 'user_id' | 'room_id' | 'date' | 'start_time' | 'end_time' | 'purpose' | 'priority' | 'justification' | 'status'>; Update: Partial<BookingRow>; Relationships: [] }
      booking_resources:    { Row: BookingResourceRow;   Insert: Partial<BookingResourceRow> & Pick<BookingResourceRow, 'booking_id' | 'resource_type'>; Update: Partial<BookingResourceRow>; Relationships: [] }
      waitlist:             { Row: WaitlistRow;          Insert: Partial<WaitlistRow> & Pick<WaitlistRow, 'organization_id' | 'user_id' | 'room_id' | 'date' | 'start_time' | 'end_time' | 'purpose' | 'priority' | 'justification' | 'position'>; Update: Partial<WaitlistRow>; Relationships: [] }
      notifications:        { Row: NotificationRow;      Insert: Partial<NotificationRow> & Pick<NotificationRow, 'user_id' | 'type' | 'title' | 'message'>; Update: Partial<NotificationRow>; Relationships: [] }
      feedback:             { Row: FeedbackRow;          Insert: Partial<FeedbackRow> & Pick<FeedbackRow, 'user_id' | 'rating'>; Update: Partial<FeedbackRow>; Relationships: [] }
      reputation_events:    { Row: ReputationEventRow;   Insert: Partial<ReputationEventRow> & Pick<ReputationEventRow, 'user_id' | 'event_type' | 'points_change'>; Update: Partial<ReputationEventRow>; Relationships: [] }
      fairness_scores:      { Row: FairnessScoreRow;     Insert: Partial<FairnessScoreRow> & Pick<FairnessScoreRow, 'booking_id'>; Update: Partial<FairnessScoreRow>; Relationships: [] }
      demand_predictions:   { Row: DemandPredictionRow;  Insert: Partial<DemandPredictionRow> & Pick<DemandPredictionRow, 'organization_id' | 'date'>; Update: Partial<DemandPredictionRow>; Relationships: [] }
      hostel_rooms:         { Row: HostelRoomRow;        Insert: Partial<HostelRoomRow> & Pick<HostelRoomRow, 'organization_id' | 'room_number' | 'type' | 'sharing_type' | 'total_beds'>; Update: Partial<HostelRoomRow>; Relationships: [] }
      beds:                 { Row: BedRow;               Insert: Partial<BedRow> & Pick<BedRow, 'hostel_room_id' | 'bed_number'>; Update: Partial<BedRow>;               Relationships: [] }
      hostel_allocations:   { Row: HostelAllocationRow;  Insert: Partial<HostelAllocationRow> & Pick<HostelAllocationRow, 'organization_id' | 'student_name' | 'hostel_room_id' | 'bed_id' | 'allocated_by'>; Update: Partial<HostelAllocationRow>; Relationships: [] }
      lodge_rooms:          { Row: LodgeRoomRow;         Insert: Partial<LodgeRoomRow> & Pick<LodgeRoomRow, 'organization_id' | 'room_number' | 'type' | 'sharing_type' | 'food_option' | 'total_beds'>; Update: Partial<LodgeRoomRow>; Relationships: [] }
      lodge_allocations:    { Row: LodgeAllocationRow;   Insert: Partial<LodgeAllocationRow> & Pick<LodgeAllocationRow, 'organization_id' | 'guest_name' | 'lodge_room_id' | 'bed_number' | 'check_in_date' | 'allocated_by'>; Update: Partial<LodgeAllocationRow>; Relationships: [] }
      exams:                { Row: ExamRow;              Insert: Partial<ExamRow> & Pick<ExamRow, 'organization_id' | 'name' | 'date' | 'start_time' | 'end_time' | 'created_by'>; Update: Partial<ExamRow>; Relationships: [] }
      exam_students:        { Row: ExamStudentRow;       Insert: Partial<ExamStudentRow> & Pick<ExamStudentRow, 'exam_id' | 'roll_number' | 'name' | 'department' | 'year'>; Update: Partial<ExamStudentRow>; Relationships: [] }
      exam_room_allocations:{ Row: ExamRoomAllocationRow;Insert: Partial<ExamRoomAllocationRow> & Pick<ExamRoomAllocationRow, 'exam_id' | 'room_id'>; Update: Partial<ExamRoomAllocationRow>; Relationships: [] }
    }
    Views:    { [_ in never]: never }
    Enums:    { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
    Functions: {
      check_booking_conflict: {
        Args: { p_room_id: string; p_date: string; p_start_time: string; p_end_time: string; p_exclude_id?: string }
        Returns: Array<{ booking_id: string; user_id: string; priority: Priority; status: BookingStatus; start_time: string; end_time: string }>
      }
      get_best_fit_room: {
        Args: { p_org_id: string; p_room_type: string; p_required_cap: number; p_date: string; p_start_time: string; p_end_time: string; p_facilities?: string[]; p_block_id?: string; p_exclude_room_id?: string }
        Returns: Array<{ room_id: string; room_name: string; capacity: number; block_id: string; waste: number }>
      }
      resolve_booking_conflict: { Args: { p_new_booking_id: string; p_org_id: string }; Returns: Json }
      check_org_admin_constraint: { Args: { p_org_id: string; p_org_type: string; p_role: string }; Returns: boolean }
      get_booking_analytics: { Args: { p_org_id: string; p_days?: number }; Returns: Json }
      auto_cancel_no_show_bookings: { Args: Record<string, never>; Returns: number }
      get_rooms_by_proximity: {
        Args: { p_org_id: string; p_ref_lat: number; p_ref_lon: number; p_room_type?: string; p_min_cap?: number }
        Returns: Array<{ room_id: string; room_name: string; distance_m: number; capacity: number; type: string }>
      }
      update_demand_predictions: { Args: { p_org_id: string }; Returns: void }
    }
  }
}

// ── Convenience aliases ───────────────────────────────────
export type Organization    = OrgRow
export type Department      = DepartmentRow
export type Club            = ClubRow
export type User            = UserRow
export type Block           = BlockRow
export type Room            = RoomRow
export type RoomFacility    = RoomFacilityRow
export type Booking         = BookingRow
export type BookingResource = BookingResourceRow
export type Waitlist        = WaitlistRow
export type Notification    = NotificationRow
export type Feedback        = FeedbackRow
export type ReputationEvent = ReputationEventRow
export type FairnessScore   = FairnessScoreRow
export type DemandPrediction= DemandPredictionRow
export type HostelRoom      = HostelRoomRow
export type Bed             = BedRow
export type HostelAllocation= HostelAllocationRow
export type LodgeRoom       = LodgeRoomRow
export type LodgeAllocation = LodgeAllocationRow
export type Exam            = ExamRow
export type ExamStudent     = ExamStudentRow
export type ExamRoomAllocation = ExamRoomAllocationRow

// ── API response shapes ───────────────────────────────────
export interface ApiResponse<T = unknown> {
  data:     T | null
  error:    string | null
  message?: string
}
export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number; page: number; limit: number
}
export interface ParsedBookingInput {
  room_type?:         RoomType
  required_capacity?: number
  date?:              string
  start_time?:        string
  end_time?:          string
  facilities?:        string[]
  purpose?:           string
  confidence:         number
}
