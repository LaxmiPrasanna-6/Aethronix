export type Department =
  | 'Cardiology'
  | 'Gynecology'
  | 'Orthopedics'
  | 'General Medicine'
  | 'Neurology'
  | 'Pediatrics';

export type Condition = 'normal' | 'serious' | 'critical';

export type PatientStatus =
  | 'registered'
  | 'evaluated'
  | 'testing'
  | 'room_confirmed'
  | 'icu_assigned'
  | 'admitted'
  | 'escalated';

export type RoomTier = 'general' | 'semi_private' | 'private' | 'deluxe';

export type RoomPrefStatus = 'pending' | 'confirmed' | 'waitlisted' | 'overridden';

export type Priority = 'low' | 'medium' | 'high' | 'emergency';

export type ResourceType = 'room' | 'icu' | 'lab' | 'equipment';

export type ResourceStatus = 'available' | 'occupied' | 'reserved';

export type TestType = 'ECG' | 'Blood Test' | 'MRI' | 'CT Scan';

export type TestPriority = 'urgent' | 'normal';

export type TestStatus = 'scheduled' | 'ongoing' | 'completed' | 'overridden';

export type BookingStatus = 'active' | 'overridden' | 'completed' | 'cancelled';

export type DisplayStatus =
  | 'waiting'
  | 'ongoing'
  | 'completed'
  | 'admitted'
  | 'confirmed'
  | 'escalated';

export interface Doctor {
  id: string;
  name: string;
  department: Department;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  symptoms: string;
  department: Department | null;
  condition: Condition | null;
  status: PatientStatus;
  room_preference: RoomTier | null;
  room_preference_status: RoomPrefStatus;
  escalation_reason: string | null;
  assigned_doctor_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Resource {
  id: string;
  type: ResourceType;
  room_type: RoomTier | null;
  label: string;
  status: ResourceStatus;
  current_priority: Priority | null;
  updated_at: string;
}

export interface TestRow {
  id: string;
  patient_id: string;
  test_type: TestType;
  lab: string | null;
  scheduled_time: string | null;
  priority: TestPriority;
  status: TestStatus;
  created_at: string;
}

export interface Booking {
  id: string;
  patient_id: string;
  resource_id: string;
  scheduled_time: string | null;
  status: BookingStatus;
  priority: Priority | null;
  override_reason: string | null;
  reassigned_from: string | null;
  created_at: string;
  updated_at: string;
}

export interface DisplayRow {
  id: string;
  patient_id: string;
  task: string;
  location: string | null;
  scheduled_time: string | null;
  status: DisplayStatus;
  is_emergency: boolean;
  updated_at: string;
}

export interface ConflictResolution {
  outcome: 'no_conflict' | 'overridden' | 'reassigned' | 'escalated';
  displaced_patient_id?: string;
  displaced_booking_id?: string;
  new_booking_id?: string;
  reassigned_to_resource?: string;
  reason?: string;
}
