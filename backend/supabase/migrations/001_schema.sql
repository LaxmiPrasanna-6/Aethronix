-- ============================================================
-- SMART RESOURCE ALLOCATION SYSTEM - COMPLETE DATABASE SCHEMA
-- Supabase (PostgreSQL) Migration 001
-- ============================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for text search

-- ============================================================
-- ORGANIZATIONS
-- ============================================================
CREATE TABLE organizations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('college', 'hostel', 'lodge')),
  address       TEXT,
  phone         TEXT,
  email         TEXT,
  website       TEXT,
  logo_url      TEXT,
  is_active     BOOLEAN DEFAULT true,
  settings      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- DEPARTMENTS (College only)
-- ============================================================
CREATE TABLE departments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  code                TEXT,
  authorized_user_id  UUID,  -- FK added after users table
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CLUBS (College only)
-- ============================================================
CREATE TABLE clubs (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  department_id         UUID REFERENCES departments(id),
  name                  TEXT NOT NULL,
  description           TEXT,
  authorized_head_id    UUID,  -- FK added after users table
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- USERS (synced from Clerk via webhook)
-- ============================================================
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_id          TEXT UNIQUE NOT NULL,
  username          TEXT NOT NULL,
  email             TEXT UNIQUE NOT NULL,
  phone             TEXT,
  organization_id   UUID REFERENCES organizations(id),
  role              TEXT NOT NULL CHECK (role IN ('admin', 'staff', 'student', 'warden', 'manager')),
  department_id     UUID REFERENCES departments(id),
  club_id           UUID REFERENCES clubs(id),
  is_authorized     BOOLEAN DEFAULT false,
  reputation_score  DECIMAL(5,2) DEFAULT 100.00,
  no_show_count     INTEGER DEFAULT 0,
  priority_modifier DECIMAL(3,2) DEFAULT 1.00,  -- reduced for repeat offenders
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- Add FK references back to users
ALTER TABLE organizations ADD COLUMN admin_id UUID REFERENCES users(id);
ALTER TABLE departments ADD CONSTRAINT fk_dept_authorized FOREIGN KEY (authorized_user_id) REFERENCES users(id);
ALTER TABLE clubs ADD CONSTRAINT fk_club_head FOREIGN KEY (authorized_head_id) REFERENCES users(id);

-- ============================================================
-- BLOCKS (College building blocks)
-- ============================================================
CREATE TABLE blocks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  block_number    TEXT NOT NULL,
  name            TEXT,
  floor_count     INTEGER DEFAULT 1,
  latitude        DECIMAL(10,7),
  longitude       DECIMAL(10,7),
  description     TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ROOMS (College classrooms, labs, seminar halls)
-- ============================================================
CREATE TABLE rooms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  block_id        UUID REFERENCES blocks(id),
  department_id   UUID REFERENCES departments(id),
  room_id         TEXT NOT NULL,           -- human-readable: "A101"
  name            TEXT,
  type            TEXT NOT NULL CHECK (type IN ('classroom', 'lab', 'seminar_hall')),
  capacity        INTEGER NOT NULL CHECK (capacity > 0),
  floor           INTEGER DEFAULT 0,
  latitude        DECIMAL(10,7),
  longitude       DECIMAL(10,7),
  is_active       BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, room_id)
);

-- ============================================================
-- ROOM FACILITIES
-- ============================================================
CREATE TABLE room_facilities (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id     UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  facility    TEXT NOT NULL CHECK (facility IN (
    'projector','computers','ac','whiteboard','smartboard',
    'mic_system','camera','lab_equipment','printer','wifi',
    'power_backup','wheelchair_access','recording_system'
  )),
  quantity    INTEGER DEFAULT 1,
  is_working  BOOLEAN DEFAULT true,
  notes       TEXT
);

-- ============================================================
-- BOOKINGS (College room bookings)
-- ============================================================
CREATE TABLE bookings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       UUID NOT NULL REFERENCES organizations(id),
  user_id               UUID NOT NULL REFERENCES users(id),
  room_id               UUID NOT NULL REFERENCES rooms(id),
  date                  DATE NOT NULL,
  start_time            TIME NOT NULL,
  end_time              TIME NOT NULL,
  purpose               TEXT NOT NULL,
  priority              TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
  justification         TEXT NOT NULL,
  required_capacity     INTEGER,
  required_facilities   TEXT[],
  status                TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending','approved','rejected','reassigned','cancelled',
    'checked_in','completed','auto_cancelled'
  )),
  approved_by           UUID REFERENCES users(id),
  approved_at           TIMESTAMPTZ,
  rejection_reason      TEXT,
  override_booking_id   UUID REFERENCES bookings(id),  -- booking this overrode
  reassigned_room_id    UUID REFERENCES rooms(id),      -- room after reassignment
  natural_language_input TEXT,
  nlp_parsed_data       JSONB,
  checkin_deadline      TIMESTAMPTZ,
  checked_in_at         TIMESTAMPTZ,
  completed_at          TIMESTAMPTZ,
  feedback_requested    BOOLEAN DEFAULT false,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT valid_time CHECK (end_time > start_time)
);

-- ============================================================
-- BOOKING RESOURCES (Multi-resource bundle booking)
-- ============================================================
CREATE TABLE booking_resources (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id    UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL,  -- 'room', 'projector', 'assistant', 'lab_equipment'
  resource_id   TEXT,
  resource_name TEXT,
  status        TEXT DEFAULT 'allocated' CHECK (status IN (
    'allocated','unavailable','alternative','not_found'
  )),
  alternative_suggestion TEXT
);

-- ============================================================
-- WAITLIST
-- ============================================================
CREATE TABLE waitlist (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  room_id         UUID NOT NULL REFERENCES rooms(id),
  date            DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  purpose         TEXT NOT NULL,
  priority        TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
  justification   TEXT NOT NULL,
  position        INTEGER NOT NULL,
  status          TEXT DEFAULT 'waiting' CHECK (status IN ('waiting','promoted','expired','cancelled')),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN (
    'booking_approved','booking_rejected','booking_cancelled',
    'booking_reassigned','waitlist_promoted','checkin_reminder',
    'booking_overridden','feedback_request','demand_warning',
    'checkin_auto_cancelled','reputation_reduced'
  )),
  title       TEXT NOT NULL,
  message     TEXT NOT NULL,
  data        JSONB,
  is_read     BOOLEAN DEFAULT false,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- FEEDBACK (Post-room-vacate feedback)
-- ============================================================
CREATE TABLE feedback (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id          UUID REFERENCES bookings(id),
  hostel_allocation_id UUID,   -- FK added after hostel_allocations
  lodge_allocation_id  UUID,   -- FK added after lodge_allocations
  user_id             UUID NOT NULL REFERENCES users(id),
  room_id             UUID REFERENCES rooms(id),
  rating              INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment             TEXT,
  facilities_worked   BOOLEAN,
  issues              TEXT[],
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- REPUTATION EVENTS
-- ============================================================
CREATE TABLE reputation_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type    TEXT NOT NULL CHECK (event_type IN (
    'no_show','late_cancel','early_cancel','check_in',
    'completed','override_victim','good_feedback'
  )),
  points_change DECIMAL(5,2) NOT NULL,
  booking_id    UUID REFERENCES bookings(id),
  description   TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- FAIRNESS SCORES
-- ============================================================
CREATE TABLE fairness_scores (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id            UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  was_fair              BOOLEAN,
  displacement_occurred BOOLEAN DEFAULT false,
  displaced_booking_id  UUID REFERENCES bookings(id),
  priority_justified    BOOLEAN,
  score                 DECIMAL(5,2),
  explanation           TEXT,
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- DEMAND PREDICTIONS
-- ============================================================
CREATE TABLE demand_predictions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       UUID NOT NULL REFERENCES organizations(id),
  room_id               UUID REFERENCES rooms(id),
  date                  DATE NOT NULL,
  day_of_week           INTEGER,          -- 0=Sun..6=Sat
  time_slot             TEXT,
  booking_count_7d      INTEGER DEFAULT 0, -- bookings in past 7 days for this slot
  booking_count_30d     INTEGER DEFAULT 0,
  predicted_demand_level TEXT CHECK (predicted_demand_level IN ('low','medium','high','critical')),
  confidence            DECIMAL(3,2),
  warning_message       TEXT,
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- HOSTEL ROOMS
-- ============================================================
CREATE TABLE hostel_rooms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  room_number     TEXT NOT NULL,
  floor           INTEGER DEFAULT 0,
  block           TEXT,
  type            TEXT NOT NULL CHECK (type IN ('ac','non_ac')),
  sharing_type    INTEGER NOT NULL CHECK (sharing_type IN (2, 3)),
  total_beds      INTEGER NOT NULL CHECK (total_beds > 0),
  occupied_beds   INTEGER DEFAULT 0 CHECK (occupied_beds >= 0),
  amenities       TEXT[],
  latitude        DECIMAL(10,7),
  longitude       DECIMAL(10,7),
  near_nurse_station BOOLEAN DEFAULT false,
  is_active       BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT beds_not_exceed_total CHECK (occupied_beds <= total_beds),
  UNIQUE(organization_id, room_number)
);

-- ============================================================
-- BEDS (Individual hostel beds)
-- ============================================================
CREATE TABLE beds (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_room_id      UUID NOT NULL REFERENCES hostel_rooms(id) ON DELETE CASCADE,
  bed_number          TEXT NOT NULL,
  is_occupied         BOOLEAN DEFAULT false,
  near_nurse_station  BOOLEAN DEFAULT false,
  near_window         BOOLEAN DEFAULT false,
  UNIQUE(hostel_room_id, bed_number)
);

-- ============================================================
-- HOSTEL ALLOCATIONS
-- ============================================================
CREATE TABLE hostel_allocations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES organizations(id),
  student_name        TEXT NOT NULL,
  student_roll        TEXT,
  student_department  TEXT,
  student_year        INTEGER,
  student_phone       TEXT,
  hostel_room_id      UUID NOT NULL REFERENCES hostel_rooms(id),
  bed_id              UUID NOT NULL REFERENCES beds(id),
  allocated_by        UUID NOT NULL REFERENCES users(id),
  allocated_at        TIMESTAMPTZ DEFAULT NOW(),
  vacated_at          TIMESTAMPTZ,
  status              TEXT DEFAULT 'active' CHECK (status IN ('active','vacated')),
  notes               TEXT,
  feedback_requested  BOOLEAN DEFAULT false,
  feedback_given      BOOLEAN DEFAULT false
);

-- Add FK for feedback
ALTER TABLE feedback ADD CONSTRAINT fk_feedback_hostel FOREIGN KEY (hostel_allocation_id) REFERENCES hostel_allocations(id);

-- ============================================================
-- LODGE ROOMS
-- ============================================================
CREATE TABLE lodge_rooms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  room_number     TEXT NOT NULL,
  floor           INTEGER DEFAULT 0,
  type            TEXT NOT NULL CHECK (type IN ('ac','non_ac')),
  sharing_type    INTEGER NOT NULL CHECK (sharing_type IN (2, 3, 4)),
  food_option     TEXT NOT NULL CHECK (food_option IN ('with_food','without_food')),
  has_balcony     BOOLEAN DEFAULT false,
  has_ventilation BOOLEAN DEFAULT false,
  total_beds      INTEGER NOT NULL CHECK (total_beds > 0),
  occupied_beds   INTEGER DEFAULT 0 CHECK (occupied_beds >= 0),
  price_per_bed   DECIMAL(10,2),
  price_with_food DECIMAL(10,2),
  amenities       TEXT[],
  is_active       BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT lodge_beds_valid CHECK (occupied_beds <= total_beds),
  UNIQUE(organization_id, room_number)
);

-- ============================================================
-- LODGE ALLOCATIONS
-- ============================================================
CREATE TABLE lodge_allocations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  guest_name      TEXT NOT NULL,
  guest_phone     TEXT,
  guest_id_proof  TEXT,
  lodge_room_id   UUID NOT NULL REFERENCES lodge_rooms(id),
  bed_number      TEXT NOT NULL,
  check_in_date   DATE NOT NULL,
  check_out_date  DATE,
  food_option     TEXT CHECK (food_option IN ('with_food','without_food')),
  allocated_by    UUID NOT NULL REFERENCES users(id),
  allocated_at    TIMESTAMPTZ DEFAULT NOW(),
  vacated_at      TIMESTAMPTZ,
  status          TEXT DEFAULT 'active' CHECK (status IN ('active','vacated')),
  total_amount    DECIMAL(10,2),
  notes           TEXT,
  feedback_given  BOOLEAN DEFAULT false
);

-- Add FK for feedback
ALTER TABLE feedback ADD CONSTRAINT fk_feedback_lodge FOREIGN KEY (lodge_allocation_id) REFERENCES lodge_allocations(id);

-- ============================================================
-- EXAM MODULE
-- ============================================================
CREATE TABLE exams (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  subject         TEXT,
  date            DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  target_year     INTEGER,         -- optional: only for 1st year, 2nd year, etc.
  instructions    TEXT,
  created_by      UUID NOT NULL REFERENCES users(id),
  status          TEXT DEFAULT 'draft' CHECK (status IN (
    'draft','seating_assigned','published','completed'
  )),
  total_students  INTEGER DEFAULT 0,
  total_rooms     INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE exam_students (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id       UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  roll_number   TEXT NOT NULL,
  name          TEXT NOT NULL,
  department    TEXT NOT NULL,
  year          INTEGER NOT NULL,
  seat_number   TEXT,
  room_id       UUID REFERENCES rooms(id),
  room_seat_position INTEGER,  -- seat position within room (1,2,3...)
  assigned_at   TIMESTAMPTZ,
  UNIQUE(exam_id, roll_number)
);

CREATE TABLE exam_room_allocations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id             UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  room_id             UUID NOT NULL REFERENCES rooms(id),
  students_assigned   INTEGER DEFAULT 0,
  capacity_used       DECIMAL(5,2),         -- percentage
  department_summary  JSONB DEFAULT '{}',   -- {"CSE": 10, "ECE": 8}
  invigilator_name    TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES for performance
-- ============================================================
CREATE INDEX idx_users_clerk_id       ON users(clerk_id);
CREATE INDEX idx_users_org            ON users(organization_id);
CREATE INDEX idx_users_role           ON users(role);
CREATE INDEX idx_rooms_org            ON rooms(organization_id);
CREATE INDEX idx_rooms_block          ON rooms(block_id);
CREATE INDEX idx_rooms_type           ON rooms(type);
CREATE INDEX idx_bookings_user        ON bookings(user_id);
CREATE INDEX idx_bookings_room        ON bookings(room_id);
CREATE INDEX idx_bookings_date        ON bookings(date);
CREATE INDEX idx_bookings_status      ON bookings(status);
CREATE INDEX idx_bookings_org_date    ON bookings(organization_id, date);
CREATE INDEX idx_waitlist_room_date   ON waitlist(room_id, date);
CREATE INDEX idx_waitlist_user        ON waitlist(user_id);
CREATE INDEX idx_notifications_user   ON notifications(user_id, is_read);
CREATE INDEX idx_hostel_rooms_org     ON hostel_rooms(organization_id);
CREATE INDEX idx_lodge_rooms_org      ON lodge_rooms(organization_id);
CREATE INDEX idx_exam_students_exam   ON exam_students(exam_id);
CREATE INDEX idx_exam_students_dept   ON exam_students(exam_id, department);
CREATE INDEX idx_demand_org_date      ON demand_predictions(organization_id, date);

-- ============================================================
-- UPDATED_AT TRIGGER FUNCTION
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON rooms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_hostel_rooms_updated_at
  BEFORE UPDATE ON hostel_rooms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_lodge_rooms_updated_at
  BEFORE UPDATE ON lodge_rooms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
