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
-- ============================================================
-- ROW LEVEL SECURITY POLICIES
-- Clerk JWT → Supabase: use auth.jwt() ->> 'sub' = clerk_id
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE organizations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE clubs               ENABLE ROW LEVEL SECURITY;
ALTER TABLE users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks              ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms               ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_facilities     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_resources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist            ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback            ENABLE ROW LEVEL SECURITY;
ALTER TABLE reputation_events   ENABLE ROW LEVEL SECURITY;
ALTER TABLE fairness_scores     ENABLE ROW LEVEL SECURITY;
ALTER TABLE demand_predictions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE hostel_rooms        ENABLE ROW LEVEL SECURITY;
ALTER TABLE beds                ENABLE ROW LEVEL SECURITY;
ALTER TABLE hostel_allocations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE lodge_rooms         ENABLE ROW LEVEL SECURITY;
ALTER TABLE lodge_allocations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams               ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_students       ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_room_allocations ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- HELPER FUNCTIONS for RLS
-- ============================================================

-- Get current user's DB record using Clerk JWT sub
CREATE OR REPLACE FUNCTION get_current_user()
RETURNS users AS $$
  SELECT * FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's organization_id
CREATE OR REPLACE FUNCTION current_user_org_id()
RETURNS UUID AS $$
  SELECT organization_id FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's role
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's id
CREATE OR REPLACE FUNCTION current_user_id()
RETURNS UUID AS $$
  SELECT id FROM users WHERE clerk_id = auth.jwt() ->> 'sub' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is admin of their org
CREATE OR REPLACE FUNCTION is_org_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS(
    SELECT 1 FROM users
    WHERE clerk_id = auth.jwt() ->> 'sub'
    AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================
-- ORGANIZATIONS POLICIES
-- ============================================================
CREATE POLICY "org_select_own" ON organizations
  FOR SELECT USING (
    id = current_user_org_id()
  );

CREATE POLICY "org_insert_new_user" ON organizations
  FOR INSERT WITH CHECK (true);  -- handled in API with org constraint check

CREATE POLICY "org_update_admin" ON organizations
  FOR UPDATE USING (
    id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- USERS POLICIES
-- ============================================================
CREATE POLICY "users_select_same_org" ON users
  FOR SELECT USING (
    organization_id = current_user_org_id()
    OR clerk_id = auth.jwt() ->> 'sub'
  );

CREATE POLICY "users_insert_self" ON users
  FOR INSERT WITH CHECK (
    clerk_id = auth.jwt() ->> 'sub'
  );

CREATE POLICY "users_update_self_or_admin" ON users
  FOR UPDATE USING (
    clerk_id = auth.jwt() ->> 'sub'
    OR (is_org_admin() AND organization_id = current_user_org_id())
  );

-- ============================================================
-- DEPARTMENTS POLICIES
-- ============================================================
CREATE POLICY "dept_select_same_org" ON departments
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "dept_insert_admin" ON departments
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "dept_update_admin" ON departments
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "dept_delete_admin" ON departments
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- CLUBS POLICIES
-- ============================================================
CREATE POLICY "clubs_select_same_org" ON clubs
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "clubs_insert_admin" ON clubs
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "clubs_update_admin" ON clubs
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "clubs_delete_admin" ON clubs
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- BLOCKS POLICIES
-- ============================================================
CREATE POLICY "blocks_select_same_org" ON blocks
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "blocks_insert_admin" ON blocks
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "blocks_update_admin" ON blocks
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "blocks_delete_admin" ON blocks
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- ROOMS POLICIES
-- ============================================================
CREATE POLICY "rooms_select_same_org" ON rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "rooms_insert_admin" ON rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "rooms_update_admin" ON rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "rooms_delete_admin" ON rooms
  FOR DELETE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

-- ============================================================
-- ROOM FACILITIES POLICIES
-- ============================================================
CREATE POLICY "facilities_select_same_org" ON room_facilities
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "facilities_insert_admin" ON room_facilities
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

CREATE POLICY "facilities_update_admin" ON room_facilities
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

CREATE POLICY "facilities_delete_admin" ON room_facilities
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.id = room_id AND r.organization_id = current_user_org_id()
    ) AND is_org_admin()
  );

-- ============================================================
-- BOOKINGS POLICIES
-- ============================================================
CREATE POLICY "bookings_select_own_or_admin" ON bookings
  FOR SELECT USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
    OR (organization_id = current_user_org_id() AND current_user_role() = 'staff')
  );

CREATE POLICY "bookings_insert_authorized" ON bookings
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND user_id = current_user_id()
    AND (
      -- Students must be authorized club heads
      current_user_role() != 'student'
      OR EXISTS (
        SELECT 1 FROM users u
        WHERE u.id = current_user_id()
        AND u.is_authorized = true
      )
    )
  );

CREATE POLICY "bookings_update_own_or_admin" ON bookings
  FOR UPDATE USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

-- ============================================================
-- BOOKING RESOURCES POLICIES
-- ============================================================
CREATE POLICY "booking_resources_select" ON booking_resources
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id
      AND (b.user_id = current_user_id()
           OR b.organization_id = current_user_org_id())
    )
  );

CREATE POLICY "booking_resources_insert" ON booking_resources
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id AND b.user_id = current_user_id()
    )
  );

-- ============================================================
-- WAITLIST POLICIES
-- ============================================================
CREATE POLICY "waitlist_select_own_or_admin" ON waitlist
  FOR SELECT USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

CREATE POLICY "waitlist_insert_authorized" ON waitlist
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND user_id = current_user_id()
  );

CREATE POLICY "waitlist_update_own_or_admin" ON waitlist
  FOR UPDATE USING (
    user_id = current_user_id()
    OR (organization_id = current_user_org_id() AND current_user_role() = 'admin')
  );

-- ============================================================
-- NOTIFICATIONS POLICIES
-- ============================================================
CREATE POLICY "notifications_select_own" ON notifications
  FOR SELECT USING (user_id = current_user_id());

CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE USING (user_id = current_user_id());

CREATE POLICY "notifications_insert_system" ON notifications
  FOR INSERT WITH CHECK (true);  -- system/service role inserts

-- ============================================================
-- FEEDBACK POLICIES
-- ============================================================
CREATE POLICY "feedback_select_own_or_admin" ON feedback
  FOR SELECT USING (
    user_id = current_user_id()
    OR current_user_role() IN ('admin', 'warden', 'manager')
  );

CREATE POLICY "feedback_insert_own" ON feedback
  FOR INSERT WITH CHECK (user_id = current_user_id());

-- ============================================================
-- REPUTATION EVENTS POLICIES
-- ============================================================
CREATE POLICY "reputation_select_own_or_admin" ON reputation_events
  FOR SELECT USING (
    user_id = current_user_id()
    OR (is_org_admin() AND EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = user_id AND u.organization_id = current_user_org_id()
    ))
  );

CREATE POLICY "reputation_insert_system" ON reputation_events
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- FAIRNESS SCORES POLICIES
-- ============================================================
CREATE POLICY "fairness_select_admin" ON fairness_scores
  FOR SELECT USING (
    is_org_admin()
    OR EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.id = booking_id AND b.user_id = current_user_id()
    )
  );

CREATE POLICY "fairness_insert_system" ON fairness_scores
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- DEMAND PREDICTIONS POLICIES
-- ============================================================
CREATE POLICY "demand_select_same_org" ON demand_predictions
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "demand_insert_system" ON demand_predictions
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- HOSTEL ROOMS POLICIES
-- ============================================================
CREATE POLICY "hostel_rooms_select_same_org" ON hostel_rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "hostel_rooms_insert_warden" ON hostel_rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_rooms_update_warden" ON hostel_rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

-- ============================================================
-- BEDS POLICIES
-- ============================================================
CREATE POLICY "beds_select_same_org" ON beds
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "beds_insert_warden" ON beds
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    ) AND current_user_role() = 'warden'
  );

CREATE POLICY "beds_update_warden" ON beds
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM hostel_rooms hr
      WHERE hr.id = hostel_room_id AND hr.organization_id = current_user_org_id()
    ) AND current_user_role() = 'warden'
  );

-- ============================================================
-- HOSTEL ALLOCATIONS POLICIES
-- ============================================================
CREATE POLICY "hostel_alloc_select_warden" ON hostel_allocations
  FOR SELECT USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_alloc_insert_warden" ON hostel_allocations
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

CREATE POLICY "hostel_alloc_update_warden" ON hostel_allocations
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'warden'
  );

-- ============================================================
-- LODGE ROOMS POLICIES
-- ============================================================
CREATE POLICY "lodge_rooms_select_same_org" ON lodge_rooms
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "lodge_rooms_insert_manager" ON lodge_rooms
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_rooms_update_manager" ON lodge_rooms
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

-- ============================================================
-- LODGE ALLOCATIONS POLICIES
-- ============================================================
CREATE POLICY "lodge_alloc_select_manager" ON lodge_allocations
  FOR SELECT USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_alloc_insert_manager" ON lodge_allocations
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

CREATE POLICY "lodge_alloc_update_manager" ON lodge_allocations
  FOR UPDATE USING (
    organization_id = current_user_org_id()
    AND current_user_role() = 'manager'
  );

-- ============================================================
-- EXAM POLICIES
-- ============================================================
CREATE POLICY "exams_select_same_org" ON exams
  FOR SELECT USING (organization_id = current_user_org_id());

CREATE POLICY "exams_insert_admin" ON exams
  FOR INSERT WITH CHECK (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "exams_update_admin" ON exams
  FOR UPDATE USING (
    organization_id = current_user_org_id() AND is_org_admin()
  );

CREATE POLICY "exam_students_select_same_org" ON exam_students
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "exam_students_insert_admin" ON exam_students
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
      AND is_org_admin()
    )
  );

CREATE POLICY "exam_rooms_select_same_org" ON exam_room_allocations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
    )
  );

CREATE POLICY "exam_rooms_insert_admin" ON exam_room_allocations
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM exams e
      WHERE e.id = exam_id AND e.organization_id = current_user_org_id()
      AND is_org_admin()
    )
  );
-- ============================================================
-- DATABASE FUNCTIONS & TRIGGERS
-- Smart Resource Allocation System
-- ============================================================

-- ============================================================
-- 1. BOOKING CONFLICT DETECTION
-- Returns conflicting booking IDs for a given time slot
-- ============================================================
CREATE OR REPLACE FUNCTION check_booking_conflict(
  p_room_id     UUID,
  p_date        DATE,
  p_start_time  TIME,
  p_end_time    TIME,
  p_exclude_id  UUID DEFAULT NULL
)
RETURNS TABLE(
  booking_id  UUID,
  user_id     UUID,
  priority    TEXT,
  status      TEXT,
  start_time  TIME,
  end_time    TIME
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    b.id,
    b.user_id,
    b.priority,
    b.status,
    b.start_time,
    b.end_time
  FROM bookings b
  WHERE b.room_id = p_room_id
    AND b.date = p_date
    AND b.status IN ('approved', 'checked_in', 'pending')
    AND (p_exclude_id IS NULL OR b.id != p_exclude_id)
    AND (
      (b.start_time < p_end_time AND b.end_time > p_start_time)
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 2. GET BEST-FIT ROOM
-- Finds room with minimum wasted capacity that meets requirements
-- ============================================================
CREATE OR REPLACE FUNCTION get_best_fit_room(
  p_org_id          UUID,
  p_room_type       TEXT,
  p_required_cap    INTEGER,
  p_date            DATE,
  p_start_time      TIME,
  p_end_time        TIME,
  p_facilities      TEXT[]  DEFAULT ARRAY[]::TEXT[],
  p_block_id        UUID    DEFAULT NULL,
  p_exclude_room_id UUID    DEFAULT NULL
)
RETURNS TABLE(
  room_id     UUID,
  room_name   TEXT,
  capacity    INTEGER,
  block_id    UUID,
  waste       INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    COALESCE(r.name, r.room_id),
    r.capacity,
    r.block_id,
    (r.capacity - p_required_cap) AS waste
  FROM rooms r
  WHERE r.organization_id = p_org_id
    AND r.type = p_room_type
    AND r.capacity >= p_required_cap
    AND r.is_active = true
    AND (p_block_id IS NULL OR r.block_id = p_block_id)
    AND (p_exclude_room_id IS NULL OR r.id != p_exclude_room_id)
    -- All required facilities must be present and working
    AND (
      array_length(p_facilities, 1) IS NULL
      OR NOT EXISTS (
        SELECT unnest(p_facilities) AS f
        EXCEPT
        SELECT rf.facility FROM room_facilities rf
        WHERE rf.room_id = r.id AND rf.is_working = true
      )
    )
    -- Room must be available (no conflicting bookings)
    AND NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.room_id = r.id
        AND b.date = p_date
        AND b.status IN ('approved', 'checked_in')
        AND b.start_time < p_end_time
        AND b.end_time > p_start_time
    )
  ORDER BY waste ASC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 3. RESOLVE BOOKING CONFLICT
-- Core conflict resolution logic:
-- Higher priority overrides lower.
-- Equal priority → FCFS or admin decision.
-- Protected high-priority approved student bookings cannot be
-- overridden by lower-priority staff bookings.
-- ============================================================
CREATE OR REPLACE FUNCTION resolve_booking_conflict(
  p_new_booking_id  UUID,
  p_org_id          UUID
)
RETURNS JSONB AS $$
DECLARE
  v_new_booking       bookings%ROWTYPE;
  v_new_user          users%ROWTYPE;
  v_conflict          RECORD;
  v_conflict_user     users%ROWTYPE;
  v_result            JSONB;
  v_alt_room          RECORD;
  priority_map        INT[] := ARRAY[1, 2, 3];  -- low=1, medium=2, high=3
  v_new_priority_int  INT;
  v_con_priority_int  INT;
BEGIN
  SELECT * INTO v_new_booking FROM bookings WHERE id = p_new_booking_id;
  SELECT * INTO v_new_user FROM users WHERE id = v_new_booking.user_id;

  v_new_priority_int := CASE v_new_booking.priority
    WHEN 'low'    THEN 1
    WHEN 'medium' THEN 2
    WHEN 'high'   THEN 3
  END;

  -- Find conflicting bookings
  FOR v_conflict IN
    SELECT * FROM check_booking_conflict(
      v_new_booking.room_id,
      v_new_booking.date,
      v_new_booking.start_time,
      v_new_booking.end_time,
      p_new_booking_id
    )
  LOOP
    SELECT * INTO v_conflict_user FROM users WHERE id = v_conflict.user_id;

    v_con_priority_int := CASE v_conflict.priority
      WHEN 'low'    THEN 1
      WHEN 'medium' THEN 2
      WHEN 'high'   THEN 3
    END;

    -- Rule: Protected high-priority approved student booking cannot be overridden by staff
    IF v_conflict_user.role = 'student'
       AND v_conflict.priority = 'high'
       AND v_conflict.status = 'approved'
       AND v_new_user.role = 'staff'
       AND v_new_priority_int <= v_con_priority_int
    THEN
      -- Try to find alternative room for new booking
      SELECT * INTO v_alt_room FROM get_best_fit_room(
        p_org_id,
        (SELECT type FROM rooms WHERE id = v_new_booking.room_id),
        v_new_booking.required_capacity,
        v_new_booking.date,
        v_new_booking.start_time,
        v_new_booking.end_time,
        v_new_booking.required_facilities,
        NULL,
        v_new_booking.room_id
      );

      IF v_alt_room IS NOT NULL THEN
        -- Reassign new booking to alternative room
        UPDATE bookings SET
          status = 'reassigned',
          reassigned_room_id = v_alt_room.room_id,
          room_id = v_alt_room.room_id
        WHERE id = p_new_booking_id;

        RETURN jsonb_build_object(
          'action', 'reassigned',
          'new_room_id', v_alt_room.room_id,
          'reason', 'Protected student booking; reassigned to alternative room'
        );
      ELSE
        -- Reject new booking
        UPDATE bookings SET status = 'rejected',
          rejection_reason = 'Protected high-priority student booking conflicts; no alternative room available'
        WHERE id = p_new_booking_id;

        RETURN jsonb_build_object(
          'action', 'rejected',
          'reason', 'Protected high-priority student booking; no alternative available'
        );
      END IF;
    END IF;

    -- New booking has HIGHER priority → override conflict
    IF v_new_priority_int > v_con_priority_int THEN
      -- Try to find alternative room for the conflicting (lower-priority) booking
      SELECT * INTO v_alt_room FROM get_best_fit_room(
        p_org_id,
        (SELECT type FROM rooms WHERE id = v_new_booking.room_id),
        (SELECT COALESCE(required_capacity, 1) FROM bookings WHERE id = v_conflict.booking_id),
        v_new_booking.date,
        v_new_booking.start_time,
        v_new_booking.end_time,
        NULL,
        NULL,
        v_new_booking.room_id
      );

      IF v_alt_room IS NOT NULL THEN
        UPDATE bookings SET
          status = 'reassigned',
          reassigned_room_id = v_alt_room.room_id,
          room_id = v_alt_room.room_id,
          override_booking_id = p_new_booking_id
        WHERE id = v_conflict.booking_id;

        -- Notify displaced user
        INSERT INTO notifications (user_id, type, title, message, data)
        VALUES (
          v_conflict.user_id,
          'booking_reassigned',
          'Booking Reassigned',
          'Your booking was moved to an alternative room due to a higher-priority request.',
          jsonb_build_object(
            'original_room_id', v_new_booking.room_id,
            'new_room_id', v_alt_room.room_id,
            'booking_id', v_conflict.booking_id
          )
        );
      ELSE
        -- Cancel lower-priority booking
        UPDATE bookings SET
          status = 'rejected',
          rejection_reason = 'Overridden by higher-priority booking; no alternative room available',
          override_booking_id = p_new_booking_id
        WHERE id = v_conflict.booking_id;

        INSERT INTO notifications (user_id, type, title, message, data)
        VALUES (
          v_conflict.user_id,
          'booking_overridden',
          'Booking Cancelled - Priority Override',
          'Your booking was cancelled due to a higher-priority request and no alternative room was available.',
          jsonb_build_object('booking_id', v_conflict.booking_id)
        );
      END IF;

      -- Record fairness score
      INSERT INTO fairness_scores (booking_id, was_fair, displacement_occurred,
        displaced_booking_id, priority_justified, score, explanation)
      VALUES (
        p_new_booking_id,
        true,
        true,
        v_conflict.booking_id,
        true,
        85.0,
        'Higher priority booking overrode lower priority. Reassignment attempted.'
      );

    -- Equal priority → FCFS (conflict keeps its booking, new is waitlisted)
    ELSIF v_new_priority_int = v_con_priority_int THEN
      RETURN jsonb_build_object(
        'action', 'conflict_fcfs',
        'conflicting_booking_id', v_conflict.booking_id,
        'message', 'Equal priority: first-come-first-served. Please join waitlist or admin will decide.'
      );
    ELSE
      -- New booking has LOWER priority → reject or waitlist
      RETURN jsonb_build_object(
        'action', 'waitlist',
        'conflicting_booking_id', v_conflict.booking_id,
        'message', 'A higher-priority booking exists. You have been added to the waitlist.'
      );
    END IF;
  END LOOP;

  -- No conflict found
  RETURN jsonb_build_object('action', 'no_conflict');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 4. PROMOTE WAITLIST
-- When a booking is cancelled/rejected, auto-promote top waitlist
-- ============================================================
CREATE OR REPLACE FUNCTION promote_waitlist_entry(
  p_room_id    UUID,
  p_date       DATE,
  p_start_time TIME,
  p_end_time   TIME
)
RETURNS VOID AS $$
DECLARE
  v_entry waitlist%ROWTYPE;
  v_new_booking_id UUID;
BEGIN
  -- Find highest-priority, oldest waitlist entry for this slot
  SELECT * INTO v_entry
  FROM waitlist
  WHERE room_id = p_room_id
    AND date = p_date
    AND start_time = p_start_time
    AND end_time = p_end_time
    AND status = 'waiting'
  ORDER BY
    CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
    created_at ASC
  LIMIT 1;

  IF v_entry IS NULL THEN
    RETURN;
  END IF;

  -- Create booking for the promoted entry
  INSERT INTO bookings (
    organization_id, user_id, room_id, date, start_time, end_time,
    purpose, priority, justification, status, required_capacity
  )
  VALUES (
    (SELECT organization_id FROM users WHERE id = v_entry.user_id),
    v_entry.user_id, v_entry.room_id, v_entry.date,
    v_entry.start_time, v_entry.end_time, v_entry.purpose,
    v_entry.priority, v_entry.justification, 'approved',
    (SELECT required_capacity FROM bookings WHERE id = v_entry.id LIMIT 1)
  )
  RETURNING id INTO v_new_booking_id;

  -- Mark waitlist entry as promoted
  UPDATE waitlist SET status = 'promoted' WHERE id = v_entry.id;

  -- Notify user
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    v_entry.user_id,
    'waitlist_promoted',
    'Waitlist Promoted - Booking Confirmed!',
    'Great news! A slot opened up and your waitlist request has been automatically converted to a confirmed booking.',
    jsonb_build_object(
      'booking_id', v_new_booking_id,
      'room_id', p_room_id,
      'date', p_date::TEXT,
      'start_time', p_start_time::TEXT,
      'end_time', p_end_time::TEXT
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 5. TRIGGER: AUTO-PROMOTE WAITLIST ON BOOKING CANCELLATION
-- ============================================================
CREATE OR REPLACE FUNCTION trg_booking_cancelled_promote_waitlist()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('cancelled', 'rejected', 'auto_cancelled')
     AND OLD.status IN ('approved', 'checked_in')
  THEN
    PERFORM promote_waitlist_entry(
      NEW.room_id, NEW.date, NEW.start_time, NEW.end_time
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_promote_waitlist_on_cancel
  AFTER UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION trg_booking_cancelled_promote_waitlist();

-- ============================================================
-- 6. AUTO-CANCEL NO-SHOW BOOKINGS
-- Called via cron / scheduled function every minute
-- ============================================================
CREATE OR REPLACE FUNCTION auto_cancel_no_show_bookings()
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER := 0;
  v_booking RECORD;
BEGIN
  FOR v_booking IN
    SELECT id, user_id, room_id, date, start_time, end_time
    FROM bookings
    WHERE status = 'approved'
      AND checkin_deadline IS NOT NULL
      AND checkin_deadline < NOW()
      AND checked_in_at IS NULL
  LOOP
    -- Cancel the booking
    UPDATE bookings SET
      status = 'auto_cancelled',
      updated_at = NOW()
    WHERE id = v_booking.id;

    -- Update user reputation
    INSERT INTO reputation_events (user_id, event_type, points_change, booking_id, description)
    VALUES (
      v_booking.user_id,
      'no_show',
      -15.0,
      v_booking.id,
      'Auto-cancelled: no check-in within 10 minutes'
    );

    UPDATE users SET
      reputation_score = GREATEST(0, reputation_score - 15),
      no_show_count = no_show_count + 1,
      priority_modifier = CASE
        WHEN no_show_count + 1 >= 5 THEN 0.5
        WHEN no_show_count + 1 >= 3 THEN 0.75
        ELSE priority_modifier
      END
    WHERE id = v_booking.user_id;

    -- Notify user
    INSERT INTO notifications (user_id, type, title, message, data)
    VALUES (
      v_booking.user_id,
      'checkin_auto_cancelled',
      'Booking Auto-Cancelled',
      'Your booking was automatically cancelled because you did not check in within 10 minutes of the start time.',
      jsonb_build_object('booking_id', v_booking.id)
    );

    -- Promote waitlist
    PERFORM promote_waitlist_entry(
      v_booking.room_id, v_booking.date, v_booking.start_time, v_booking.end_time
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 7. TRIGGER: SET CHECKIN DEADLINE ON BOOKING APPROVAL
-- ============================================================
CREATE OR REPLACE FUNCTION trg_set_checkin_deadline()
RETURNS TRIGGER AS $$
BEGIN
  -- Set checkin deadline to 10 minutes after booking start datetime
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    NEW.checkin_deadline := (NEW.date::TEXT || ' ' || NEW.start_time::TEXT)::TIMESTAMPTZ + INTERVAL '10 minutes';
    NEW.approved_at := NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_set_deadline_on_approve
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION trg_set_checkin_deadline();

-- ============================================================
-- 8. CALCULATE FAIRNESS SCORE
-- ============================================================
CREATE OR REPLACE FUNCTION calculate_fairness_score(
  p_booking_id UUID
)
RETURNS DECIMAL AS $$
DECLARE
  v_booking bookings%ROWTYPE;
  v_user    users%ROWTYPE;
  v_score   DECIMAL := 100.0;
  v_override_booking bookings%ROWTYPE;
  v_override_user    users%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM bookings WHERE id = p_booking_id;
  SELECT * INTO v_user FROM users WHERE id = v_booking.user_id;

  -- Deduct if override occurred
  IF v_booking.override_booking_id IS NOT NULL THEN
    SELECT * INTO v_override_booking FROM bookings WHERE id = v_booking.override_booking_id;
    SELECT * INTO v_override_user FROM users WHERE id = v_override_booking.user_id;

    -- Same priority override (unfair)
    IF v_booking.priority = v_override_booking.priority THEN
      v_score := v_score - 30;
    END IF;

    -- Staff overriding student (potentially unfair)
    IF v_user.role = 'staff' AND v_override_user.role = 'student' THEN
      v_score := v_score - 10;
    END IF;
  END IF;

  -- Boost for high reputation user
  IF v_user.reputation_score > 90 THEN
    v_score := v_score + 5;
  END IF;

  RETURN GREATEST(0, LEAST(100, v_score));
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 9. UPDATE DEMAND PREDICTIONS
-- Analyzes booking history to update demand levels
-- ============================================================
CREATE OR REPLACE FUNCTION update_demand_predictions(
  p_org_id UUID
)
RETURNS VOID AS $$
DECLARE
  v_room RECORD;
  v_slot RECORD;
  v_count_7d INT;
  v_count_30d INT;
  v_demand_level TEXT;
  v_warning TEXT;
BEGIN
  FOR v_room IN SELECT id FROM rooms WHERE organization_id = p_org_id AND is_active = true
  LOOP
    -- Analyze each 2-hour time slot
    FOR v_slot IN
      SELECT generate_series AS slot_date
      FROM generate_series(CURRENT_DATE, CURRENT_DATE + INTERVAL '14 days', '1 day') AS gs
    LOOP
      -- Count bookings in past 7/30 days for same day-of-week
      SELECT COUNT(*) INTO v_count_7d
      FROM bookings
      WHERE room_id = v_room.id
        AND date >= CURRENT_DATE - 7
        AND status IN ('approved', 'completed', 'checked_in')
        AND EXTRACT(DOW FROM date) = EXTRACT(DOW FROM v_slot.slot_date);

      SELECT COUNT(*) INTO v_count_30d
      FROM bookings
      WHERE room_id = v_room.id
        AND date >= CURRENT_DATE - 30
        AND status IN ('approved', 'completed', 'checked_in')
        AND EXTRACT(DOW FROM date) = EXTRACT(DOW FROM v_slot.slot_date);

      -- Determine demand level
      v_demand_level := CASE
        WHEN v_count_7d >= 4  THEN 'critical'
        WHEN v_count_7d >= 3  THEN 'high'
        WHEN v_count_7d >= 2  THEN 'medium'
        ELSE 'low'
      END;

      v_warning := CASE
        WHEN v_demand_level = 'critical' THEN 'Very high demand! Book immediately.'
        WHEN v_demand_level = 'high'     THEN 'High demand - likely to fill soon'
        WHEN v_demand_level = 'medium'   THEN 'Moderate demand expected'
        ELSE NULL
      END;

      INSERT INTO demand_predictions (
        organization_id, room_id, date, day_of_week,
        booking_count_7d, booking_count_30d,
        predicted_demand_level, confidence, warning_message
      )
      VALUES (
        p_org_id, v_room.id, v_slot.slot_date,
        EXTRACT(DOW FROM v_slot.slot_date)::INT,
        v_count_7d, v_count_30d,
        v_demand_level,
        CASE WHEN v_count_30d > 0 THEN LEAST(1.0, v_count_7d::DECIMAL / GREATEST(v_count_30d / 4.0, 1)) ELSE 0.5 END,
        v_warning
      )
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 10. PROXIMITY-AWARE ROOM SUGGESTION
-- Returns rooms sorted by proximity to a reference point
-- ============================================================
CREATE OR REPLACE FUNCTION get_rooms_by_proximity(
  p_org_id      UUID,
  p_ref_lat     DECIMAL,
  p_ref_lon     DECIMAL,
  p_room_type   TEXT DEFAULT NULL,
  p_min_cap     INTEGER DEFAULT 1
)
RETURNS TABLE(
  room_id     UUID,
  room_name   TEXT,
  distance_m  DECIMAL,
  capacity    INTEGER,
  type        TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    COALESCE(r.name, r.room_id),
    -- Haversine approximation (in meters)
    ROUND((
      6371000 * ACOS(
        LEAST(1.0, COS(RADIANS(p_ref_lat)) * COS(RADIANS(r.latitude))
        * COS(RADIANS(r.longitude) - RADIANS(p_ref_lon))
        + SIN(RADIANS(p_ref_lat)) * SIN(RADIANS(r.latitude))
      )
    ))::DECIMAL, 2),
    r.capacity,
    r.type
  FROM rooms r
  WHERE r.organization_id = p_org_id
    AND r.is_active = true
    AND r.latitude IS NOT NULL
    AND r.longitude IS NOT NULL
    AND r.capacity >= p_min_cap
    AND (p_room_type IS NULL OR r.type = p_room_type)
  ORDER BY distance_m ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 11. TRIGGER: UPDATE HOSTEL ROOM OCCUPIED COUNT
-- ============================================================
CREATE OR REPLACE FUNCTION trg_update_hostel_room_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
    UPDATE hostel_rooms
    SET occupied_beds = occupied_beds + 1
    WHERE id = NEW.hostel_room_id;

    UPDATE beds SET is_occupied = true WHERE id = NEW.bed_id;

  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'active' AND NEW.status = 'vacated' THEN
      UPDATE hostel_rooms
      SET occupied_beds = GREATEST(0, occupied_beds - 1)
      WHERE id = NEW.hostel_room_id;

      UPDATE beds SET is_occupied = false WHERE id = NEW.bed_id;

      -- Request feedback
      UPDATE hostel_allocations SET feedback_requested = true WHERE id = NEW.id;
      INSERT INTO notifications (user_id, type, title, message, data)
      SELECT
        ha.allocated_by,
        'feedback_request',
        'How was the stay?',
        'Please provide feedback for the recently vacated room allocation.',
        jsonb_build_object('hostel_allocation_id', NEW.id)
      FROM hostel_allocations ha WHERE ha.id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_hostel_room_count
  AFTER INSERT OR UPDATE ON hostel_allocations
  FOR EACH ROW EXECUTE FUNCTION trg_update_hostel_room_count();

-- ============================================================
-- 12. TRIGGER: UPDATE LODGE ROOM OCCUPIED COUNT
-- ============================================================
CREATE OR REPLACE FUNCTION trg_update_lodge_room_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
    UPDATE lodge_rooms
    SET occupied_beds = occupied_beds + 1
    WHERE id = NEW.lodge_room_id;

  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'active' AND NEW.status = 'vacated' THEN
      UPDATE lodge_rooms
      SET occupied_beds = GREATEST(0, occupied_beds - 1)
      WHERE id = NEW.lodge_room_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lodge_room_count
  AFTER INSERT OR UPDATE ON lodge_allocations
  FOR EACH ROW EXECUTE FUNCTION trg_update_lodge_room_count();

-- ============================================================
-- 13. EXAM SEATING ALGORITHM (stored procedure)
-- Anti-cheating: adjacent seats from different departments
-- ============================================================
CREATE OR REPLACE FUNCTION generate_exam_seating(p_exam_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_exam              exams%ROWTYPE;
  v_rooms             RECORD[];
  v_students          RECORD[];
  v_seat_num          INT := 1;
  v_room_seat_num     INT := 1;
  v_current_room_idx  INT := 0;
  v_current_room      RECORD;
  v_student           RECORD;
  v_dept_groups       JSONB := '{}';
  v_dept_list         TEXT[];
  v_shuffled_students UUID[];
  v_summary           JSONB;
  v_total_capacity    INT := 0;
  v_total_students    INT := 0;
BEGIN
  SELECT * INTO v_exam FROM exams WHERE id = p_exam_id;

  IF v_exam IS NULL THEN
    RETURN jsonb_build_object('error', 'Exam not found');
  END IF;

  -- Count students
  SELECT COUNT(*) INTO v_total_students FROM exam_students WHERE exam_id = p_exam_id;

  IF v_total_students = 0 THEN
    RETURN jsonb_build_object('error', 'No students found for this exam');
  END IF;

  -- Clear previous seating
  UPDATE exam_students SET room_id = NULL, seat_number = NULL, room_seat_position = NULL
  WHERE exam_id = p_exam_id;

  DELETE FROM exam_room_allocations WHERE exam_id = p_exam_id;

  -- The main anti-cheating distribution is done in the application layer
  -- (see exam-seating.ts utility) for complex shuffle logic.
  -- This function marks the exam as seating_assigned.

  UPDATE exams SET
    status = 'seating_assigned',
    total_students = v_total_students,
    updated_at = NOW()
  WHERE id = p_exam_id;

  RETURN jsonb_build_object(
    'status', 'ready_for_assignment',
    'total_students', v_total_students,
    'exam_id', p_exam_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 14. ANALYTICS FUNCTION
-- Returns booking statistics for dashboard
-- ============================================================
CREATE OR REPLACE FUNCTION get_booking_analytics(
  p_org_id   UUID,
  p_days     INTEGER DEFAULT 30
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'total_bookings', COUNT(*),
    'approved', COUNT(*) FILTER (WHERE status = 'approved'),
    'pending', COUNT(*) FILTER (WHERE status = 'pending'),
    'rejected', COUNT(*) FILTER (WHERE status = 'rejected'),
    'cancelled', COUNT(*) FILTER (WHERE status IN ('cancelled', 'auto_cancelled')),
    'no_shows', COUNT(*) FILTER (WHERE status = 'auto_cancelled'),
    'by_priority', jsonb_build_object(
      'high',   COUNT(*) FILTER (WHERE priority = 'high'),
      'medium', COUNT(*) FILTER (WHERE priority = 'medium'),
      'low',    COUNT(*) FILTER (WHERE priority = 'low')
    ),
    'by_role', jsonb_agg(DISTINCT jsonb_build_object('role', u.role, 'count', role_counts.cnt))
  )
  INTO v_result
  FROM bookings b
  JOIN users u ON u.id = b.user_id
  CROSS JOIN LATERAL (
    SELECT u2.role, COUNT(*) AS cnt
    FROM bookings b2
    JOIN users u2 ON u2.id = b2.user_id
    WHERE b2.organization_id = p_org_id
      AND b2.created_at >= NOW() - (p_days || ' days')::INTERVAL
    GROUP BY u2.role
  ) role_counts
  WHERE b.organization_id = p_org_id
    AND b.created_at >= NOW() - (p_days || ' days')::INTERVAL;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 15. BOOKING FEEDBACK TRIGGER
-- Request feedback when booking is completed
-- ============================================================
CREATE OR REPLACE FUNCTION trg_request_feedback_on_complete()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    UPDATE bookings SET feedback_requested = true WHERE id = NEW.id;

    INSERT INTO notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id,
      'feedback_request',
      'How was your booking experience?',
      'Please take a moment to rate the room and facilities.',
      jsonb_build_object('booking_id', NEW.id, 'room_id', NEW.room_id)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_feedback_on_complete
  AFTER UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION trg_request_feedback_on_complete();

-- ============================================================
-- 16. ONE-ADMIN-PER-ORG CONSTRAINT
-- Enforced via function called from API
-- ============================================================
CREATE OR REPLACE FUNCTION check_org_admin_constraint(
  p_org_id   UUID,
  p_org_type TEXT,
  p_role     TEXT
)
RETURNS BOOLEAN AS $$
BEGIN
  -- Only one admin per college, one warden per hostel, one manager per lodge
  IF (p_org_type = 'college' AND p_role = 'admin')
  OR (p_org_type = 'hostel' AND p_role = 'warden')
  OR (p_org_type = 'lodge'  AND p_role = 'manager')
  THEN
    RETURN NOT EXISTS (
      SELECT 1 FROM users
      WHERE organization_id = p_org_id AND role = p_role
    );
  END IF;
  RETURN true;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ============================================================
-- 17. GRANT PERMISSIONS to service_role
-- ============================================================
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
